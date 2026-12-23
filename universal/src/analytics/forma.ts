import { compatibleStyles, type StyleOption } from '../shapes.js';
import type { ChartSpec } from '../types.js';
import type { SeriesData } from './chartData.js';

export interface FormaEscolhida {
  shape: string;
  why: string;
  /** alternativas compatíveis, só quando o usuário pode trocar */
  opcoes: StyleOption[];
}

/** Soma e contagem formam um total; média, mediana, taxa, mínimo e máximo, não. */
export const somavel = (spec: ChartSpec) => !['mean', 'median', 'min', 'max', 'ratio'].includes(spec.agg ?? '');

/** Decide o desenho final de um gráfico: o recomendado pelas regras, a escolha do usuário ou o fixo da especificação. */
export function escolherForma(spec: ChartSpec, d: SeriesData, preferida?: string): FormaEscolhida {
  const shape: string = spec.kind === 'pivot' ? (spec.style ?? 'bar') : spec.kind === 'part' && !spec.part?.all ? 'donut' : spec.kind === 'profile' ? 'radar' : spec.kind === 'change' ? 'hbar' : spec.kind;
  if ((spec.kind !== 'pivot' && !spec.period) || spec.rate) return { shape, why: spec.why ?? '', opcoes: [] };
  const opcoes = compatibleStyles({ ordered: !!spec.keepOrder || !!spec.period, preferBars: !!spec.period, somavel: somavel(spec), series: d.datasets?.length ?? 0, labels: d.labels.length, positive: [...d.values, ...(d.datasets ?? []).flatMap((s) => s.values)].every((v) => Number.isNaN(v) || v >= 0) });
  const rec = opcoes.find((o) => o.recommended) ?? opcoes[0]!;
  const chosen = opcoes.find((o) => o.style === preferida) ?? (spec.style && spec.style !== rec.style && spec.lockStyle ? opcoes.find((o) => o.style === spec.style) : undefined) ?? rec;
  return { shape: chosen.style, why: `${chosen.recommended ? 'Recomendado pelo sistema: ' : ''}${chosen.why}`, opcoes };
}
