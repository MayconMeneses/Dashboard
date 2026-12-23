import { describe, expect, it } from 'vitest';
import { chaveDoPasso, intervalo, nascimento, passoDoTempo, sequencia } from '../src/analytics/passo.js';
import type { Table } from '../src/types.js';

const tab = (datas: string[]): Table => ({ name: 't', columns: ['d'], rows: datas.map((d) => ({ d })) });

describe('tamanho do ponto na linha do tempo', () => {
  it('um ou dois meses: dia; vários meses: mês; dez anos ou mais: ano', () => {
    expect(passoDoTempo(tab(['01/03/2025', '02/03/2025', '03/03/2025', '10/03/2025', '01/04/2025']), 'd')).toBe('dia');
    expect(passoDoTempo(tab(['01/03/2025', '05/06/2025', '03/07/2025', '10/08/2025', '01/09/2025']), 'd')).toBeUndefined();
    expect(passoDoTempo(tab(['01/03/1990', '05/06/2005']), 'd')).toBe('ano');
  });
  it('poucos dias distintos não viram linha diária, e coluna sem data não quebra', () => {
    expect(passoDoTempo(tab(['01/03/2025', '01/03/2025', '02/03/2025']), 'd')).toBeUndefined();
    expect(passoDoTempo(tab(['x', 'y']), 'd')).toBeUndefined();
  });
  it('a sequência inclui o que não teve registro, inclusive na virada do ano e em ano bissexto', () => {
    expect(sequencia('2024-11', '2025-02')).toEqual(['2024-11', '2024-12', '2025-01', '2025-02']);
    expect(sequencia('2024-02-28', '2024-03-01', 'dia')).toEqual(['2024-02-28', '2024-02-29', '2024-03-01']);
    expect(sequencia('1998', '2001', 'ano')).toEqual(['1998', '1999', '2000', '2001']);
  });
  it('clicar no ponto filtra o período certo', () => {
    expect(intervalo('2024-02')).toEqual({ from: '2024-02-01', to: '2024-02-29' });
    expect(intervalo('2024-02-10')).toEqual({ from: '2024-02-10', to: '2024-02-10' });
    expect(intervalo('2024')).toEqual({ from: '2024-01-01', to: '2024-12-31' });
    expect(intervalo('Sobral')).toBeNull();
  });
  it('chave e nome de coluna de nascimento', () => {
    expect(chaveDoPasso(Date.UTC(2025, 4, 7, 23, 59), 'dia')).toBe('2025-05-07');
    expect([nascimento('data_nascimento'), nascimento('Nascimento'), nascimento('data_nasc'), nascimento('renascença'), nascimento('data')]).toEqual([true, true, true, false, false]);
  });
});
