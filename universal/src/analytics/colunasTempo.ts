import { ordemNoTempo, toNumber } from '../profile.js';
import type { ChartSpec, ColProfile, Kpi, Table } from '../types.js';
import { aggFor, type Semantic } from './semantic.js';

/**
 * Tabela “larga”: os períodos estão nas colunas (Jan, Fev, Mar… ou 2021, 2022, 2023…) e cada linha é um item.
 * Um gráfico para cada mês repetiria a mesma pergunta; juntas, essas colunas contam uma história no tempo.
 */
export function colunasDeTempo(prof: ColProfile[], sem: Semantic[]): string[] {
  const cols = prof
    .map((p) => ({ p, n: ordemNoTempo(p.name) }))
    .filter((c): c is { p: ColProfile; n: number } => c.n != null && (c.p.type === 'number' || c.p.type === 'integer') && sem.find((s) => s.name === c.p.name)?.role === 'measure');
  if (cols.length < 3 || cols.some((c, i) => i > 0 && c.n <= cols[i - 1]!.n)) return [];
  return cols.map((c) => c.p.name);
}

export function graficosDeColunasTempo(t: Table, prof: ColProfile[], sem: Semantic[], cols: string[]): ChartSpec[] {
  const media = cols.some((c) => aggFor(sem.find((s) => s.name === c)) === 'mean');
  const faixa = `${cols[0]} a ${cols[cols.length - 1]}`;
  const palavra = media ? 'Média' : 'Total';
  const base = { kind: 'pivot' as const, series: cols, porColunas: true, y: 'Valor', agg: media ? ('mean' as const) : ('sum' as const) };
  const out: ChartSpec[] = [
    { ...base, id: 'tempo:evolucao', style: 'line', period: true, keepOrder: true, lockStyle: cols.length >= 6, title: `${palavra} por período (${faixa})`, description: `${palavra} de todas as linhas em cada uma das ${cols.length} colunas de período, de ${faixa}.`, score: 98 },
  ];
  const item = prof.find((p) => ['category', 'text', 'id'].includes(p.type) && !p.period && p.unique >= 2 && sem.find((s) => s.name === p.name)?.role !== 'time');
  // matrículas, população e estoque se repetem de um ano para o outro: somar os anos contaria a mesma coisa várias vezes
  const ultimo = cols[cols.length - 1]!;
  if (item && porAno(cols)) out.push({ ...base, id: 'tempo:itens', series: [ultimo], style: 'hbar', x: item.name, title: `Valor por ${item.name} em ${ultimo}`, description: `Valor de “${ultimo}”, o período mais recente do arquivo, para cada “${item.name}”.`, score: 96 });
  // a planilha que já traz a coluna “Total” ganha o gráfico dela: somar de novo só repetiria
  else if (item && !prof.some((p) => /^total\b/i.test(p.name.trim()))) out.push({ ...base, id: 'tempo:itens', style: 'hbar', x: item.name, title: `${palavra} por ${item.name} (${faixa})`, description: `${media ? 'Média' : 'Soma'} das ${cols.length} colunas de período para cada “${item.name}”.`, score: 96 });
  return out;
}

const porAno = (cols: string[]) => cols.every((c) => /^\d{4}$/.test(c.trim()));

/** Indicador que resume os períodos de uma vez, no lugar de um total para cada mês. */
export function indicadorDeColunasTempo(t: Table, cols: string[], f: (n: number, col: string) => string): Kpi {
  const de = (c: string) => t.rows.reduce((x, r) => x + (toNumber(r[c] ?? null) ?? 0), 0);
  const [a, z] = [cols[0]!, cols[cols.length - 1]!];
  if (porAno(cols)) return { label: `Total em ${z}`, value: f(de(z), z), hint: `em ${a}: ${f(de(a), a)}` };
  const total = cols.reduce((s, c) => s + de(c), 0);
  return { label: `Total de ${cols[0]} a ${cols[cols.length - 1]}`, value: f(total, cols[0]!), hint: `soma das ${cols.length} colunas de período` };
}
