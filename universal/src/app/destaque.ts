import { guiaDeLeitura } from '../reports/resumo.js';
import { $, el } from './dom.js';
import { textosDe, type TextosDoCartao } from './explicaCartao.js';

/** Quanto o gráfico merece abrir o painel: medida antes de contagem, evolução antes de comparação; sem conclusão, não abre. */
export function peso(e: TextosDoCartao | null): number {
  if (!e?.titulo || e.plano) return -1;
  const tema = { evolucao: 3, ranking: 2, variacao: 2, composicao: 1, cruzamento: 1 }[e.grupo as string] ?? 0;
  return tema ? (e.medida ? 10 : 0) + tema : 0;
}

/** Todos os itens têm o mesmo valor: a frase já informa tudo, e o desenho fica guardado para quem quiser conferir. */
function recolher(card: HTMLElement) {
  card.classList.add('plano');
  const ver = el('details', { className: 'verplano' }, el('summary', {}, 'Ver o gráfico'));
  ver.append(...card.querySelectorAll(':scope > .rate-pick, :scope > .howto, :scope > .box, :scope > .data-alt'));
  card.append(ver);
}

/**
 * Hierarquia do painel: o gráfico principal abre em largura inteira e os que não variam vão para o fim, recolhidos.
 * Se o usuário já arrumou a ordem, ela é respeitada: o primeiro fica grande e os sem variação continuam recolhidos.
 */
export function organizar(cards: HTMLElement[], ordemDoUsuario: boolean): HTMLElement[] {
  const de = cards.map((c) => ({ c, e: textosDe(c) }));
  for (const x of de) if (x.e?.plano) recolher(x.c);
  const vivos = de.filter((x) => !x.e?.plano);
  const melhor = Math.max(...vivos.map((x) => peso(x.e)), 0);
  // com a ordem do usuário, o destaque é o gráfico que ele pôs em primeiro
  const principal = vivos.length < 2 ? undefined : ordemDoUsuario ? de[0] === vivos[0] ? vivos[0] : undefined : melhor > 0 ? vivos.find((x) => peso(x.e) === melhor)! : undefined;
  principal?.c.classList.add('principal');
  if (ordemDoUsuario) return cards;
  return [...(principal ? [principal.c] : []), ...vivos.filter((x) => x !== principal).map((x) => x.c), ...de.filter((x) => x.e?.plano).map((x) => x.c)];
}

/** Uma explicação por tipo de gráfico, abaixo de todos eles. */
export function mostrarGuia(cards: HTMLElement[]) {
  const box = $('guia') as HTMLElement;
  const g = guiaDeLeitura(cards.map(textosDe).filter((e): e is TextosDoCartao => !!e));
  box.hidden = !g.comoLer.length;
  const lista = (itens: [string, string][]) => el('dl', {}, ...itens.flatMap(([k, v]) => [el('dt', {}, k), el('dd', {}, v)]));
  box.replaceChildren(el('h2', {}, 'Como ler os gráficos deste painel'), lista(g.comoLer), el('h3', {}, 'Cuidados na leitura'), lista(g.cuidados));
}
