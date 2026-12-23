// Bateria de documentos variados: cada arquivo passa pelo caminho completo (leitura → papéis → gráficos → conclusões) e é comparado
// com um gabarito calculado fora do painel (test/bateria/gera.py). Os três grupos já serviram para ajustar regras: hoje valem como proteção contra regressão, não como medida de acerto em documento inédito.
// Primeira medição, antes de qualquer ajuste por causa deles: prova 47 de 56 conferências; inédito 49 de 57 (3 dos 8 documentos sem nenhum erro).
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { fichas } from '../src/analytics/cobertura.js';
import { explicar, type Explicacao } from '../src/analytics/explicacao.js';
import { escolherForma } from '../src/analytics/forma.js';
import { maiuscula, nomear, unidadeDoGrafico, unidades } from '../src/analytics/nomes.js';
import { semanticProfile } from '../src/analytics/semantic.js';
import { parseFile } from '../src/parse.js';
import { inferLocale, locale, profileTable, toNumber } from '../src/profile.js';
import { chartData, kpis, suggestCharts } from '../src/suggest.js';
import type { ChartSpec } from '../src/types.js';

interface Gabarito {
  grupo: 'ajuste' | 'prova' | 'inedito';
  arquivo?: string;
  linhas?: number;
  colunas?: number;
  tempo?: string[];
  ids?: string[];
  categorias?: string[];
  soma?: string[];
  media?: string[];
  sem_soma?: string[];
  texto?: string[];
  unidades?: Record<string, string | null>;
  devem?: Record<string, string>[];
  indicadores?: Record<string, number>;
  apelidos?: Record<string, string>;
  titulos?: string[][];
  avisos?: string[];
  nao_dizer?: string[];
  minimo?: Record<string, number>;
  sem_grafico?: string[];
  evolucao_mensal?: number[];
  total?: number;
  sem_nenhum_grafico?: boolean;
}

const PASTA = join(import.meta.dirname, 'bateria');
const gab = (f: string) => JSON.parse(readFileSync(join(PASTA, f), 'utf8')) as Record<string, Gabarito>;
const G = { ...gab('gabarito.json'), ...gab('gabarito_formatos.json') };
const colunasDe = (s: ChartSpec) => [s.x, s.y, s.seriesBy, s.stack, s.ratio?.num, s.ratio?.den, s.part?.whole, s.part?.part, ...(s.series ?? []), ...(s.lineSeries ?? []), ...(s.indicators ?? [])].filter((c): c is string => !!c);

async function analisar(nome: string) {
  const arq = G[nome]!.arquivo ?? `${nome}.csv`;
  const ds = await parseFile(arq, new Uint8Array(readFileSync(join(PASTA, 'arquivos', arq))), arq.endsWith('.pdf') ? { pdfjs: (await import('pdfjs-dist/legacy/build/pdf.mjs')) as unknown as NonNullable<Parameters<typeof parseFile>[2]>['pdfjs'] } : {});
  Object.assign(locale, { dateOrder: inferLocale(ds.tables).dateOrder, numbers: inferLocale(ds.tables).numbers }); // como a tela de importação faz
  const t = ds.tables[0]!;
  const prof = profileTable(t);
  const sem = semanticProfile(t, prof);
  const un = unidades(t, prof, sem, {});
  const specs = t.noCharts ? [] : suggestCharts(t, prof, 2).map((s) => ({ ...s, unit: unidadeDoGrafico(s, un.de) }));
  const lidos = specs.map((s): { s: ChartSpec; e: Explicacao; d?: ReturnType<typeof chartData> } => {
    if (['map', 'scatter', 'funnel', 'bubble'].includes(s.kind)) return { s, e: explicar(s, t, s.kind) };
    const d = chartData(t, s);
    return { s, d, e: explicar(s, t, escolherForma(s, d).shape, d) };
  });
  return { t, prof, sem, un, specs, lidos, ind: kpis(t, prof, un.de).map((k) => ({ nome: maiuscula(nomear(k.label, t.columns, true)), valor: k.value })), fichas: fichas(t, prof, specs, un.de) };
}

const numero = (s: string) => Number(s.replace(/[^\d,-]/g, '').replace(',', '.'));

describe.each(Object.entries(G))('%s', (nome, g) => {
  const r = analisar(nome);
  if (g.sem_nenhum_grafico) {
    it('documento sem tabela não ganha gráfico inventado', async () => expect((await r).specs).toEqual([]));
    return;
  }
  it('lê a tabela certa (sem título, sem linha de total)', async () => {
    const { t } = await r;
    if (g.linhas) expect(t.rows.length).toBe(g.linhas);
    if (g.colunas) expect(t.columns.length).toBe(g.colunas);
  });
  it('entende o papel de cada coluna', async () => {
    const { sem, prof } = await r;
    const papel = Object.fromEntries(sem.map((s) => [s.name, s.role === 'measure' ? (s.additive ? 'soma' : 'media') : s.role]));
    const espera: Record<string, string[]> = {};
    for (const c of g.tempo ?? []) espera[c] = ['time'];
    for (const c of g.ids ?? []) espera[c] = ['identifier'];
    for (const c of g.categorias ?? []) espera[c] = ['dimension', 'flag'];
    for (const c of g.soma ?? []) espera[c] = ['soma'];
    for (const c of g.media ?? []) espera[c] = ['media'];
    const errados = Object.entries(espera).filter(([c, p]) => !p.includes(papel[c]!)).map(([c, p]) => `${c}: esperava ${p.join('/')}, veio ${papel[c]} (${prof.find((x) => x.name === c)?.type})`);
    expect(errados.join(' | ')).toBe('');
  });
  it('unidades', async () => {
    const { un } = await r;
    for (const [c, u] of Object.entries(g.unidades ?? {})) expect([c, un.de[c] ?? null]).toEqual([c, u]);
  });
  it('faz os gráficos que o conteúdo pede e nenhum sem sentido', async () => {
    const { specs, sem } = await r;
    const faltam = (g.devem ?? []).filter((q) => !specs.some((s) => Object.entries(q).every(([k, c]) => (k === 'x|y' ? colunasDe(s).includes(c) : k === 'x' ? s.x === c || s.seriesBy === c : s.y === c || (s.series ?? []).includes(c) || (s.kind === 'hist' && s.x === c)))));
    expect(JSON.stringify(faltam)).toBe('[]');
    const naoSoma = [...(g.media ?? []), ...(g.sem_soma ?? []), ...sem.filter((s) => s.role === 'measure' && !s.additive).map((s) => s.name)];
    expect(specs.filter((s) => s.y && s.kind !== 'scatter' && naoSoma.includes(s.y) && (s.agg ?? 'sum') === 'sum').map((s) => s.title).join(' | ')).toBe('');
    expect(specs.filter((s) => (g.ids ?? []).some((c) => s.y === c || (s.kind === 'hist' && s.x === c) || (s.kind === 'scatter' && s.x === c))).map((s) => s.title).join(' | ')).toBe('');
  });
  it('nenhuma coluna some: ou tem gráfico, ou tem motivo', async () => {
    const { fichas: f, t } = await r;
    if (!t.tidy) expect(f.filter((x) => !x.graficos.length && !x.motivo).map((x) => x.coluna)).toEqual([]);
    if (!t.tidy) expect(f.length).toBe(t.columns.length);
    for (const c of [...(g.sem_grafico ?? []), ...(g.texto ?? [])]) expect(f.find((x) => x.coluna === c)?.graficos).toEqual([]);
  });
  it('indicadores batem com a conta feita fora do painel', async () => {
    const { ind, prof, t } = await r;
    for (const c of [...(g.media ?? []), ...(g.sem_soma ?? [])]) expect(ind.map((x) => x.nome), `soma sem sentido de ${c}`).not.toContain(`Total de ${nomear(c, t.columns, true)}`);
    for (const [k, v] of Object.entries(g.indicadores ?? {})) {
      const achou = ind.find((x) => x.nome === (g.apelidos?.[k] ?? k));
      expect(achou, `${k} em ${ind.map((x) => x.nome).join(', ')}`).toBeTruthy();
      // a conta tem de bater nos centavos; o texto do cartão, na precisão que ele mostra (acima de 100 mil não há centavos)
      expect(prof.some((p) => [p.sum, p.mean].some((x) => x != null && Math.abs(x - v) <= 0.011)), `${k}: nenhuma coluna soma ${v}`).toBe(true);
      const casas = (achou!.valor.split(',')[1] ?? '').replace(/\D/g, '').length;
      expect(Math.abs(numero(achou!.valor) - v), `${k}: ${achou!.valor}`).toBeLessThanOrEqual(0.5 * 10 ** -casas + 0.001);
    }
  });
  it('títulos e avisos dizem a verdade', async () => {
    const { lidos, un, t } = await r;
    const titulos = lidos.map((x) => x.e.titulo.replace(/\u00a0/g, ' '));
    for (const partes of g.titulos ?? []) expect(titulos.some((x) => partes.every((p) => x.includes(p))), `${partes.join(' + ')} em: ${titulos.join(' | ')}`).toBe(true);
    for (const a of g.avisos ?? []) expect(un.criterios.join(' ')).toContain(a);
    for (const n of g.nao_dizer ?? []) expect(titulos.filter((x) => x.includes(n))).toEqual([]);
    for (const x of titulos) expect(x).not.toMatch(/NaN|undefined|Infinity|null/);
    for (const [c, v] of Object.entries(g.minimo ?? {})) expect(Math.min(...t.rows.map((l) => toNumber(l[c] ?? null) ?? Infinity))).toBe(v);
  });
  if (g.evolucao_mensal)
    it('períodos em colunas viram uma linha do tempo com a soma certa', async () => {
      const { lidos } = await r;
      const somas = lidos.filter((x) => x.d && x.d.labels.length === g.evolucao_mensal!.length).map((x) => (x.d!.datasets ? x.d!.labels.map((_, i) => x.d!.datasets!.reduce((a, s) => a + s.values[i]!, 0)) : x.d!.values));
      expect(somas).toContainEqual(g.evolucao_mensal);
    });
});
