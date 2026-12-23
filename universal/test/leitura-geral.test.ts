import { describe, expect, it } from 'vitest';
import { colunasDeTempo } from '../src/analytics/colunasTempo.js';
import { conclusao } from '../src/analytics/conclusao.js';
import { insightFor } from '../src/analytics/insights.js';
import { exibir } from '../src/analytics/nomes.js';
import { semanticProfile } from '../src/analytics/semantic.js';
import { linhasDeTotal, parseFile } from '../src/parse.js';
import { unirPaginas } from '../src/pdfPaginas.js';
import { comoAparece, formatoDoCodigo } from '../src/xlsxFormatos.js';
import { ordemNoTempo, profileTable, toDate, toNumber } from '../src/profile.js';

const csv = async (linhas: string[]) => (await parseFile('x.csv', new TextEncoder().encode(linhas.join('\n')))).tables[0]!;

describe('números como as pessoas escrevem', () => {
  it.each([['-R$ 1.234,50', -1234.5], ['R$ -10,00', -10], ['R$ 10,00', 10], ['(1.000,00)', -1000], ['(R$ 25,00)', -25], ['€ 1.234,50', 1234.5], ['1.234,50 €', 1234.5], ['£ 3,20', 3.2], ['+5,5%', 5.5], ['- 12,5', -12.5]])('%s = %d', (s, v) => expect(toNumber(s)).toBe(v));
  it.each(['(11)', '(85) 9999-1234', '--5', '-R$ -5', '12-05', 'R$', '1,2,3', 'A 10', '10 kg'])('“%s” não vira número', (s) => expect(toNumber(s)).toBeNull());
});

describe('datas como as pessoas escrevem', () => {
  const utc = (a: number, m: number, d: number, h = 0, mi = 0) => Date.UTC(a, m - 1, d, h, mi);
  it.each([['25/12/2025 14:30', utc(2025, 12, 25, 14, 30)], ['25.12.2025', utc(2025, 12, 25)], ['25-12-2025', utc(2025, 12, 25)], ['03/2025', utc(2025, 3, 1)], ['mar/25', utc(2025, 3, 1)], ['março de 2025', utc(2025, 3, 1)], ['2025-01-31 23:30:00', utc(2025, 1, 31, 23, 30)]])('%s', (s, v) => expect(toDate(s)).toBe(v));
  it.each(['31/02/2025', '13/2025', '1.2.3', '10.20.3000', 'casa 25', 'marte 2025', '99-99-2025'])('“%s” não vira data', (s) => expect(toDate(s)).toBeNull());
});

describe('linhas de total do próprio arquivo', () => {
  it('sai a que confere com a soma, inclusive subtotais e total geral', () => expect([...linhasDeTotal([['a', 10], ['b', 20], ['Subtotal', 30], ['c', 5], ['d', 5], ['Subtotal', 10], ['Total geral', 40]])]).toEqual([2, 5, 6]));
  it('fica a que não confere: pode ser um item com esse nome', () => expect(linhasDeTotal([['a', 10], ['b', 20], ['Total', 99]]).size).toBe(0));
  it('“Total Flex” e “Totalmente pago” não são linha de total', () => expect(linhasDeTotal([['a', 10], ['b', 20], ['Total Flex', 30], ['Totalmente pago', 30]]).size).toBe(0));
  it('o painel avisa que tirou', async () => {
    const t = await csv(['item;valor', 'a;10', 'b;20', 'c;30', 'Total;60']);
    expect(t.rows).toHaveLength(3);
    expect(t.notes!.join(' ')).toContain('1 linha(s) de total');
  });
});

describe('períodos escritos nas colunas', () => {
  const tempo = async (l: string[]) => { const t = await csv(l); const p = profileTable(t); return colunasDeTempo(p, semanticProfile(t, p)); };
  it('reconhece meses, mês/ano e anos', async () => {
    expect(await tempo(['item;Jan;Fev;Mar', 'a;1;2;3', 'b;4;5;6'])).toEqual(['Jan', 'Fev', 'Mar']);
    expect(await tempo(['item;nov/24;dez/24;jan/25', 'a;1;2;3', 'b;4;5;6'])).toHaveLength(3);
    expect(await tempo(['município;2021;2022;2023', 'a;11;12;13', 'b;14;15;16'])).toEqual(['2021', '2022', '2023']);
  });
  it('não força quando faltam colunas, a ordem é outra ou o conteúdo é texto', async () => {
    expect(await tempo(['item;Jan;Fev', 'a;1;2', 'b;4;5'])).toEqual([]);
    expect(await tempo(['item;Mar;Jan;Fev', 'a;1;2;3', 'b;4;5;6'])).toEqual([]);
    expect(await tempo(['item;Jan;Fev;Mar', 'a;ok;ok;não', 'b;ok;não;ok'])).toEqual([]);
  });
  it('ordemNoTempo ignora palavra que não é período', () => expect(['Total', 'Meta 2025', 'maior', '1234'].map(ordemNoTempo)).toEqual([null, null, null, null]));
});

describe('frases do destaque', () => {
  const barra = { id: 'b', kind: 'bar', x: 'cidade', y: 'v', agg: 'sum', keepOrder: true, title: '', description: '', score: 1 } as const;
  it('só compara o primeiro com o último quando o eixo é o tempo', () => {
    expect(insightFor(barra, { labels: ['A', 'B'], values: [1, 50] })).not.toMatch(/De A a B/);
    expect(insightFor({ ...barra, period: true }, { labels: ['2024', '2025'], values: [10, 15] })).toContain('De 2024 a 2025: +50%');
  });
  it('mês incompleto fica fora da comparação, e percentual muda em pontos', () => {
    const linha = { ...barra, kind: 'line' } as const;
    expect(insightFor(linha, { labels: ['2025-01', '2025-02', '2025-03'], values: [1, 10, 15] }, { inicio: true, fim: false })).toContain('De fev/2025 a mar/2025: +50%');
    expect(insightFor({ ...linha, agg: 'mean', unit: '%' }, { labels: ['2025-01', '2025-02'], values: [40, 50] })).toContain('+10 pontos percentuais');
  });
  it('pico repetido diz quantas vezes, e por dia não compara as pontas', () => {
    const dia = { ...barra, kind: 'line', x: 'd', agg: 'mean', passo: 'dia' } as const;
    const d = { labels: ['2025-05-01', '2025-05-02', '2025-05-03', '2025-05-04'], values: [5, 9, 5, 9] };
    expect(conclusao(dia, { name: 't', columns: ['d', 'v'], rows: [] }, 'evolucao', d)).toBe('V: pico de 9, repetido em 2 períodos');
    expect(insightFor(dia, d)).not.toMatch(/ a 04\/05\/2025: /);
  });
  it('acento em -ência e -ância', () => expect([exibir('incidencia_mensal', ['incidencia_mensal']), exibir('distancia', ['distancia'])]).toEqual(['Incidência mensal', 'Distância']));
});

describe('formato da célula no Excel', () => {
  it.each([['0%', '%'], ['0.00%', '%'], ['"R$" #,##0.00', 'R$'], ['_-[$R$-416]\\ * #,##0.00_-', 'R$'], ['&quot;R$&quot;\\ #,##0.00', 'R$'], ['[$€-407] #,##0', '€'], ['[$$-409]#,##0.00', '$'], ['"$"#,##0', '$'], ['General', undefined], ['dd/mm/yyyy', undefined], ['#,##0.00', undefined], ['0" (100% = meta)"', undefined], ['[$-416]mmm/yy', undefined]])('%s → %s', (c, f) => expect(formatoDoCodigo(c)).toBe(f));
  it('escreve como a planilha mostra, sem perder casas', () => expect([comoAparece(0.6, '%'), comoAparece(0.07, '%'), comoAparece(-0.125, '%'), comoAparece(1234.5, 'R$'), comoAparece(-10.3333, 'R$')]).toEqual(['60%', '7%', '-12,5%', 'R$ 1.234,50', '-R$ 10,3333']));
});

describe('tabela de PDF que passa de uma página para outra', () => {
  const cab = ['Item', 'Cidade', 'Valor'];
  it('tira cabeçalho, título e número de página repetidos', () => expect(unirPaginas([[['Relatório', '', ''], cab, ['a', 'X', '1'], ['Página 1 de 2', '', '']], [['Relatório', '', ''], cab, ['b', 'Y', '2'], ['Página 2 de 2', '', '']]])).toEqual([['Relatório', '', ''], cab, ['a', 'X', '1'], ['b', 'Y', '2'], []]));
  it('continua sem cabeçalho na segunda página', () => expect(unirPaginas([[cab, ['a', 'X', '1']], [['b', 'Y', '2']]])).toEqual([cab, ['a', 'X', '1'], ['b', 'Y', '2'], []]));
  it('título diferente em cada página: quadros separados', () => expect(unirPaginas([[['Janeiro', '', ''], cab, ['a', 'X', '1']], [['Fevereiro', '', ''], cab, ['a', 'X', '2']]]).filter((r) => !r.length)).toHaveLength(2));
  it('ano sozinho no alto da página não é número de página', () => expect(unirPaginas([[['2023'], cab, ['a', 'X', '1']], [['2024'], cab, ['a', 'X', '2']]])).toContainEqual(['2024']));
});
