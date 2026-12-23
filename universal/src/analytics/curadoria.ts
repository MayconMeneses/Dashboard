import { nascimento, passoDoTempo, textoDoPasso } from './passo.js';
import type { ChartSpec, ColProfile, Table } from '../types.js';
import { aggFor, type Semantic } from './semantic.js';

/** A pergunta que um gráfico responde. O painel escolhe por pergunta, e não por quantidade de desenhos. */
export type Pergunta = 'local' | 'evolucao' | 'ranking' | 'composicao' | 'cruzamento' | 'distribuicao' | 'relacao' | 'variacao';

/** Ordem de leitura: primeiro o que e quando, depois quem e quanto, por fim o porquê. */
export const PERGUNTAS: Record<Pergunta, { titulo: string; intro: string }> = {
  local: { titulo: 'Onde acontece', intro: 'Mostra a posição dos registros no território e onde eles se concentram.' },
  evolucao: { titulo: 'Evolução no tempo', intro: 'Mostra como os valores mudaram de um período para o outro.' },
  ranking: { titulo: 'Comparação entre grupos', intro: 'Coloca os grupos lado a lado para ver quem tem mais e quem tem menos.' },
  composicao: { titulo: 'Partes do total', intro: 'Divide o total para ver quanto cada parte representa.' },
  cruzamento: { titulo: 'Cruzamento entre características', intro: 'Combina duas características para ver se o perfil muda de um grupo para outro.' },
  distribuicao: { titulo: 'Distribuição dos valores', intro: 'Mostra quais valores são comuns e quais são raros.' },
  relacao: { titulo: 'Relação entre medidas', intro: 'Verifica se duas medidas sobem e descem juntas.' },
  variacao: { titulo: 'O que mais mudou', intro: 'Compara o começo e o fim do período para achar as maiores mudanças.' },
};
const ORDEM = Object.keys(PERGUNTAS) as Pergunta[];

export function perguntaDe(s: ChartSpec, prof: ColProfile[] = []): Pergunta {
  if (s.kind === 'map') return 'local';
  if (s.kind === 'hist') return 'distribuicao';
  if (s.kind === 'scatter' || s.kind === 'bubble') return 'relacao';
  if (s.kind === 'change') return 'variacao';
  if (s.kind === 'funnel') return 'composicao';
  if (s.kind === 'part') return 'composicao';
  if (s.kind === 'line' || s.period || (s.keepOrder && s.kind === 'pivot')) return 'evolucao';
  if (s.kind === 'pivot' && s.seriesBy) return 'cruzamento';
  if (s.style === 'donut' || s.kind === 'donut') return 'composicao';
  const p = prof.find((c) => c.name === s.x);
  return s.kind === 'pivot' && s.agg === 'count' && !s.lockStyle && p && p.unique <= 4 ? 'composicao' : 'ranking';
}

/** Colunas que dizem a mesma coisa com outro nome (UF e estado, código e descrição): cada uma aponta para a mais descritiva. */
export function colunasEquivalentes(t: Table, prof: ColProfile[]): Map<string, string> {
  const cats = prof.filter((p) => p.type === 'category' && p.unique >= 2);
  const out = new Map<string, string>();
  const tamanho = (c: string) => {
    const v = new Set(t.rows.map((r) => String(r[c] ?? '')));
    return [...v].reduce((a, x) => a + x.length, 0) / v.size;
  };
  for (let i = 0; i < cats.length; i++) {
    for (let j = i + 1; j < cats.length; j++) {
      const a = cats[i]!;
      const b = cats[j]!;
      if (a.unique !== b.unique || a.filled !== b.filled || out.has(a.name) || out.has(b.name)) continue;
      const ida = new Map<string, string>();
      const volta = new Map<string, string>();
      const igual = t.rows.every((r) => {
        const x = String(r[a.name] ?? '');
        const y = String(r[b.name] ?? '');
        if (!ida.has(x)) ida.set(x, y);
        if (!volta.has(y)) volta.set(y, x);
        return ida.get(x) === y && volta.get(y) === x;
      });
      if (!igual) continue;
      if (tamanho(a.name) >= tamanho(b.name)) out.set(b.name, a.name);
      else out.set(a.name, b.name);
    }
  }
  return out;
}

/** O que o gráfico informa, sem o desenho: mesmas colunas, mesma conta e mesmos filtros = mesma informação. */
export function assinatura(s: ChartSpec, eq: Map<string, string> = new Map()): string {
  const c = (n?: string) => (n == null ? '' : (eq.get(n) ?? n));
  const lista = (a?: string[]) => [...(a ?? [])].map(c).sort();
  const familia = ['hist', 'scatter', 'map', 'multi', 'part', 'profile', 'change', 'funnel', 'bubble'].includes(s.kind) ? s.kind : 'valores';
  const conta = s.agg ?? (familia === 'valores' ? 'sum' : '');
  const dims = familia === 'scatter' ? [c(s.x), c(s.y)].sort() : [c(s.x), c(s.seriesBy)].filter(Boolean).sort();
  const onde = Object.entries(s.where ?? {}).map(([k, v]) => [c(k), [...v].sort()]).sort();
  return JSON.stringify([familia, dims, conta === 'count' || familia === 'scatter' ? '' : c(s.y), conta, s.ratio ?? 0, onde, lista(s.series), lista(s.lineSeries), s.part ?? 0, lista(s.indicators), s.stages ?? 0, s.rate ? [s.rate.agravo ?? 0, s.rate.options.map((o) => o.label)] : 0, s.bubble ?? 0, !!s.flow]);
}

/** Tira do painel o gráfico que só repetiria outro com um desenho diferente; fica o de maior prioridade. */
export function semRepeticao(specs: ChartSpec[], eq: Map<string, string> = new Map()): ChartSpec[] {
  const trocadas = (s: ChartSpec) => [s.x, s.seriesBy, s.y].filter((c) => c && eq.has(c)).length;
  const melhor = new Map<string, ChartSpec>();
  for (const s of specs) {
    if (s.x && s.seriesBy && (eq.get(s.x) ?? s.x) === (eq.get(s.seriesBy) ?? s.seriesBy)) continue; // cruzar uma coluna com ela mesma
    const k = assinatura(s, eq);
    const m = melhor.get(k);
    if (!m || trocadas(s) < trocadas(m) || (trocadas(s) === trocadas(m) && s.score > m.score)) melhor.set(k, s);
  }
  const ficam = new Set(melhor.values());
  return specs.filter((s) => ficam.has(s));
}

/** V de Cramér: 0 = as duas características não têm relação; 1 = uma determina a outra. */
export function cramer(t: Table, a: string, b: string): number {
  const la = new Map<string, number>();
  const lb = new Map<string, number>();
  const ab = new Map<string, number>();
  let n = 0;
  for (const r of t.rows) {
    if (r[a] == null || r[b] == null) continue;
    const x = String(r[a]);
    const y = String(r[b]);
    n++;
    la.set(x, (la.get(x) ?? 0) + 1);
    lb.set(y, (lb.get(y) ?? 0) + 1);
    ab.set(`${x}\u0001${y}`, (ab.get(`${x}\u0001${y}`) ?? 0) + 1);
  }
  const k = Math.min(la.size, lb.size) - 1;
  if (!n || k < 1) return 0;
  let chi = 0;
  for (const [x, nx] of la) for (const [y, ny] of lb) {
    const esperado = (nx * ny) / n;
    chi += ((ab.get(`${x}\u0001${y}`) ?? 0) - esperado) ** 2 / esperado;
  }
  return Math.sqrt(chi / (n * k));
}

/** Perguntas que um analista faria e que a sugestão básica não cobre. Os ids vêm do conteúdo, para projetos salvos continuarem valendo. */
export function complementos(t: Table, prof: ColProfile[], sem: Semantic[], nums: ColProfile[], eq: Map<string, string>): ChartSpec[] {
  const out: ChartSpec[] = [];
  const semDe = (n: string) => sem.find((s) => s.name === n);
  const cats = prof.filter((p) => p.type === 'category' && p.unique >= 2 && p.unique < p.filled && !eq.has(p.name)).sort((a, b) => a.unique - b.unique);
  const principal = nums.find((m) => semDe(m.name)?.unit === 'currency') ?? nums[0];
  const data = prof.find((p) => p.type === 'date' && !nascimento(p.name));
  const passo = data ? passoDoTempo(t, data.name) : undefined;
  const tx = textoDoPasso(passo);
  const periodos = prof.filter((p) => p.period && p.unique >= 3 && p.unique < p.filled);
  if (principal) {
    const agg = aggFor(semDe(principal.name));
    const conta = agg === 'mean' ? 'Média' : 'Soma';
    if (data) out.push({ id: `evo:${data.name}:${principal.name}`, kind: 'line', x: data.name, y: principal.name, agg, ...(passo ? { passo } : {}), title: `${principal.name} ${tx.por}`, description: `${conta} de “${principal.name}” ${tx.cada}.`, score: 88 });
    else for (const periodo of periodos.slice(0, 2)) out.push({ id: `evo:${periodo.name}:${principal.name}`, kind: 'pivot', x: periodo.name, y: principal.name, agg, period: true, keepOrder: true, chrono: true, title: `${principal.name} por ${periodo.name}`, description: `${conta} de “${principal.name}” em cada valor de “${periodo.name}”, em ordem de tempo.`, score: 87 });
    // as outras quantidades somáveis também têm história no tempo: até duas, abaixo da principal
    const tempo = data ?? periodos[0];
    if (tempo) for (const m of nums.filter((x) => x.name !== principal.name && semDe(x.name)?.additive).slice(0, 2)) {
      const comum = { id: `evo:${tempo.name}:${m.name}`, x: tempo.name, y: m.name, agg: 'sum' as const, description: `Soma de “${m.name}” ${data ? tx.cada : `em cada “${tempo.name}”, em ordem de tempo`}.`, score: 58 };
      out.push(data ? { ...comum, kind: 'line', ...(passo ? { passo } : {}), title: `${m.name} ${tx.por}` } : { ...comum, kind: 'pivot', period: true, keepOrder: true, chrono: true, title: `${m.name} por ${tempo.name}` });
    }
    const usada = cats.find((c) => c.unique <= 25)?.name;
    const outra = cats.find((c) => c.name !== usada && c.unique >= 3 && c.unique <= 25);
    if (outra && principal !== nums[0]) out.push({ id: `med:${outra.name}:${principal.name}`, kind: 'hbar', x: outra.name, y: principal.name, agg, title: `${principal.name} por ${outra.name}`, description: `${conta} de “${principal.name}” para cada valor de “${outra.name}”.`, score: 82 });
  }
  // cruza só o par de características com relação mais clara: cruzar tudo com tudo encheria o painel sem informar
  let par: { a: ColProfile; b: ColProfile; v: number } | null = null;
  const pequenas = cats.filter((c) => c.unique <= 15).slice(0, 6);
  if (t.rows.length >= 30) pequenas.forEach((a, i) => pequenas.slice(i + 1).forEach((b) => {
    const v = a.unique <= 8 ? cramer(t, a.name, b.name) : 0;
    if (v >= 0.1 && v < 0.999 && (!par || v > par.v)) par = { a, b, v };
  }));
  const p = par as { a: ColProfile; b: ColProfile; v: number } | null;
  if (p) {
    const forca = p.v >= 0.5 ? 'forte' : p.v >= 0.3 ? 'moderada' : 'fraca';
    const muitas = p.a.unique > 5;
    out.push({ id: `cruz:${p.b.name}:${p.a.name}`, kind: 'pivot', style: muitas ? 'heatmap' : 'percent', lockStyle: true, x: p.b.name, seriesBy: p.a.name, agg: 'count', title: `${p.a.name} dentro de cada ${p.b.name}`, description: `${muitas ? 'Quantos registros há em cada combinação' : 'Proporção dos registros'} de “${p.a.name}” em cada “${p.b.name}”. É o par de características com a relação mais clara nesta tabela (${forca}: ${p.v.toFixed(2).replace('.', ',')} de 1).`, score: 78 });
  }
  return out;
}

/** Garante primeiro uma resposta para cada pergunta; as vagas que sobram vão para os de maior prioridade. Sai na ordem de leitura. */
export function escolherVariados(specs: ChartSpec[], limite: number, prof: ColProfile[]): ChartSpec[] {
  const porNota = [...specs].sort((a, b) => b.score - a.score);
  const vistos = new Set<Pergunta>();
  const primeiros = porNota.filter((s) => {
    const q = perguntaDe(s, prof);
    return vistos.has(q) ? false : (vistos.add(q), true);
  });
  const sel = new Set(primeiros.slice(0, limite));
  for (const s of porNota) if (sel.size < limite) sel.add(s);
  return emOrdem(porNota.filter((s) => sel.has(s)), prof);
}

/** Ordem de leitura do painel: por pergunta e, dentro dela, do mais para o menos importante. */
export function emOrdem(specs: ChartSpec[], prof: ColProfile[]): ChartSpec[] {
  const pos = (s: ChartSpec) => ORDEM.indexOf(perguntaDe(s, prof));
  return [...specs].sort((a, b) => pos(a) - pos(b) || b.score - a.score);
}

/** Muitas roscas seguidas cansam e dificultam comparar: da terceira em diante a contagem vai em barras, que também servem. */
export function variarFormas(specs: ChartSpec[], prof: ColProfile[]): ChartSpec[] {
  const partes = (s: ChartSpec) => prof.find((p) => p.name === s.x)?.unique ?? 0;
  const roscas = specs.filter((s) => s.kind === 'pivot' && !s.seriesBy && perguntaDe(s, prof) === 'composicao');
  // a rosca fica para quem tem menos partes, onde ela é mais fácil de ler
  const emBarras = new Set([...roscas].sort((a, b) => partes(a) - partes(b)).slice(2));
  return specs.map((s) => (emBarras.has(s) ? { ...s, style: 'hbar' as const, lockStyle: true } : s));
}
