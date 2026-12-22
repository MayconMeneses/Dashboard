// Escolha profissional dos gráficos: cada um responde a uma pergunta, nenhum repete outro e todos se explicam.
import { describe, expect, it } from 'vitest';
import { assinatura, colunasEquivalentes, cramer, perguntaDe } from '../src/analytics/curadoria.js';
import { explicar } from '../src/analytics/explicacao.js';
import { escolherForma } from '../src/analytics/forma.js';
import { parseFile } from '../src/parse.js';
import { profileTable } from '../src/profile.js';
import { agrupar, maisVariados, principaisAchados } from '../src/reports/resumo.js';
import { compatibleStyles } from '../src/shapes.js';
import { similarGroups } from '../src/similar.js';
import { chartData, insightFor, kpis, suggestCharts } from '../src/suggest.js';
import type { ChartSpec, Table } from '../src/types.js';
import { EXEMPLOS } from './util/exemplos.js';

const ler = async (n: string): Promise<Table> => (await parseFile(`${n}.csv`, new TextEncoder().encode(EXEMPLOS[n]!))).tables[0]!;
const sugerir = async (n: string, nivel = 2) => {
  const t = await ler(n);
  return { t, prof: profileTable(t), specs: suggestCharts(t, profileTable(t), nivel) };
};
const DIRETOS = ['map', 'scatter', 'funnel', 'bubble'];
const forma = (s: ChartSpec, t: Table) => (DIRETOS.includes(s.kind) ? s.kind : escolherForma(s, chartData(t, s)).shape);

describe.each(Object.keys(EXEMPLOS))('arquivo de %s', (nome) => {
  it.each([1, 2, 3])('nível %i: não repete informação, desenho cabe na conta e tudo é explicado', async (nivel) => {
    const { t, prof, specs } = await sugerir(nome, nivel);
    expect(specs.length).toBeGreaterThan(0);
    const eq = colunasEquivalentes(t, prof);
    const assinaturas = specs.map((s) => assinatura(s, eq));
    expect(new Set(assinaturas).size, specs.map((s) => s.title).join(' | ')).toBe(assinaturas.length);
    expect(new Set(specs.map((s) => s.id)).size).toBe(specs.length);
    for (const s of specs) {
      const f = forma(s, t);
      if (['mean', 'median', 'ratio', 'min', 'max'].includes(s.agg ?? '')) expect(['donut', 'pareto', 'stacked', 'percent']).not.toContain(f);
      const e = explicar(s, t, f, DIRETOS.includes(s.kind) ? undefined : chartData(t, s));
      expect(e.pergunta, s.title).toMatch(/\?$/);
      expect(e.cuidado.length).toBeGreaterThan(20);
      expect([e.pergunta, ...e.leitura, e.cuidado].join(' '), s.title).not.toMatch(/NaN|undefined|Infinity|“”/);
    }
  });
});

describe('perguntas que um analista faria', () => {
  it('vendas: acompanha o dinheiro no tempo e por região, não só a quantidade', async () => {
    const { specs } = await sugerir('vendas');
    expect(specs.find((s) => s.id === 'evo:data:valor')).toMatchObject({ kind: 'line', agg: 'sum' });
    expect(specs.some((s) => s.y === 'valor' && s.x === 'regiao')).toBe(true);
  });
  it('atendimento: cruza canal e resultado, que têm relação, e não um par qualquer', async () => {
    const { t, specs } = await sugerir('atendimento');
    const c = specs.find((s) => s.id.startsWith('cruz:'))!;
    expect([c.x, c.seriesBy].sort()).toEqual(['canal', 'resultado']);
    expect(forma(c, t)).toBe('percent');
    expect(explicar(c, t, 'percent', chartData(t, c)).leitura[0]).toMatch(/A maior diferença está em “.+”: “.+” é .+% dos registros ali, contra .+% no conjunto/);
  });
  it('notas usam média, nunca soma', async () => {
    const { specs } = await sugerir('alunos', 3);
    const notas = specs.filter((s) => ['matematica', 'portugues'].includes(s.y ?? '') && s.kind !== 'scatter');
    expect(notas.length).toBeGreaterThan(0);
    for (const s of notas) expect(s.agg).toBe('mean');
  });
  it('UF e estado dizem o mesmo: fica só o nome por extenso', async () => {
    const { t, prof, specs } = await sugerir('codigos', 3);
    expect([...colunasEquivalentes(t, prof)]).toEqual([['uf', 'estado']]);
    expect(specs.filter((s) => s.x === 'uf' || s.seriesBy === 'uf')).toEqual([]);
  });
  it('no máximo duas roscas de contagem por painel, e elas ficam com quem tem menos partes', async () => {
    const { t, specs } = await sugerir('pessoas');
    const roscas = specs.filter((s) => forma(s, t) === 'donut');
    expect(roscas).toHaveLength(2);
    expect(roscas.map((s) => s.x)).toContain('ativo');
  });
  it('ids antigos continuam nos gráficos que já existiam (projetos salvos)', async () => {
    const { specs } = await sugerir('vendas');
    expect(specs.find((s) => s.id === 'line-0')?.title).toBe('Registros por mês – data');
    expect(specs.find((s) => s.id === 'cat-1')?.title).toBe('Registros por status');
    expect(specs.find((s) => s.id === 'sc-7')?.title).toBe('quantidade × valor');
  });
});

describe('regras de escolha', () => {
  it('média com 3 categorias vai em barras, não em rosca; com 20, não vira Pareto', () => {
    const base = { ordered: false, series: 0, positive: true };
    expect(compatibleStyles({ ...base, labels: 3 })[0]!.style).toBe('donut');
    expect(compatibleStyles({ ...base, labels: 3, somavel: false })[0]!.style).toBe('hbar');
    expect(compatibleStyles({ ...base, labels: 20, somavel: false }).map((o) => o.style)).not.toContain('pareto');
    expect(compatibleStyles({ ...base, series: 3, labels: 5, somavel: false })[0]).toMatchObject({ style: 'bar', recommended: true });
  });
  it('V de Cramér: 1 quando uma coluna determina a outra, 0 quando são independentes', () => {
    const t = (f: (i: number) => string): Table => ({ name: 't', columns: ['a', 'b'], rows: Array.from({ length: 40 }, (_, i) => ({ a: `a${i % 2}`, b: f(i) })) });
    expect(cramer(t((i) => `b${i % 2}`), 'a', 'b')).toBeCloseTo(1);
    expect(cramer(t((i) => `b${(i >> 1) % 2}`), 'a', 'b')).toBeCloseTo(0);
  });
  it('leitura calculada à mão: 60, 30 e 10 dividem o total de 100', () => {
    const s: ChartSpec = { id: 'x', kind: 'pivot', style: 'donut', x: 'c', agg: 'count', title: 't', description: 'd', score: 1 };
    const e = explicar(s, { name: 't', columns: ['c'], rows: [] }, 'donut', { labels: ['A', 'B', 'C'], values: [60, 30, 10] });
    expect(e.leitura).toEqual(['Divisão do total: A 60%; B 30%; C 10%.']);
    expect(e.grupo).toBe('composicao');
  });
});

describe('textos e faixas', () => {
  const t = (vs: (number | string)[]): Table => ({ name: 't', columns: ['v'], rows: vs.map((v) => ({ v })) });
  const hist: ChartSpec = { id: 'h', kind: 'hist', x: 'v', title: 't', description: 'd', score: 1 };
  it('histograma de inteiros usa valores e faixas inteiras, e a soma confere', () => {
    expect(chartData(t([1, 2, 2, 3, 5]), hist)).toEqual({ labels: ['1', '2', '3', '4', '5'], values: [1, 2, 1, 0, 1] });
    const g = chartData(t(Array.from({ length: 60 }, (_, i) => i + 1)), hist);
    expect(g.labels[0]).toBe('1–5');
    expect(g.values.reduce((a, b) => a + b, 0)).toBe(60);
  });
  it('série constante é dita como constante', () => {
    const s: ChartSpec = { ...hist, kind: 'line', agg: 'count' };
    const d = { labels: ['2026-01', '2026-02', '2026-03'], values: [20, 20, 20] };
    expect(insightFor(s, d)).toBe('O valor foi o mesmo em todos: 20.');
    expect(explicar(s, t([]), 'line', d).leitura).toEqual([]);
  });
  it('Leste e Oeste não são erro de digitação; Tianguá e Tiangua são', () => {
    const c = (vs: string[]) => similarGroups(t([...vs, ...vs, ...vs]), profileTable(t([...vs, ...vs, ...vs])));
    expect(c(['Leste', 'Oeste'])).toEqual([]);
    expect(c(['Tianguá', 'Tiangua'])).toHaveLength(1);
  });
  it('o total em dinheiro aparece nos indicadores mesmo não sendo a primeira medida', async () => {
    const v = await ler('vendas');
    expect(kpis(v, profileTable(v)).map((k) => k.label)).toEqual(expect.arrayContaining(['Total de quantidade', 'Total de valor']));
  });
});

describe('relatório por pergunta', () => {
  const g = (title: string, grupo: ReturnType<typeof perguntaDe>) => ({ title, grupo, insight: `achado de ${title}` });
  const charts = [g('r1', 'ranking'), g('r2', 'ranking'), g('e1', 'evolucao'), g('d1', 'distribuicao'), g('r3', 'ranking'), g('c1', 'cruzamento')];
  it('agrupa na ordem de leitura', () => {
    expect(agrupar(charts).map((x) => [x.titulo, x.charts.length])).toEqual([['Evolução no tempo', 1], ['Comparação entre grupos', 3], ['Cruzamento entre características', 1], ['Distribuição dos valores', 1]]);
  });
  it('o resumido leva quatro perguntas diferentes, não os quatro primeiros', () => {
    expect(maisVariados(charts, 4).map((c) => c.title)).toEqual(['r1', 'e1', 'd1', 'c1']);
    expect(maisVariados(charts.slice(0, 2), 4)).toHaveLength(2);
  });
  it('principais achados: um por pergunta e o aviso de qualidade', () => {
    const a = principaisAchados({ charts, limits: ['x'] });
    expect(a).toHaveLength(5);
    expect(a[0]).toBe('e1: achado de e1');
    expect(a[4]).toMatch(/leia a observação da seção 5/);
  });
});
