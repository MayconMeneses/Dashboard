import type { Cell, ColProfile, ColType, Row, Table } from './types.js';
import { maxOf, minOf } from './util.js';

const DATE_RES = [/^\d{4}-\d{2}-\d{2}([T ]\d{2}:\d{2}(:\d{2})?)?/, /^\d{1,2}\/\d{1,2}\/\d{2,4}$/];
/** dd/mm/aaaa, com ou sem hora */
const DATA_BARRA = /^(\d{1,2})\/(\d{1,2})\/(\d{2,4})(?:[ T,]+(\d{1,2}):(\d{2})(?::(\d{2}))?)?$/;
/** dd.mm.aaaa e dd-mm-aaaa: só com ano de 4 dígitos, para não confundir com número nem versão */
const DATA_PONTO = /^(\d{1,2})[.-](\d{1,2})[.-](\d{4})(?:[ T,]+(\d{1,2}):(\d{2})(?::(\d{2}))?)?$/;
const MES3 = ['jan', 'fev', 'mar', 'abr', 'mai', 'jun', 'jul', 'ago', 'set', 'out', 'nov', 'dez'];

/** “03/2025”, “mar/25” e “março de 2025” são o mês inteiro: contam como o dia 1º. */
function mesEAno(s: string): number | null {
  const n = /^(\d{1,2})\/(\d{4})$/.exec(s);
  if (n) return Number(n[1]) >= 1 && Number(n[1]) <= 12 && Number(n[2]) >= 1900 && Number(n[2]) <= 2100 ? Date.UTC(Number(n[2]), Number(n[1]) - 1, 1) : null;
  const p = /^(\p{L}{3,9})\.?(?:\s*[/\-.]\s*|\s+de\s+|\s+)(\d{4}|\d{2})$/u.exec(s);
  if (!p || !MONTH_NAMES.has(p[1]!.toLowerCase())) return null;
  return Date.UTC(p[2]!.length === 2 ? 2000 + Number(p[2]) : Number(p[2]), MES3.indexOf(p[1]!.toLowerCase().slice(0, 3)), 1);
}

/** Posição no tempo de um nome de coluna (“Jan”, “mar/25”, “2023”); null quando não é período. */
export function ordemNoTempo(nome: string): number | null {
  const s = nome.trim().toLowerCase();
  if (/^(19|20)\d{2}$/.test(s)) return Date.UTC(Number(s), 0, 1);
  if (MONTH_NAMES.has(s.replace(/\.$/, ''))) return MES3.indexOf(s.slice(0, 3));
  return mesEAno(s);
}

const BOOL = new Set(['sim', 'não', 'nao', 'true', 'false', 'yes', 'no', 's', 'n']);
const MONTH_NAMES = new Set(['janeiro', 'fevereiro', 'março', 'marco', 'abril', 'maio', 'junho', 'julho', 'agosto', 'setembro', 'outubro', 'novembro', 'dezembro', 'jan', 'fev', 'mar', 'abr', 'mai', 'jun', 'jul', 'ago', 'set', 'out', 'nov', 'dez']);
/** marcadores comuns de "sem informação": contam como vazio, não como valor inválido */
export const MISSING_TOKENS = new Set(['n/d', 'nd', 'n/a', 'na', 's/i', 'si', '-', '--', '—', 'sem dado', 'sem dados', 'não informado', 'nao informado', 'null', 'nan']);
export const isMissingToken = (v: unknown) => typeof v === 'string' && MISSING_TOKENS.has(v.trim().toLowerCase());

/** Interpretação regional usada em toda a leitura de datas e números. */
export const locale = { dateOrder: 'dmy' as 'dmy' | 'mdy', numbers: 'br' as 'br' | 'us' };

export interface LocaleInfo {
  dateOrder: 'dmy' | 'mdy';
  numbers: 'br' | 'us';
  /** todas as datas com barra têm dia e mês ≤ 12: não dá para saber a ordem */
  dateAmbiguous: boolean;
  dateAmbiguousCount: number;
  /** há números como "1.234" que podem ser milhar ou decimal */
  numberAmbiguous: boolean;
  numberAmbiguousCount: number;
}

/** Converte célula em timestamp (ms) ou null. Aceita ISO e dd/mm/aaaa (ou mm/dd/aaaa conforme `locale`). */
export function toDate(v: Cell): number | null {
  if (v instanceof Date) return v.getTime();
  if (typeof v !== 'string') return null;
  const s = v.trim();
  const sl = s.match(DATA_BARRA) ?? s.match(DATA_PONTO);
  if (sl) {
    const [a, b] = [Number(sl[1]), Number(sl[2])];
    const [day, month] = locale.dateOrder === 'dmy' ? [a, b] : [b, a];
    const y = Number(sl[3]!.length === 2 ? '20' + sl[3] : sl[3]);
    const d = new Date(Date.UTC(y, month - 1, day));
    const hora = (Number(sl[4] ?? 0) * 60 + Number(sl[5] ?? 0)) * 60000 + Number(sl[6] ?? 0) * 1000;
    return d.getUTCMonth() === month - 1 && d.getUTCDate() === day ? d.getTime() + hora : null;
  }
  const ma = mesEAno(s);
  if (ma != null) return ma;
  if (DATE_RES[0]!.test(s)) {
    // sem fuso escrito, vale a hora do arquivo: ler no fuso do computador jogaria a noite do último dia para o mês seguinte
    const t = Date.parse(/^\d{4}-\d{2}-\d{2}[T ]\d{2}:\d{2}(:\d{2}(\.\d+)?)?$/.test(s) ? `${s.replace(' ', 'T')}Z` : s);
    return Number.isNaN(t) ? null : t;
  }
  return null;
}

/** símbolo de moeda no começo ou no fim do valor */
export const MOEDA = /^[\s(+-]*(R\$|US\$|\$|€|£)|\d\s*(€|£)\)?\s*$/;

/** Tira moeda, % e sinais de escrita: “-R$ 10,00”, “R$ -10,00”, “1.234,50 €” e o negativo contábil “(1.000,00)”. */
function numeroLimpo(v: string): string {
  let s = v.trim();
  if (/^-?\d+$/.test(s)) return s;
  const contabil = /^\((.*\d[.,]\d.*|.*[$€£].*)\)$/.exec(s);
  if (contabil) s = contabil[1]!;
  const m = /^([+-]?)\s*(?:R\$|US\$|\$|€|£)?\s*([+-]?)\s*(\d[\d.,]*)\s*(?:%|€|£)?$/.exec(s.trim());
  if (!m || (m[1] && m[2])) return s;
  return ((m[1] === '-' || m[2] === '-') !== !!contabil ? '-' : '') + m[3]!;
}

/** Converte célula em número. Formatos inequívocos (1.234,56 e 1,234.56) são sempre aceitos; os ambíguos seguem `locale.numbers`. */
export function toNumber(v: Cell): number | null {
  if (typeof v === 'number') return Number.isFinite(v) ? v : null;
  if (typeof v !== 'string') return null;
  const s = numeroLimpo(v);
  if (/^-?\d{1,3}(\.\d{3})+,\d+$/.test(s)) return Number(s.replace(/\./g, '').replace(',', '.')); // 1.234,56
  if (/^-?\d{1,3}(,\d{3})+\.\d+$/.test(s)) return Number(s.replace(/,/g, '')); // 1,234.56
  if (locale.numbers === 'br') {
    if (/^-?\d{1,3}(\.\d{3})+$/.test(s)) return Number(s.replace(/\./g, '')); // 1.234 = mil duzentos e trinta e quatro
    if (/^-?\d+,\d+$/.test(s)) return Number(s.replace(',', '.'));
  } else {
    if (/^-?\d{1,3}(,\d{3})+$/.test(s)) return Number(s.replace(/,/g, '')); // 1,234 = mil duzentos e trinta e quatro
  }
  if (/^-?\d+(\.\d+)?$/.test(s)) return Number(s);
  return null;
}

/** Examina as células de texto e sugere a interpretação regional; indica o que continua ambíguo. */
export function inferLocale(tables: Table[]): LocaleInfo {
  let dmyOnly = 0;
  let mdyOnly = 0;
  let both = 0;
  let usEvidence = 0;
  let brEvidence = 0;
  let dotThousands = 0;
  for (const t of tables) {
    let seen = 0;
    for (const r of t.rows) {
      for (const c of t.columns) {
        const v = r[c];
        if (typeof v !== 'string') continue;
        if (++seen > 30000) break;
        const sl = v.trim().match(DATA_BARRA);
        if (sl) {
          const [a, b] = [Number(sl[1]), Number(sl[2])];
          if (a > 12 && b <= 12) dmyOnly++;
          else if (b > 12 && a <= 12) mdyOnly++;
          else if (a <= 12 && b <= 12) both++;
          continue;
        }
        const s = numeroLimpo(v);
        if (/^-?\d{1,3}(,\d{3})+\.\d+$/.test(s)) usEvidence++;
        else if (/^-?\d{1,3}(\.\d{3})+,\d+$/.test(s) || /^-?\d+,\d{1,2}$/.test(s)) brEvidence++;
        else if (/^-?\d{1,3}\.\d{3}$/.test(s)) dotThousands++;
      }
    }
  }
  const dateOrder = mdyOnly > dmyOnly ? 'mdy' : 'dmy';
  const numbers = usEvidence > brEvidence ? 'us' : 'br';
  return {
    dateOrder,
    numbers,
    dateAmbiguous: dmyOnly === 0 && mdyOnly === 0 && both > 0,
    dateAmbiguousCount: both,
    numberAmbiguous: dotThousands > 0 && usEvidence === 0 && brEvidence === 0,
    numberAmbiguousCount: dotThousands,
  };
}


function median(sorted: number[]): number {
  const m = Math.floor(sorted.length / 2);
  return sorted.length % 2 ? sorted[m]! : (sorted[m - 1]! + sorted[m]!) / 2;
}

export function profileColumn(name: string, rows: Row[], geo?: Table['geo'], forced?: ColType): ColProfile {
  const rawVals = rows.map((r) => r[name]);
  const missingTokens = rawVals.filter(isMissingToken).length;
  const vals = rawVals.filter((v): v is Exclude<Cell, null> => v != null && !isMissingToken(v));
  const filled = vals.length;
  const missing = rows.length - filled;
  const base: ColProfile = { name, type: 'text', filled, missing, unique: new Set(vals.map((v) => String(v))).size };
  if (!filled) return base;

  const nums = vals.map(toNumber);
  const dates = vals.map(toDate);
  const frac = (a: unknown[]) => a.filter((x) => x != null).length / filled;
  const lname = name.toLowerCase();

  let type: ColType;
  if (vals.every((v) => typeof v === 'boolean') || (base.unique <= 2 && vals.every((v) => BOOL.has(String(v).toLowerCase())))) type = 'boolean';
  else if (frac(nums) >= 0.8 && vals.some((v) => typeof v === 'number' || /^[\s(+-]*(R\$|US\$|\$|€|£)?\s*-?[\d.,]+\s*[%€£]?\)?$/.test(String(v)))) {
    type = nums.every((n) => n == null || Number.isInteger(n)) ? 'integer' : 'number';
  } else if (frac(dates) >= 0.9) type = 'date';
  else if (base.unique <= Math.max(20, filled * 0.05) && base.unique < filled) type = 'category';
  else if (base.unique >= filled * 0.95 && filled > 5) type = 'id';
  else type = base.unique <= 60 ? 'category' : 'text';

  if ((type === 'number' || type === 'integer') && geo) {
    if (name === geo.lat) type = 'lat';
    if (name === geo.lon) type = 'lon';
  } else if ((type === 'number' || type === 'integer') && /^(lat|latitude)$/.test(lname)) type = 'lat';
  else if ((type === 'number' || type === 'integer') && /^(lon|lng|long|longitude)$/.test(lname)) type = 'lon';
  // código/identificador numérico: inteiros quase todos distintos
  if (type === 'integer' && base.unique >= filled * 0.95 && filled > 5 && /(^id$|^id[_ ]|código|codigo|cod\b|\bid$)/.test(lname)) type = 'id';
  // ano (2024) ou mês por extenso, todos distintos: é eixo de período, não medida
  const isYear = (type === 'integer' || type === 'category' || type === 'text') && /(^|[\s_.-])(anos?|year|exerc[ií]cio|safra|biênio|bienio|temporada)($|[\s_.-])/i.test(lname) && vals.every((v) => /^(1[5-9]|20)\d{2}(\s?[/-]\s?((1[5-9]|20)\d{2}|\d{2}))?$/.test(String(v).trim()));
  const isMonth = (type === 'category' || type === 'text' || type === 'id') && base.unique >= 3 && vals.every((v) => MONTH_NAMES.has(String(v).trim().toLowerCase().replace(/\.$/, '')));
  // mês, semana, trimestre… em número: é posição no calendário, não quantidade para somar
  const LIMITE: [RegExp, number][] = [[/^(n[ºo°]?\.? ?(do )?)?(m[eê]s|month)$/i, 12], [/^(semana|sem\.?|se)( epidemiol[oó]gica| epid\.?)?$/i, 53], [/^trimestre$/i, 4], [/^bimestre$/i, 6], [/^semestre$/i, 2]];
  const teto = LIMITE.find(([re]) => re.test(lname.trim()))?.[1];
  const isCal = type === 'integer' && teto != null && nums.every((n) => n == null || (n >= 1 && n <= teto));
  if (isYear || isMonth || isCal) {
    type = 'category';
    base.period = true;
  }
  if (forced) type = forced;
  base.type = type;
  if (vals.filter((v) => typeof v === 'string' && v.trim().endsWith('%')).length >= filled * 0.8 && (type === 'number' || type === 'integer')) base.percent = true;
  if (missingTokens) base.missingMarkers = missingTokens;
  if (type === 'number' || type === 'integer' || type === 'lat' || type === 'lon') {
    const bad: { row: number; value: string }[] = [];
    let n = 0;
    rawVals.forEach((v, i) => {
      if (v == null || isMissingToken(v) || toNumber(v as Cell) != null) return;
      n++;
      if (bad.length < 25) bad.push({ row: i + 1, value: String(v) });
    });
    if (n) {
      base.invalidCount = n;
      base.invalid = bad;
    }
  }

  if (type === 'number' || type === 'integer') {
    const n = nums.filter((x): x is number => x != null).sort((a, b) => a - b);
    base.min = n[0];
    base.max = n[n.length - 1];
    base.sum = n.reduce((a, b) => a + b, 0);
    base.mean = base.sum / n.length;
    base.median = median(n);
  }
  if (type === 'date') {
    const d = dates.filter((x): x is number => x != null);
    base.minDate = minOf(d);
    base.maxDate = maxOf(d);
  }
  if (type === 'category' || type === 'boolean') {
    const c = new Map<string, number>();
    for (const v of vals) c.set(String(v), (c.get(String(v)) ?? 0) + 1);
    base.top = [...c.entries()].sort((a, b) => b[1] - a[1]).map(([value, count]) => ({ value, count }));
  }
  return base;
}

export const profileTable = (t: Table, forced: Record<string, ColType> = {}): ColProfile[] => t.columns.map((c) => profileColumn(c, t.rows, t.geo, forced[c]));
