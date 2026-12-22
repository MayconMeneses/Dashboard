import { $ } from './dom.js';

/** Menu “Exportar”: fecha com Esc, ao clicar fora e depois de escolher uma ação. */
export function ligarMenuExportar() {
  const menu = $<HTMLDetailsElement>('menuExportar');
  const fechar = () => (menu.open = false);
  document.addEventListener('click', (e) => {
    if (menu.open && !menu.contains(e.target as Node)) fechar();
  });
  menu.addEventListener('keydown', (e) => {
    if (e.key !== 'Escape' || !menu.open) return;
    fechar();
    menu.querySelector('summary')?.focus();
  });
  for (const b of menu.querySelectorAll('button')) b.addEventListener('click', fechar);
}
