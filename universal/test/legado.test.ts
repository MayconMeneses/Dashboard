import { describe, expect, it } from 'vitest';
import { conferirLegado } from '../src/app/legado.js';
import { semanticProfile } from '../src/analytics/semantic.js';
import { unidadeDoGrafico, unidades } from '../src/analytics/nomes.js';
import { parseFile } from '../src/parse.js';
import { parseProject } from '../src/project.js';
import { profileTable } from '../src/profile.js';
import { chartData, kpis, suggestCharts } from '../src/suggest.js';

const ler = async (linhas: string[]) => { const t = (await parseFile('x.csv', new TextEncoder().encode(linhas.join('\n')))).tables[0]!; return { t, p: profileTable(t) }; };
const papel = async (coluna: string, valores: (string | number)[]) => { const { t, p } = await ler([`nome;${coluna}`, ...valores.map((v, i) => `item ${i};${v}`)]); return semanticProfile(t, p).find((s) => s.name === coluna)!; };
const oito = [120, 340, 560, 210, 980, 430, 770, 650];

describe('projeto salvo por versão anterior', () => {
  const st = { porPosicao: true, removed: ['hist-5', 'evo:data:valor'], chartOrder: ['cat-1'], styleChoice: { 'cat-1': 'donut', 'cob:uf': 'bar' }, filters: { uf: 'CE' } };
  it('arquivo lido do mesmo jeito: as escolhas valem', async () => {
    const { t, p } = await ler(['uf;casos', 'CE;1', 'PI;2', 'CE;3']);
    expect(conferirLegado(st, t, p)).toMatchObject({ estado: { removed: st.removed, chartOrder: ['cat-1'] }, aviso: '' });
  });
  it('coluna lida de outro jeito: não aplica posição que agora aponta para outro gráfico, avisa e mantém o resto', async () => {
    const { t, p } = await ler(['isbn;uf;casos', ...oito.map((v, i) => `${9788500000000 + i * 7};CE;${v}`)]);
    const r = conferirLegado(st, t, p);
    expect(r.estado).toMatchObject({ removed: ['evo:data:valor'], chartOrder: [], styleChoice: { 'cob:uf': 'bar' }, filters: { uf: 'CE' } });
    expect(r.aviso).toContain('“isbn”');
  });
  it.each([['mês/ano por extenso', ['m;v', 'jan/25;1', 'fev/25;2', 'mar/25;3']], ['linha de total', ['m;v', 'a;1', 'b;2', 'Total;3']], ['negativo contábil', ['m;v', 'a;(1,00)', 'b;(2,00)', 'c;3,00']]])('percebe a mudança: %s', async (_n, l) => {
    const { t, p } = await ler(l);
    expect(conferirLegado(st, t, p).aviso).not.toBe('');
  });
  it('só projeto anterior à 0.10.0 é marcado', () => {
    const abrir = (painel: string) => parseProject(JSON.stringify({ tipo: 'dashboard-universal-projeto', versao: 1, painel, estado: { removed: [] } })).estado.porPosicao;
    expect([abrir('0.9.0'), abrir('0.10.0')]).toEqual([true, undefined]);
  });
});

describe('nomes parecidos que não podem enganar', () => {
  it.each(['Patrimônio líquido', 'Ensino médio', 'Tarifas bancárias', 'tarifas'])('“%s” continua somável', async (c) => expect(await papel(c, oito)).toMatchObject({ role: 'measure', additive: true }));
  it.each(['ticket médio', 'valor_medio', 'tarifa_media'])('“%s” pede média', async (c) => expect(await papel(c, oito)).toMatchObject({ role: 'measure', additive: false }));
  it('colocação é posição, mas com R$ é valor', async () => {
    expect((await papel('ranking', [1, 2, 3, 4, 5, 6, 7])).role).toBe('identifier');
    expect((await papel('posição', oito.map((v) => `R$ ${v},00`))).role).toBe('measure');
  });
});

describe('períodos nas colunas: unidade e soma', () => {
  const analisar = async (l: string[]) => { const { t, p } = await ler(l); const s = suggestCharts(t, p, 2); return { t, s, k: kpis(t, p), u: unidadeDoGrafico(s[0]!, unidades(t, p, semanticProfile(t, p), {}).de) }; };
  it('leva o R$ e o % das células', async () => {
    expect((await analisar(['item;Jan;Fev;Mar', 'a;R$ 1,00;R$ 2,00;R$ 3,00', 'b;R$ 4,00;R$ 5,00;R$ 6,00'])).u).toBe('R$');
    const pct = await analisar(['item;Jan;Fev;Mar', 'a;10%;20%;30%', 'b;30%;40%;50%']);
    expect([pct.u, pct.s[0]!.agg]).toEqual(['%', 'mean']);
    expect(chartData(pct.t, pct.s[0]!).values).toEqual([20, 30, 40]);
  });
  it('anos não se somam: usa o mais recente', async () => {
    const r = await analisar(['cidade;2022;2023;2024', 'a;10;20;30', 'b;1;2;3']);
    expect(r.k.find((x) => x.label === 'Total em 2024')).toMatchObject({ value: '33', hint: 'em 2022: 11' });
    const itens = r.s.find((x) => x.id === 'tempo:itens')!;
    expect(chartData(r.t, itens)).toMatchObject({ labels: ['a', 'b'], values: [30, 3] });
  });
});
