import { PERGUNTAS, type Pergunta } from '../analytics/curadoria.js';

/** o que o agrupamento precisa saber de um gráfico do relatório */
interface Item {
  title: string;
  grupo?: Pergunta;
  insight?: string;
  /** conclusão que serve de título; vazia quando os dados não sustentam uma */
  titulo?: string;
  /** todos os valores são iguais: vira frase, sem desenho */
  plano?: boolean;
}

/** Nome de cada desenho, para o guia de leitura. */
const FORMAS: Record<string, string> = { line: 'Linha', bar: 'Colunas', hbar: 'Barras horizontais', stacked: 'Colunas empilhadas', area: 'Área', percent: '100% empilhado', heatmap: 'Mapa de calor', radar: 'Radar', small: 'Gráficos pequenos', pareto: 'Pareto', donut: 'Rosca', hist: 'Histograma', scatter: 'Dispersão', map: 'Mapa', funnel: 'Funil', bubble: 'Bolhas', multi: 'Colunas agrupadas' };

/** Uma explicação de leitura por desenho e um cuidado por pergunta, sem repetir por gráfico. */
export function guiaDeLeitura(cs: { forma?: string; comoLer?: string; porQue?: string; grupo?: Pergunta; cuidado?: string }[]): { comoLer: [string, string][]; cuidados: [string, string][] } {
  const ler = new Map<string, [string, string]>();
  const cuidar = new Map<string, string>();
  for (const c of cs) {
    if (c.comoLer && !ler.has(c.comoLer)) ler.set(c.comoLer, [FORMAS[c.forma ?? ''] ?? 'Gráfico', (c.porQue ?? '').replace(/^Recomendado pelo sistema: /, '')]);
    if (c.cuidado && c.grupo && !cuidar.has(c.cuidado)) cuidar.set(c.cuidado, PERGUNTAS[c.grupo].titulo);
  }
  return { comoLer: [...ler].map(([t, [n, p]]) => [n, p ? `${t} Por que aparece aqui: ${p}` : t]), cuidados: [...cuidar].map(([t, n]) => [n, t]) };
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
export function maisVariados<T extends Item>(todos: T[], limite: number): T[] {
  // gráfico sem variação não gasta uma das vagas
  const charts = [...todos.filter((c) => !c.plano), ...todos.filter((c) => c.plano)];
  const vistos = new Set<string>();
  const primeiros = charts.filter((c) => !!c.grupo && !vistos.has(c.grupo) && !!vistos.add(c.grupo));
  const sel = new Set([...primeiros, ...charts].slice(0, limite));
  for (const c of charts) if (sel.size < limite) sel.add(c);
  return todos.filter((c) => sel.has(c));
}

/** Principais achados: o destaque do primeiro gráfico de cada pergunta, com o aviso de qualidade quando houver. */
export function principaisAchados(m: { charts: Item[]; limits: string[] }): string[] {
  const out = agrupar(m.charts).map((g) => g.charts.find((c) => c.titulo && !c.plano && !/quase igual|mesm[oa] |estável|sem relação/.test(c.titulo)) ?? g.charts.find((c) => c.titulo && !c.plano) ?? g.charts.find((c) => c.insight && !/^(O valor foi o mesmo|Todos têm o mesmo|Cada eixo)/.test(c.insight)) ?? g.charts.find((c) => c.insight && !c.insight.startsWith('Cada eixo'))).filter((c): c is Item => !!c).slice(0, 7).map((c) => c.titulo || `${c.title}: ${c.insight}`);
  const avisos = m.limits.filter((x) => !x.startsWith('Separador de colunas detectado'));
  if (avisos.length) out.push(`Antes de decidir com base nestes números, leia as ${avisos.length} observações da seção 5 (limitações e avisos).`.replace('as 1 observações', 'a observação'));
  return out;
}
