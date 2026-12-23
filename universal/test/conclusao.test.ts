import { describe, expect, it } from 'vitest';
import { chartData, faixasInteiras, faixasRedondas } from '../src/analytics/chartData.js';
import { conclusao, maiorDesvio, semVariacao } from '../src/analytics/conclusao.js';
import { bonito, comUnidade, exibir, nomear, unidadeDoGrafico, unidades, valorDe } from '../src/analytics/nomes.js';
import { semanticProfile } from '../src/analytics/semantic.js';
import { profileTable } from '../src/profile.js';
import { agrupar, guiaDeLeitura, maisVariados, principaisAchados } from '../src/reports/resumo.js';
import { emPares } from '../src/report.js';
import { peso } from '../src/app/destaque.js';
import type { ChartSpec, Row, Table } from '../src/types.js';

const tab = (rows: Row[]): Table => ({ name: 't', columns: Object.keys(rows[0]!), rows });
const spec = (x: Partial<ChartSpec>): ChartSpec => ({ id: 'a', kind: 'hbar', title: 't', description: 'd', score: 1, ...x });
const nb = (s: string) => s.replace(/\u00a0/g, ' ');

describe('nomes de leitura', () => {
  it('arruma o que está em formato de sistema e respeita o que já está escrito', () => {
    expect(['situacao', 'data_abertura', 'uf', 'acao', 'dataAbertura', 'DT_ADMISSAO', 'Valor_Total', 'Vendas_SP', 'os'].map(bonito)).toEqual(['Situação', 'Data abertura', 'UF', 'Ação', 'Data abertura', 'Dt admissão', 'Valor total', 'Vendas SP', 'OS']);
    for (const n of ['Nome do Cliente', 'VALOR', 'Situação', 'UF']) expect(bonito(n)).toBe(n);
  });
  it('não inventa acento em palavra ambígua nem troca “os” no meio do nome', () => {
    expect(bonito('pais')).toBe('Pais');
    expect(bonito('marco')).toBe('Marco');
    expect(bonito('todos_os_itens')).toBe('Todos os itens');
  });
  it('duas colunas que ficariam iguais seguem como no arquivo; valor de categoria não muda', () => {
    expect(exibir('data_fim', ['data_fim', 'data fim'])).toBe('data_fim');
    expect(exibir('norte', ['regiao'])).toBe('norte');
  });
  it('troca só o nome da coluna, e fora das aspas só quando pedido', () => {
    expect(nomear('Soma de “valor_pago” por valor_pago', ['valor_pago'])).toBe('Soma de “Valor pago” por valor_pago');
    expect(nomear('Registros por uf', ['uf'], true)).toBe('Registros por UF');
    expect(nomear('municipios', ['municipio'], true)).toBe('municipios');
  });
});

describe('unidades', () => {
  const un = (rows: Row[], def = {}) => {
    const t = tab(rows);
    const p = profileTable(t);
    return unidades(t, p, semanticProfile(t, p), def);
  };
  const rep = (f: (i: number) => Row) => Array.from({ length: 12 }, (_, i) => f(i));
  it('símbolo na célula manda; nome claro também vale e fica registrado', () => {
    expect(un(rep((i) => ({ gasto: `R$ ${i + 1},50`, x: 'a' }))).de).toEqual({ gasto: 'R$' });
    const u = un(rep((i) => ({ produto: `p${i % 3}`, preco: i + 1.5 })));
    expect(u.de).toEqual({ preco: 'R$' });
    expect(u.criterios.join()).toMatch(/pelo nome da coluna/);
  });
  it('não chama de dinheiro o que é outra coisa', () => {
    expect(un(rep((i) => ({ sensor: `s${i % 3}`, valor: i + 1.5 }))).de).toEqual({});
    expect(un(rep((i) => ({ medico: `m${i % 3}`, receitas: i + 1 }))).de).toEqual({});
    expect(un(rep((i) => ({ aluno: `m${i}`, mensalidades_atrasadas: i % 4 }))).de).toEqual({});
  });
  it('moedas misturadas: sem unidade e com aviso', () => {
    const u = un(rep((i) => ({ valor: i % 2 ? `R$ ${i},00` : `US$ ${i},00`, x: 'a' })));
    expect(u.de).toEqual({});
    expect(u.criterios.join()).toMatch(/mistura moedas/);
  });
  it('o usuário pode trocar e pode tirar a unidade deduzida', () => {
    const l = rep((i) => ({ produto: `p${i % 3}`, preco: i + 1.5 }));
    expect(un(l, { preco: 'kg' }).de).toEqual({ preco: 'kg' });
    expect(un(l, { preco: '' }).de).toEqual({});
  });
  it('escreve o número com a unidade; contagem e barras do histograma não levam', () => {
    expect(nb(comUnidade(37800, 'R$'))).toBe('R$ 37.800');
    expect(nb(comUnidade(-12.5, 'R$'))).toBe('-R$ 12,50');
    expect(comUnidade(5, '%')).toBe('5%');
    expect(valorDe(spec({ kind: 'hist', unit: 'R$' }))(12)).toBe('12');
    expect(valorDe(spec({ agg: 'count', unit: 'R$' }))(12)).toBe('12');
  });
  it('gráfico de várias colunas só tem unidade se for a mesma em todas', () => {
    const de = { a: 'R$', b: 'R$', c: '%' };
    expect(unidadeDoGrafico(spec({ kind: 'multi', series: ['a', 'b'] }), de)).toBe('R$');
    expect(unidadeDoGrafico(spec({ kind: 'multi', series: ['a', 'c'] }), de)).toBeUndefined();
    expect(unidadeDoGrafico(spec({ agg: 'ratio', y: 'a' }), de)).toBe('%');
  });
});

describe('conclusão no título', () => {
  const serie = (vs: number[], extra: Partial<ChartSpec> = {}) => {
    const t = tab(vs.map((valor, i) => ({ ano: String(2015 + i), valor })));
    const s = spec({ kind: 'bar', x: 'ano', y: 'valor', agg: 'sum', period: true, keepOrder: true, ...extra });
    return nb(conclusao(s, t, 'evolucao', { labels: t.rows.map((r) => String(r.ano)), values: vs }));
  };
  it('alta, queda, estável e constante', () => {
    expect(serie([100, 120, 154.5])).toBe('Valor: alta de 54,5% entre 2015 e 2017');
    expect(serie([100, 90, 80])).toBe('Valor: queda de 20% entre 2015 e 2017');
    expect(serie([100, 101, 102])).toBe('Valor: estável entre 2015 e 2017');
    expect(serie([5, 5, 5])).toBe('Valor: sem mudança entre 2015 e 2017');
  });
  it('o meio não é escondido pelas pontas: pico e vale', () => {
    expect(serie([100, 200, 110])).toBe('Valor: pico em 2016 (200)');
    expect(serie([100, 40, 110])).toBe('Valor: menor valor em 2016 (40)');
    expect(serie([100, 40, 200, 100])).toBe('Valor: sobe e desce, de 40 (2016) a 200 (2017)');
  });
  it('contagem pequena não vira porcentagem; taxa muda em pontos percentuais', () => {
    expect(serie([2, 2, 3], { agg: 'count' })).toBe('Registros: de 2 em 2015 para 3 em 2017');
    expect(serie([4, 5, 6], { agg: 'mean', unit: '%' })).toBe('Valor: alta de 2 pontos percentuais entre 2015 e 2017');
  });
  it('mês incompleto na ponta não vira queda', () => {
    const dias: Row[] = [];
    for (const [m, n] of [[1, 31], [2, 28], [3, 31]] as const) for (let d = 1; d <= n; d++) dias.push({ data: `2025-${String(m).padStart(2, '0')}-${String(d).padStart(2, '0')}` });
    for (let d = 1; d <= 5; d++) dias.push({ data: `2025-04-0${d}` });
    const t = tab(dias);
    const s = spec({ kind: 'line', x: 'data', agg: 'count' });
    expect(conclusao(s, t, 'evolucao', chartData(t, s))).toBe('Registros: estável entre jan/2025 e mar/2025');
  });
  it('comparação: fatia de verdade, vazios declarados e empate', () => {
    const t = tab([...Array.from({ length: 6 }, () => ({ canal: 'Loja' })), ...Array.from({ length: 4 }, () => ({ canal: 'Site' }))]);
    const s = spec({ x: 'canal', agg: 'count' });
    expect(conclusao(s, t, 'ranking', chartData(t, s))).toBe('Canal: “Loja” é o mais frequente, com 60% dos registros');
    const v = tab([...t.rows, { canal: null }]);
    expect(conclusao(s, v, 'ranking', chartData(v, s))).toBe('Canal: “Loja” é o mais frequente, com 60% dos registros preenchidos');
    const e = { labels: ['A', 'B', 'C'], values: [5, 5, 1] };
    expect(conclusao(s, t, 'ranking', e)).toBe('Canal: A e B empatados na frente (5 registros cada)');
  });
  it('cruzamento: só vira título com registros suficientes e diferença grande', () => {
    const d = (n: number) => ({ labels: ['A', 'B'], values: [], datasets: [{ label: 'Sim', values: [n * 0.9, n * 0.5] }, { label: 'Não', values: [n * 0.1, n * 0.5] }] });
    expect(maiorDesvio(d(100))!.firme).toBe(true);
    expect(maiorDesvio(d(10))!.firme).toBe(false);
    expect(maiorDesvio(d(100), false)!.firme).toBe(false);
  });
  it('sem variação: só quando todos os itens têm o mesmo valor', () => {
    expect(semVariacao(spec({}), { labels: ['a', 'b'], values: [3, 3] })).toBe(true);
    expect(semVariacao(spec({}), { labels: ['a', 'b'], values: [3, Number.NaN] })).toBe(false);
    expect(semVariacao(spec({ kind: 'hist' }), { labels: ['a', 'b'], values: [3, 3] })).toBe(false);
  });
});

describe('faixas do mesmo tamanho', () => {
  it('toda faixa tem o mesmo tamanho, cobre tudo e sobra o mínimo', () => {
    for (let n = 13; n <= 100; n++) {
      const f = faixasInteiras(1, n);
      expect(f.passo * f.n).toBe(n + f.sobra);
      expect(f.sobra).toBeLessThan(f.passo);
      expect(f.n).toBeGreaterThanOrEqual(5);
      expect(f.n).toBeLessThanOrEqual(12);
    }
    expect(faixasInteiras(1, 60)).toEqual({ inicio: 1, passo: 5, n: 12, sobra: 0 });
    expect(faixasInteiras(1, 30).sobra).toBe(0);
  });
  it('dinheiro e intervalos largos usam faixas redondas, sem perder nenhum valor', () => {
    const v = Array.from({ length: 200 }, (_, i) => 20.5 + ((i * 37) % 197));
    const g = chartData(tab(v.map((x) => ({ x }))), spec({ kind: 'hist', x: 'x' }));
    expect(g.labels[0]).toBe('20–40');
    expect(g.values.reduce((a, b) => a + b, 0)).toBe(200);
    for (const [lo, hi] of [[0.001, 0.0093], [-50.5, 80.2], [1234.5, 98765.4], [0, 1]] as const) {
      const f = faixasRedondas(lo, hi, 12);
      expect(f.inicio).toBeLessThanOrEqual(lo);
      expect(f.inicio + f.n * f.passo).toBeGreaterThanOrEqual(hi - 1e-9);
      expect(f.n).toBeLessThanOrEqual(12);
      expect(f.n).toBeGreaterThanOrEqual(4);
    }
    const s = chartData(tab([1320, 2100, 5400, 9800, 1500].map((x) => ({ x }))), spec({ kind: 'hist', x: 'x' }));
    expect(s.labels[0]).toBe('1.000–1.999');
  });
});

describe('relatório e hierarquia', () => {
  it('sem variação não gasta vaga do resumido nem vira achado', () => {
    const c = [{ title: 'p', grupo: 'evolucao' as const, insight: 'igual', plano: true, titulo: 'x' }, { title: 'a', grupo: 'evolucao' as const, insight: 'i', titulo: 'Custo: alta de 10%' }, { title: 'b', grupo: 'ranking' as const, insight: 'j' }];
    expect(maisVariados(c, 2).map((x) => x.title)).toEqual(['a', 'b']);
    expect(principaisAchados({ charts: c, limits: [] })).toEqual(['Custo: alta de 10%', 'b: j']);
    expect(agrupar(c)[0]!.charts).toHaveLength(2);
  });
  it('gráficos pequenos ficam em pares e nenhum se perde', () => {
    const g = (title: string, metade?: boolean) => ({ title, metade, paragraphs: [], images: [] });
    expect(emPares([g('1', true), g('2'), g('3', true), g('4', true)]).map((l) => l.map((x) => x.title))).toEqual([['1', '3'], ['2'], ['4']]);
  });
  it('o guia explica cada tipo uma vez só', () => {
    const g = guiaDeLeitura([{ forma: 'line', comoLer: 'L', grupo: 'evolucao', cuidado: 'C' }, { forma: 'line', comoLer: 'L', grupo: 'evolucao', cuidado: 'C' }]);
    expect(g).toEqual({ comoLer: [['Linha', 'L']], cuidados: [['Evolução no tempo', 'C']] });
  });
  it('principal: medida no tempo antes de contagem; sem conclusão não abre o painel', () => {
    const e = { titulo: 'x', plano: false, medida: true, grupo: 'evolucao' } as Parameters<typeof peso>[0] & object;
    expect(peso(e)).toBeGreaterThan(peso({ ...e, medida: false }));
    expect(peso({ ...e, titulo: '' })).toBe(-1);
    expect(peso({ ...e, plano: true })).toBe(-1);
  });
});
