import { describe, expect, it } from 'vitest';
import { colunasDeTempo } from '../src/analytics/colunasTempo.js';
import { semanticProfile } from '../src/analytics/semantic.js';
import { linhasDeTotal, parseFile } from '../src/parse.js';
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
