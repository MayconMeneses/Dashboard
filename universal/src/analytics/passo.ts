import { toDate } from '../profile.js';
import type { ChartSpec, Table } from '../types.js';

/** Tamanho de cada ponto da linha do tempo; sem indicação, é o mês. */
export type Passo = NonNullable<ChartSpec['passo']> | 'mes';

const DIA = 86400000;
const TEXTO: Record<Passo, { por: string; cada: string; vazios: string }> = {
  dia: { por: 'por dia', cada: 'em cada dia', vazios: 'dias sem registro aparecem como zero' },
  mes: { por: 'por mês', cada: 'em cada mês', vazios: 'meses sem registro aparecem como zero' },
  ano: { por: 'por ano', cada: 'em cada ano', vazios: 'anos sem registro aparecem como zero' },
};
export const textoDoPasso = (p?: Passo) => TEXTO[p ?? 'mes'];

/** data de nascimento localiza a pessoa, não um acontecimento: somar valores por ela não conta história nenhuma */
export const nascimento = (coluna: string) => /(^|[\s_.-])(nasc\w*|anivers[aá]rio)($|[\s_.-])/i.test(coluna);

/**
 * Arquivo que só toca um ou dois meses vira um ou dois pontos se agrupado por mês: aí o dia mostra o que aconteceu.
 * Com dez anos ou mais, o mês vira ruído: agrupa por ano.
 */
export function passoDoTempo(t: Table, col: string): ChartSpec['passo'] {
  const dias = new Set<number>();
  let min = Infinity;
  let max = -Infinity;
  for (const r of t.rows) {
    const d = toDate(r[col] ?? null);
    if (d == null) continue;
    const dia = Math.floor(d / DIA);
    dias.add(dia);
    if (dia < min) min = dia;
    if (dia > max) max = dia;
  }
  if (!dias.size) return undefined;
  const [a, z] = [new Date(min * DIA), new Date(max * DIA)];
  const anos = z.getUTCFullYear() - a.getUTCFullYear();
  if (anos >= 10) return 'ano';
  return anos * 12 + z.getUTCMonth() - a.getUTCMonth() <= 1 && dias.size >= 5 ? 'dia' : undefined;
}

/** Chave que ordena e serve de rótulo: “2025”, “2025-03” ou “2025-03-14”. */
export const chaveDoPasso = (ts: number, p?: Passo) => new Date(ts).toISOString().slice(0, p === 'ano' ? 4 : p === 'dia' ? 10 : 7);

/** Todos os pontos entre a primeira e a última chave, inclusive os que não têm registro. */
export function sequencia(de: string, ate: string, p?: Passo): string[] {
  const out: string[] = [];
  const data = (k: string) => new Date(Date.parse(`${k}${'-01-01'.slice(k.length - 4)}T00:00:00Z`));
  const d = data(de);
  for (const fim = data(ate); d <= fim; ) {
    out.push(chaveDoPasso(Number(d), p));
    if (p === 'dia') d.setUTCDate(d.getUTCDate() + 1);
    else if (p === 'ano') d.setUTCFullYear(d.getUTCFullYear() + 1);
    else d.setUTCMonth(d.getUTCMonth() + 1);
  }
  return out;
}

/** Primeiro e último dia do ponto clicado, para virar filtro de período. */
export function intervalo(chave: string): { from: string; to: string } | null {
  const m = /^(\d{4})(?:-(\d{2}))?(?:-(\d{2}))?$/.exec(chave);
  if (!m) return null;
  if (m[3]) return { from: chave, to: chave };
  if (!m[2]) return { from: `${chave}-01-01`, to: `${chave}-12-31` };
  return { from: `${chave}-01`, to: `${chave}-${String(new Date(Date.UTC(Number(m[1]), Number(m[2]), 0)).getUTCDate()).padStart(2, '0')}` };
}
