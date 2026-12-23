import { PERGUNTAS, type Pergunta } from '../analytics/curadoria.js';

/** o que o agrupamento precisa saber de um gráfico do relatório */
interface Item {
  title: string;
  grupo?: Pergunta;
  insight?: string;
}

const ORDEM = Object.keys(PERGUNTAS) as Pergunta[];

/** Gráficos reunidos pela pergunta que respondem, na ordem de leitura; os sem pergunta vão no fim. */
export function agrupar<T extends Item>(charts: T[]): { titulo: string; intro: string; charts: T[] }[] {
  const out = ORDEM.map((g) => ({ ...PERGUNTAS[g], charts: charts.filter((c) => c.grupo === g) })).filter((g) => g.charts.length);
  const soltos = charts.filter((c) => !c.grupo);
  if (soltos.length) out.push({ titulo: 'Outros gráficos', intro: '', charts: soltos });
  return out;
}

/** Um gráfico de cada pergunta antes de repetir pergunta: o resumo cobre mais assuntos com menos páginas. */
export function maisVariados<T extends Item>(charts: T[], limite: number): T[] {
  const vistos = new Set<string>();
  const primeiros = charts.filter((c) => !!c.grupo && !vistos.has(c.grupo) && !!vistos.add(c.grupo));
  const sel = new Set([...primeiros, ...charts].slice(0, limite));
  for (const c of charts) if (sel.size < limite) sel.add(c);
  return charts.filter((c) => sel.has(c));
}

/** Principais achados: o destaque do primeiro gráfico de cada pergunta, com o aviso de qualidade quando houver. */
export function principaisAchados(m: { charts: Item[]; limits: string[] }): string[] {
  const out = agrupar(m.charts).map((g) => g.charts.find((c) => c.insight && !/^(O valor foi o mesmo|Todos têm o mesmo|Cada eixo)/.test(c.insight)) ?? g.charts.find((c) => c.insight && !c.insight.startsWith('Cada eixo'))).filter((c): c is Item => !!c).slice(0, 7).map((c) => `${c.title}: ${c.insight}`);
  if (m.limits.length) out.push(`Antes de decidir com base nestes números, leia as ${m.limits.length} observações da seção 5 (limitações e avisos).`.replace('as 1 observações', 'a observação'));
  return out;
}
