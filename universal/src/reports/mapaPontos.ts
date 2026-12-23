import { toNumber } from '../profile.js';
import type { ReportChart } from '../report.js';
import type { ColProfile, Table } from '../types.js';
import { fmtNum } from '../analytics/format.js';

export interface Pontos {
  /** posição de 0 a 1, com o norte para cima */
  xy: [number, number][];
  /** largura ÷ altura do território, já corrigida pela latitude */
  proporcao: number;
  lat: [number, number];
  lon: [number, number];
}

/** Posição relativa dos registros com coordenada válida (0,0 e valores fora do globo ficam de fora). */
export function posicoes(t: Table, prof: ColProfile[]): Pontos | null {
  const lat = prof.find((p) => p.type === 'lat')?.name;
  const lon = prof.find((p) => p.type === 'lon')?.name;
  if (!lat || !lon) return null;
  const pts = t.rows.flatMap((r): [number, number][] => {
    const a = toNumber(r[lat] ?? null);
    const o = toNumber(r[lon] ?? null);
    return a == null || o == null || Math.abs(a) > 90 || Math.abs(o) > 180 || (a === 0 && o === 0) ? [] : [[a, o]];
  });
  if (!pts.length) return null;
  const lim = (i: 0 | 1): [number, number] => pts.reduce((m, p) => [Math.min(m[0], p[i]), Math.max(m[1], p[i])], [Infinity, -Infinity] as [number, number]);
  const la = lim(0);
  const lo = lim(1);
  const dy = la[1] - la[0] || 0.01;
  const dx = lo[1] - lo[0] || 0.01;
  return { xy: pts.map(([a, o]) => [(o - lo[0]) / dx, 1 - (a - la[0]) / dy]), proporcao: (dx * Math.cos((((la[0] + la[1]) / 2) * Math.PI) / 180)) / dy, lat: la, lon: lo };
}

/** No relatório o mapa vai como desenho dos pontos, sem o fundo (que depende de imagens externas). */
export function comPontos(c: ReportChart, card: HTMLElement, t: Table, prof: ColProfile[]): ReportChart {
  const p = card.querySelector('.map') ? posicoes(t, prof) : null;
  if (!p) return c;
  const W = 1200;
  const H = 560;
  const M = 40;
  const cv = document.createElement('canvas');
  cv.width = W;
  cv.height = H;
  const g = cv.getContext('2d');
  if (!g) return c;
  g.fillStyle = '#ffffff';
  g.fillRect(0, 0, W, H);
  const h = Math.min(H - 2 * M, (W - 2 * M) / p.proporcao);
  const w = h * p.proporcao;
  const x0 = (W - w) / 2;
  const y0 = (H - h) / 2;
  g.strokeStyle = '#c9d3e0';
  g.lineWidth = 2;
  g.strokeRect(M / 2, M / 2, W - M, H - M);
  g.fillStyle = 'rgba(43,134,217,.55)';
  for (const [x, y] of p.xy) {
    g.beginPath();
    g.arc(x0 + x * w, y0 + y * h, 6, 0, Math.PI * 2);
    g.fill();
  }
  const f = (n: number) => fmtNum(Math.round(n * 10000) / 10000);
  return { ...c, images: [{ dataUrl: cv.toDataURL('image/png') }], note: `${fmtNum(p.xy.length)} pontos, com o norte para cima, sem o mapa de fundo. Latitude de ${f(p.lat[0])} a ${f(p.lat[1])}; longitude de ${f(p.lon[0])} a ${f(p.lon[1])}. O mapa completo está no painel.` };
}
