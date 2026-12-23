import type { ChartSpec } from '../types.js';
import { br } from './format.js';
import { SeriesData } from './chartData.js';
import { valorDe } from './nomes.js';

const MESES = ['jan', 'fev', 'mar', 'abr', 'mai', 'jun', 'jul', 'ago', 'set', 'out', 'nov', 'dez'];

/** “2026-01” vira “jan/2026”; “2026-01-15” vira “15/01/2026”; qualquer outro rótulo passa sem mudança. */
export function mesBr(label: string): string {
  const m = /^(\d{4})-(0[1-9]|1[0-2])$/.exec(label);
  const dia = /^(\d{4})-(\d{2})-(\d{2})$/.exec(label);
  if (dia) return `${dia[3]}/${dia[2]}/${dia[1]}`;
  return m ? `${MESES[Number(m[2]) - 1]}/${m[1]}` : label;
}

/** Rótulo para usar em frase: mês por extenso e, em calendário numérico, com o nome da coluna (“mes 12”, e não só “12”). */
export const rotulo = (spec: ChartSpec, l: string): string => (spec.period && /^\d{1,2}$/.test(l) ? `${spec.x} ${l}` : spec.kind === 'hist' && spec.unit ? (spec.unit === '%' ? `${l}%` : /^\W|\$$/.test(spec.unit) ? `${spec.unit} ${l}` : `${l} ${spec.unit}`) : mesBr(l));

/** Quem tem o valor `x`: um nome, ou todos os empatados (até três pelo nome). O segundo item diz se há empate. */
export function quem(labels: string[], v: (readonly [number, number])[], x: number): [string, boolean] {
  const n = v.filter(([y]) => Math.abs(y - x) <= Math.abs(x) * 1e-9).map(([, i]) => labels[i]!);
  if (n.length < 2) return [n[0] ?? '', false];
  return [n.length > 3 ? `${n.slice(0, 3).join(', ')} e mais ${n.length - 3}` : `${n.slice(0, -1).join(', ')} e ${n[n.length - 1]}`, true];
}

/** Frase de destaque calculada a partir dos próprios dados do gráfico. */
export function insightFor(spec: ChartSpec, dados: SeriesData, parcial = { inicio: false, fim: false }): string {
  const vl = valorDe(spec);
  const d: SeriesData = { ...dados, labels: dados.labels.map((l) => rotulo(spec, l)) };
  if (spec.kind === 'change' && d.values.length) {
    const hi = d.values[0]!;
    const lo = d.values[d.values.length - 1]!;
    return `Maior aumento: ${d.labels[0]} (${hi >= 0 ? '+' : ''}${br(hi)}%); maior queda: ${d.labels[d.labels.length - 1]} (${br(lo)}%).`;
  }
  if (spec.kind === 'profile' && d.datasets) return `Cada eixo é um indicador; 100% é o maior valor daquele indicador entre os períodos. Quem chega mais perto da borda teve o melhor (maior) resultado naquele indicador.`;
  if (spec.kind === 'part' && spec.part?.all && d.datasets) {
    const [a, r] = d.datasets;
    const share = d.labels.map((l, i) => ({ l, s: a!.values[i]! + r!.values[i]! > 0 ? (a!.values[i]! / (a!.values[i]! + r!.values[i]!)) * 100 : Number.NaN })).filter((x) => !Number.isNaN(x.s));
    return share.length ? `Parte de “${a!.label}” no total: ${share.map((x) => `${x.l} ${br(x.s)}%`).join(', ')}.` : 'Sem dados.';
  }
  if (spec.kind === 'part' && spec.part && d.values.length === 2) {
    const tot = d.values[0]! + d.values[1]!;
    return `${br(d.values[0]!)} de ${br(tot)} (${br(tot ? (d.values[0]! / tot) * 100 : 0)}%) são “${spec.part.part}”; o restante (${br(d.values[1]!)}) não.`;
  }
  const valid = (a: number[]) => a.map((v, i) => [v, i] as const).filter(([v]) => !Number.isNaN(v));
  const nanCount = d.datasets ? d.datasets.reduce((a, s) => a + s.values.filter((v) => Number.isNaN(v)).length, 0) : d.values.filter((v) => Number.isNaN(v)).length;
  const gap = nanCount && spec.agg === 'count' ? ` ${nanCount} combinação(ões) não têm nenhum registro.` : nanCount ? ` Há ${nanCount} ponto(s) sem dado, que não foram tratados como zero.` : '';
  if (d.datasets && spec.period && d.labels.length >= 2) {
    const ch = d.datasets.map((s) => {
      const pts = valid(s.values);
      const f = pts[0];
      const l = pts[pts.length - 1];
      return f && l && f[1] !== l[1] ? { l: s.label, f: f[0], v: l[0], pct: f[0] ? ((l[0] - f[0]) / Math.abs(f[0])) * 100 : Number.NaN } : null;
    }).filter((x): x is NonNullable<typeof x> => x != null);
    const a = d.labels[0]!;
    const z = d.labels[d.labels.length - 1]!;
    if (ch.length) return `De ${a} a ${z}: ${ch.map((c) => `${c.l} ${br(c.f)} → ${br(c.v)}${Number.isNaN(c.pct) ? '' : ` (${c.pct >= 0 ? '+' : ''}${br(c.pct)}%)`}`).join('; ')}.${gap}`;
  }
  if (d.datasets) {
    const tot = d.datasets.map((s) => ({ l: s.label, v: s.values.filter((x) => !Number.isNaN(x)).reduce((a, b) => a + b, 0), peak: valid(s.values).sort((a, b) => b[0] - a[0])[0] }));
    tot.sort((a, b) => b.v - a.v);
    const all = tot.reduce((a, b) => a + b.v, 0) || 1;
    const lead = tot[0]!;
    const pk = lead.peak ? ` Maior valor: ${vl(lead.peak[0])} em ${quem(d.labels, valid(d.datasets.find((s) => s.label === lead.l)!.values), lead.peak[0])[0]}.` : '';
    const iguais = tot.filter((s) => Math.abs(s.v - lead.v) <= Math.abs(lead.v) * 1e-9);
    if (iguais.length > 1) return `Maior total: ${quem(tot.map((s) => s.l), tot.map((s, i) => [s.v, i]), lead.v)[0]}, empatados (${vl(lead.v)} cada, ${br((lead.v / all) * 100)}% da soma das séries).${gap}`;
    return `Maior total: ${lead.l} (${vl(lead.v)}, ${br((lead.v / all) * 100)}% da soma das séries).${pk}${gap}`;
  }
  const v = valid(d.values);
  if (!v.length) return 'Sem valores para este gráfico.';
  const sorted = [...v].sort((a, b) => b[0] - a[0]);
  const total = v.reduce((a, [x]) => a + x, 0) + (d.fora?.soma ?? 0);
  const top = sorted[0]!;
  const low = sorted[sorted.length - 1]!;
  const [topo, empate] = quem(d.labels, v, top[0]);
  const [base, empateMenor] = quem(d.labels, v, low[0]);
  const cada = empate ? ' cada' : '';
  if (spec.kind === 'hist') return `Mais comum: ${topo}${empate ? ', empatados' : ''} (${br(top[0])} registros${cada}, ${br((top[0] / (total || 1)) * 100)}% do total ${br(total)}${cada}).`;
  if (spec.kind === 'line' || (spec.keepOrder && spec.period && spec.kind !== 'donut')) {
    if (v.length > 1 && top[0] === low[0]) return `O valor foi o mesmo em todos: ${vl(top[0])}.${gap}`;
    // mês incompleto na ponta não entra na comparação, a mesma regra do título
    const p = v.slice(parcial.inicio ? 1 : 0, parcial.fim ? -1 : undefined);
    const [first, last] = p.length > 1 ? [p[0]!, p[p.length - 1]!] : [v[0]!, v[v.length - 1]!];
    const delta = first[0] && spec.passo !== 'dia' ? ` De ${d.labels[first[1]]} a ${d.labels[last[1]]}: ${last[0] >= first[0] ? '+' : ''}${spec.unit === '%' ? `${br(last[0] - first[0])} pontos percentuais` : `${br(((last[0] - first[0]) / first[0]) * 100)}%`}.` : '';
    return `Pico: ${vl(top[0])} em ${topo}; mínimo: ${vl(low[0])} em ${base}.${delta}${gap}`;
  }
  // média não se soma: “% do total” só faz sentido para soma e contagem
  const nome = spec.agg === 'ratio' ? 'taxa geral' : spec.agg === 'mean' ? 'média' : spec.agg === 'median' ? 'mediana' : spec.agg === 'min' ? 'mínimo' : spec.agg === 'max' ? 'máximo' : '';
  const menor = `${base}${empateMenor ? ', empatados' : ''} (${vl(low[0])}${empateMenor ? ' cada' : ''})`;
  if (nome && v.length > 1 && top[0] === low[0]) return `Todos têm o mesmo valor (${nome}): ${vl(top[0])}.${gap}`;
  if (nome) return `Maior ${nome}: ${topo}${empate ? ', empatados' : ''} (${vl(top[0])}${cada}); menor: ${menor}.${gap}`;
  if (v.length > 1 && top[0] === low[0]) return `Todos têm o mesmo valor: ${vl(top[0])} (${br((top[0] / (total || 1)) * 100)}% do total ${vl(total)} cada um).${gap}`;
  return `Maior: ${topo}${empate ? ', empatados' : ''} (${vl(top[0])}${cada}, ${br((top[0] / (total || 1)) * 100)}% do total ${vl(total)}${cada}); menor: ${menor}.${gap}`;
}

export const HOWTO_SHAPE: Record<string, string> = {
  line: 'A linha liga os períodos em ordem; subida = aumento, descida = queda. Compare a forma das linhas.',
  bar: 'Cada coluna é um valor; quanto mais alta, maior o número.',
  hbar: 'Cada barra é um item, do maior para o menor; quanto mais longa, maior o número.',
  stacked: 'Cada coluna é um total dividido em cores; o tamanho de cada cor é a parte daquela série.',
  area: 'Área preenchida sob a linha; quando empilhada, a espessura de cada faixa é a parte daquela série.',
  percent: 'Todas as colunas têm a mesma altura (100%); cada cor mostra a proporção da série, não o volume.',
  heatmap: 'Cada célula é um valor; quanto mais escura, maior. Células listradas = sem dado (não é zero). Clique num título para filtrar.',
  radar: 'Cada eixo é um item; cada polígono é uma série. Quanto mais longe do centro, maior o valor.',
  small: 'Um gráfico pequeno por série, todos na mesma escala vertical: compare a forma e a altura entre eles.',
  pareto: 'Barras do maior para o menor e linha de % acumulado: mostra quantos itens somam a maior parte do total.',
  donut: 'Cada fatia é a parte do total; fatias maiores = mais registros.',
};

export const HOW_TO: Record<string, string> = {
  part: 'A rosca mostra um todo dividido em duas partes: a fatia colorida é a parte destacada e a outra é o que sobra do total. Troque o período no seletor.',
  bar: 'Cada barra é um valor; quanto mais alta, maior o número.',
  hbar: 'Cada barra é um item, do maior para o menor; quanto mais longa, maior o número.',
  donut: 'Cada fatia é a parte do total; fatias maiores = mais registros.',
  line: 'A linha liga os períodos em ordem; subida = aumento, descida = queda.',
  hist: 'Cada barra é uma faixa de valores; a altura é quantos registros caem nela.',
  stacked: 'Cada barra é dividida em cores; o tamanho de cada cor é a parte daquela categoria.',
  scatter: 'Cada ponto é um registro; pontos subindo da esquerda para a direita indicam que as duas colunas crescem juntas.',
  multi: 'Barras lado a lado comparam as colunas em cada linha do arquivo.',
  profile: 'Cada eixo é um indicador, normalizado pelo maior valor dele entre os períodos (100%). Cada período é um polígono: quanto maior a área, maiores os indicadores.',
  change: 'Cada barra é a variação percentual do primeiro ao último período; para a direita = aumento, para a esquerda = queda.',
  map: 'Cada ponto é um registro com coordenadas; aproxime para ver detalhes.',
  pivot: 'Veja a descrição acima.',
};

export function rateInsight(r: { labels: string[]; values: number[]; name: string }): string {
  const v = r.values.map((x, i) => [x, i] as const).filter(([x]) => !Number.isNaN(x));
  if (!v.length) return '';
  const s = [...v].sort((a, b) => b[0] - a[0]);
  const f = (n: number) => new Intl.NumberFormat('pt-BR', { maximumFractionDigits: 1 }).format(n);
  return `${r.name}: maior em ${r.labels[s[0]![1]]} (${f(s[0]![0])}%), menor em ${r.labels[s[s.length - 1]![1]]} (${f(s[s.length - 1]![0])}%).`;
}
