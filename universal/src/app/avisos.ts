import type { Alert } from '../types.js';
import { el } from './dom.js';

type Grafias = Record<string, Record<string, string>>;

/** Grafias que o usuário já juntou, com o botão de desfazer. */
export const notasDeGrafia = (merges: Grafias, mudar: (m: Grafias) => void): HTMLElement[] =>
  Object.entries(merges).map(([col, map]) => {
    const undo = el('button', { type: 'button', className: 'mini' }, 'Desfazer');
    undo.onclick = () => {
      const { [col]: _fora, ...resto } = merges;
      void _fora;
      mudar(resto);
    };
    return el('li', { className: 'info' }, `Em “${col}”, grafias unificadas por você: ${Object.entries(map).map(([a, b]) => `“${a}” → “${b}”`).join(', ')}. `, undo);
  });

/** Um aviso de qualidade, com o botão de juntar grafias quando for o caso. */
export function itemDeAviso(a: Alert, merges: Grafias, mudar: (m: Grafias) => void): HTMLElement {
  const li = el('li', { className: a.level }, a.text);
  if (a.merge) {
    const mg = a.merge;
    const b = el('button', { type: 'button', className: 'mini' }, `Juntar como “${mg.to}”`);
    b.onclick = () => mudar({ ...merges, [mg.col]: { ...(merges[mg.col] ?? {}), ...Object.fromEntries(mg.values.filter((v) => v !== mg.to).map((v) => [v, mg.to])) } });
    li.append(' ', b);
  }
  return li;
}
