import { codigoNovo } from '../analytics/semantic.js';
import type { ProjectState } from '../project.js';
import { toDate, toNumber } from '../profile.js';
import type { ColProfile, Table } from '../types.js';

/**
 * Até a 0.9.0 o projeto guarda os gráficos retirados por posição (“hist-5”). Quando a leitura nova entende uma coluna de outro jeito,
 * a posição passa a apontar para outro gráfico. Esta conferência acha as colunas que mudaram, para não esconder o gráfico errado.
 */
export function colunasRelidas(t: Table, prof: ColProfile[]): string[] {
  const parte = (p: ColProfile, antiga: (v: string) => boolean, nova: (v: string) => boolean) => {
    const v = t.rows.map((r) => r[p.name]).filter((x) => x != null && x !== '');
    const soNova = v.filter((x) => typeof x === 'string' && nova(x) && !antiga(x.trim())).length;
    return v.length ? soNova / v.length : 0;
  };
  return prof
    .filter((p) => {
      if (p.type === 'number' || p.type === 'integer') return codigoNovo(t, p) || parte(p, (s) => /^(R\$\s*)?(US\$\s*)?-?\d[\d.,]*\s*%?$/.test(s), (s) => toNumber(s) != null) > 0.2;
      if (p.type === 'date') return parte(p, (s) => /^\d{4}-\d{2}-\d{2}/.test(s) || /^\d{1,2}\/\d{1,2}\/\d{2,4}$/.test(s), (s) => toDate(s) != null) > 0.1;
      if (!p.period) return false;
      const ano = parte(p, () => false, (s) => /^\d{4}(\D|$)/.test(s.trim())) > 0;
      if (ano) return !/^(ano|anos|year|exerc[ií]cio)$/i.test(p.name.trim()) || parte(p, (s) => /^(19|20)\d{2}$/.test(s), () => true) > 0;
      // mês por extenso sem repetição, em arquivo com mais de cinco linhas, era lido como identificador
      return p.filled > 5 && p.unique >= p.filled * 0.95 && parte(p, (s) => /^\d+$/.test(s), () => true) > 0;
    })
    .map((p) => p.name);
}

/** Descarta só as escolhas por posição; as que têm identificador por conteúdo (“evo:data:valor”) continuam valendo. */
export function conferirLegado(st: ProjectState, t: Table, prof: ColProfile[]): { estado: ProjectState; aviso: string } {
  if (!st.porPosicao) return { estado: st, aviso: '' };
  const motivos = [...colunasRelidas(t, prof).map((c) => `“${c}”`), ...(t.notes?.some((n) => n.includes('linha(s) de total')) ? ['as linhas de total'] : [])];
  const posicional = (id: string) => /^[a-z]+-\d+$/.test(id);
  const usados = [...(st.removed ?? []), ...(st.chartOrder ?? []), ...Object.keys(st.styleChoice ?? {}), ...Object.keys(st.rateChoice ?? {})];
  const estado = { ...st, porPosicao: undefined };
  if (!motivos.length || !usados.some(posicional)) return { estado, aviso: '' };
  const manter = <V>(o: Record<string, V> = {}) => Object.fromEntries(Object.entries(o).filter(([k]) => !posicional(k))) as Record<string, V>;
  return {
    estado: { ...estado, removed: (st.removed ?? []).filter((x) => !posicional(x)), chartOrder: [], styleChoice: manter(st.styleChoice), rateChoice: manter(st.rateChoice) },
    aviso: `Este projeto é de uma versão anterior, que lia de outro jeito ${motivos.join(', ')}. Para não esconder o gráfico errado, os gráficos retirados, a ordem e os tipos escolhidos voltaram ao padrão; filtros e demais ajustes continuam. Refaça essas escolhas e salve de novo.`,
  };
}
