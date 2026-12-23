import type { Explicacao } from '../analytics/explicacao.js';
import { maiuscula, nomear } from '../analytics/nomes.js';
import { el } from './dom.js';

/** Textos do cartão que o relatório e o guia de leitura também usam. */
export interface TextosDoCartao extends Explicacao {
  /** título descritivo (“Registros por UF”): identifica o gráfico quando o título mostra a conclusão */
  nome: string;
  porQue: string;
  comoLer: string;
  /** maior relevância escolhe o gráfico principal */
  score: number;
}

export const textosDe = (card: HTMLElement): TextosDoCartao | null => (card.dataset.explica ? (JSON.parse(card.dataset.explica) as TextosDoCartao) : null);

/** Troca nomes de coluna pelos nomes de leitura nos textos já montados do cartão (só dentro das aspas). */
function nomearNos(raiz: Element, colunas: string[]) {
  const w = document.createTreeWalker(raiz, NodeFilter.SHOW_TEXT);
  for (let n = w.nextNode(); n; n = w.nextNode()) {
    const novo = nomear(n.nodeValue ?? '', colunas);
    if (novo !== n.nodeValue) n.nodeValue = novo;
  }
}

/**
 * Monta os textos do cartão: a conclusão vira o título e o nome do gráfico fica logo abaixo; depois a pergunta e o que os números dizem.
 * “Como ler” e “Cuidado” valem para todos os gráficos do mesmo tipo: ficam uma vez só, no guia abaixo dos gráficos.
 */
export function explicarCartao(card: HTMLElement, e0: Explicacao, base: { titulo: string; colunas: string[]; score: number }, leitura: { porQue: string; comoLer: string }): HTMLElement {
  const nm = (s: string) => nomear(s, base.colunas);
  const nome = maiuscula(nomear(base.titulo, base.colunas, true));
  const e: TextosDoCartao = { ...e0, pergunta: nm(e0.pergunta), leitura: e0.leitura.map(nm), nome, porQue: nm(leitura.porQue), comoLer: nm(leitura.comoLer), score: base.score };
  card.dataset.explica = JSON.stringify(e);
  const h3 = card.querySelector('h3');
  if (h3) h3.textContent = e.titulo || nome;
  const desc = card.querySelector('.desc');
  const fim = card.querySelector('.insight') ?? desc;
  if (e.leitura.length) fim?.after(el('ul', { className: 'leitura', ariaLabel: 'O que este gráfico informa' }, ...e.leitura.map((x) => el('li', {}, x))));
  let howto = card.querySelector('.howto');
  if (!howto) {
    // mapa e dispersão montam o próprio cartão, sem esta parte
    howto = el('details', { className: 'howto' }, el('summary', {}, 'Sobre este gráfico'), el('p', {}, el('b', {}, 'Por que: '), leitura.porQue));
    (card.querySelector('.leitura') ?? fim)?.after(howto);
  }
  if (desc) howto.querySelector('summary')?.after(desc);
  howto.append(el('p', {}, el('a', { href: '#guia' }, 'Como ler este tipo de gráfico')));
  card.querySelector('header')?.after(...(e.titulo ? [el('p', { className: 'subtitulo' }, nome)] : []), el('p', { className: 'pergunta' }, e.pergunta));
  nomearNos(card, base.colunas);
  return card;
}
