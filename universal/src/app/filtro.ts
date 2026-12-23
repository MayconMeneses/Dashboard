import { intervalo } from '../analytics/passo.js';
import { clickFilters } from '../analytics/recommend.js';
import type { ChartSpec } from '../types.js';

export interface FiltroCtx {
  /** início do período já filtrado, se houver (clicar de novo no mesmo mês limpa o período) */
  periodoDe: string | undefined;
  aplicarPeriodo(r: { col?: string; from?: string; to?: string }): void;
  alternarFiltro(col: string, valor: string): void;
}

/**
 * Filtro pelo rótulo de um gráfico: o mesmo caminho para o clique na barra/fatia e para o botão da tabela de dados (teclado e leitor de tela).
 * Em gráfico de linha o rótulo (dia, mês ou ano) vira o período correspondente; nos demais, filtro de igualdade na coluna do eixo.
 */
export function filtrarPorRotulo(spec: ChartSpec, rotulo: string, ctx: FiltroCtx): void {
  if (!spec.x || !clickFilters(spec)) return;
  const p = spec.kind === 'line' ? intervalo(rotulo) : null;
  if (p) {
    ctx.aplicarPeriodo(ctx.periodoDe === p.from ? {} : { col: spec.x, ...p });
    return;
  }
  ctx.alternarFiltro(spec.x, rotulo);
}
