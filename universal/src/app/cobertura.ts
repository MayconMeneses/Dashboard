import { fichas } from '../analytics/cobertura.js';
import type { ChartSpec, ColProfile, Dataset, Table } from '../types.js';
import { $, el } from './dom.js';

/** Diz, logo abaixo dos gráficos, quantas colunas eles usam, quais ficaram sem gráfico e por quê. */
export function mostrarCobertura(t: Table, prof: ColProfile[], specs: ChartSpec[], ds: Dataset | null, original: Table | null) {
  const box = $('cobertura') as HTMLElement;
  const f = t.tidy || t.noCharts ? [] : fichas(t, prof, specs);
  const fora = f.filter((x) => !x.graficos.length);
  const outras = (ds?.tables ?? []).filter((x) => x !== original);
  box.hidden = !f.length && !outras.length;
  box.replaceChildren(
    el('h2', {}, 'O que este painel cobre'),
    ...(f.length ? [el('p', {}, fora.length ? `Os gráficos usam ${f.length - fora.length} das ${f.length} colunas. As outras estão no relatório, com o resumo de cada uma:` : `Os gráficos usam todas as ${f.length} colunas do arquivo.`)] : []),
    ...(fora.length ? [el('ul', {}, ...fora.map((x) => el('li', {}, el('b', {}, x.coluna), ` (${x.resumo.replace(/\.$/, '')}). ${x.motivo}`)))] : []),
    ...(outras.length ? [el('p', {}, `O arquivo tem mais ${outras.length} tabela(s): ${outras.map((x) => `“${x.title ?? x.name}” (${x.rows.length} linhas)`).join(', ')}. Troque de tabela no seletor do topo para ver os gráficos de cada uma; o relatório traz um resumo delas.`)] : []),
  );
}
