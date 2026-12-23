import { fmtNum } from '../analytics/format.js';
import { compileFormula, evalAggregate } from '../formula.js';
import type { Kpi, Table } from '../types.js';

export const fmtMetric = (v: number | null, unit?: string) => (v == null ? 'sem dado' : `${fmtNum(v)}${unit ? ' ' + unit : ''}`);

/** Indicadores criados pelo usuário que valem para a tabela toda (soma, média…); fórmula inválida fica de fora. */
export const indicadoresProprios = (metrics: { name: string; unit?: string; formula: string }[], colunas: string[], t: Table): Kpi[] =>
  metrics.flatMap((mt) => {
    try {
      const c = compileFormula(mt.formula, colunas);
      return c.aggregate ? [{ label: mt.name, value: fmtMetric(evalAggregate(c, t.rows), mt.unit), hint: `Fórmula: ${mt.formula}` }] : [];
    } catch {
      return [];
    }
  });
