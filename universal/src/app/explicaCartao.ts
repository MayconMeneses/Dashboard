import type { Explicacao } from '../analytics/explicacao.js';
import { el } from './dom.js';

/** Põe no cartão a pergunta, o que os números dizem e o cuidado na leitura; guarda os mesmos textos para o relatório. */
export function explicarCartao(card: HTMLElement, e: Explicacao, leitura?: { porQue: string; comoLer: string }): HTMLElement {
  card.dataset.explica = JSON.stringify(e);
  card.querySelector('header')?.after(el('p', { className: 'pergunta' }, e.pergunta));
  let howto = card.querySelector('.howto');
  if (!howto && leitura) {
    // mapa e dispersão montam o próprio cartão, sem esta parte
    howto = el('details', { className: 'howto' }, el('summary', {}, 'Por que este gráfico e como ler'), el('p', {}, el('b', {}, 'Por que: '), leitura.porQue), el('p', {}, el('b', {}, 'Como ler: '), leitura.comoLer));
    card.querySelector('.desc')?.after(howto);
  }
  howto?.append(el('p', { className: 'cuidado' }, el('b', {}, 'Cuidado: '), e.cuidado));
  if (e.leitura.length) (card.querySelector('.insight') ?? card.querySelector('.desc'))?.after(el('ul', { className: 'leitura', ariaLabel: 'O que este gráfico informa' }, ...e.leitura.map((x) => el('li', {}, x))));
  return card;
}
