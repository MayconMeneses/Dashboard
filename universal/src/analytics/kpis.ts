import { toNumber } from '../profile.js';
import type { ColProfile, Kpi, Table } from '../types.js';
import { fmtNum } from './format.js';
import { comUnidade } from './nomes.js';
import { findRelations } from './quality.js';
import { semanticProfile } from './semantic.js';
import { tidyKpis } from './tidy.js';
import { colunasDeTempo, indicadorDeColunasTempo } from './colunasTempo.js';

/** `un`: unidade de cada coluna, quando se sabe (ver `unidades`). */
export function kpis(t: Table, prof: ColProfile[], un: Record<string, string> = {}): Kpi[] {
  const f = (n: number, col: string) => comUnidade(n, un[col], fmtNum);
  if (t.tidy) return tidyKpis(t);
  const per = prof.find((p) => p.period && p.filled === t.rows.length && p.unique === t.rows.length);
  if (per && t.rows.length >= 2 && t.rows.length <= 40) return periodKpis(t, prof, per, un);
  const out: Kpi[] = [{ label: 'Registros', value: fmtNum(t.rows.length) }, { label: 'Colunas', value: String(t.columns.length) }];
  // só medida de verdade: código (CEP, CPF…) não tem total, e percentual/taxa pede média, não soma
  const sem = semanticProfile(t, prof);
  const tempo = colunasDeTempo(prof, sem);
  if (tempo.length && sem.find((s) => s.name === tempo[0])!.additive) {
    out.push(indicadorDeColunasTempo(t, tempo, f));
  }
  const resto = tempo.length ? prof.filter((p) => !tempo.includes(p.name)) : prof;
  const m = resto.find((p) => (p.type === 'number' || p.type === 'integer') && sem.find((s) => s.name === p.name)?.role === 'measure');
  const additive = m ? sem.find((s) => s.name === m.name)!.additive : true;
  if (m?.sum != null && additive) out.push({ label: `Total de ${m.name}`, value: f(m.sum, m.name), hint: `média ${f(m.mean!, m.name)} · mediana ${f(m.median!, m.name)}` });
  else if (m?.mean != null) out.push({ label: `Média de ${m.name}`, value: f(m.mean, m.name), hint: `mediana ${f(m.median!, m.name)} · mínimo ${f(m.min!, m.name)} · máximo ${f(m.max!, m.name)}` });
  // dinheiro é o que mais se procura num resumo: entra mesmo quando não é a primeira medida do arquivo
  const din = resto.find((p) => p.name !== m?.name && p.sum != null && sem.find((s) => s.name === p.name)?.unit === 'currency' && sem.find((s) => s.name === p.name)?.additive);
  if (din && !(additive && sem.find((s) => s.name === m?.name)?.unit === 'currency')) out.push({ label: `Total de ${din.name}`, value: f(din.sum!, din.name), hint: `média ${f(din.mean!, din.name)} · mediana ${f(din.median!, din.name)}` });
  // outras contagens e quantidades do arquivo também têm total: até três, para a faixa de indicadores continuar legível
  const outras = resto.filter((p) => p.name !== m?.name && p.name !== din?.name && p.sum != null && p.unique > 1 && sem.find((s) => s.name === p.name)?.role === 'measure' && sem.find((s) => s.name === p.name)?.additive);
  for (const p of outras.slice(0, 3)) out.push({ label: `Total de ${p.name}`, value: f(p.sum!, p.name), hint: `média ${f(p.mean!, p.name)} · mediana ${f(p.median!, p.name)}` });
  // taxa (%) que sai de duas colunas: o indicador geral é soma ÷ soma, ao lado da média simples das linhas
  for (const r of findRelations(t, prof).filter((x) => x.bad.length === 0).slice(0, 2)) {
    let n = 0;
    let dd = 0;
    for (const row of t.rows) {
      const a = toNumber(row[r.a] ?? null);
      const b = toNumber(row[r.b] ?? null);
      if (a != null && b != null) {
        n += a;
        dd += b;
      }
    }
    const media = prof.find((p) => p.name === r.p)?.mean;
    if (dd > 0) out.push({ label: `Taxa geral: ${r.p}`, value: `${fmtNum((n / dd) * 100)}%`, hint: `soma de ${r.a} ÷ soma de ${r.b} × 100${media != null ? `; a média simples das linhas é ${fmtNum(media)}%` : ''}` });
  }
  const d = prof.find((p) => p.type === 'date');
  if (d?.minDate != null) out.push({ label: `Período (${d.name})`, value: `${new Date(d.minDate).toLocaleDateString('pt-BR', { timeZone: 'UTC' })} a ${new Date(d.maxDate!).toLocaleDateString('pt-BR', { timeZone: 'UTC' })}` });
  const filled = prof.reduce((a, p) => a + p.filled, 0) / Math.max(1, t.rows.length * t.columns.length);
  out.push({ label: 'Preenchimento', value: `${(filled * 100).toFixed(0)}%`, hint: 'células com valor; vazio nunca é tratado como zero' });
  return out;
}

/** Indicadores de um quadro por período: primeiro e último período dos indicadores que mais mudaram. */
export function periodKpis(t: Table, prof: ColProfile[], per: ColProfile, un: Record<string, string> = {}): Kpi[] {
  const f = (n: number, c: ColProfile) => comUnidade(n, un[c.name] ?? (c.percent ? '%' : undefined), fmtNum);
  const first = t.rows[0]!;
  const last = t.rows[t.rows.length - 1]!;
  const a = String(first[per.name]);
  const z = String(last[per.name]);
  const out: Kpi[] = [{ label: 'Períodos', value: fmtNum(t.rows.length), hint: `${a} a ${z}` }];
  const cand = prof
    .filter((c) => (c.type === 'number' || c.type === 'integer') && c.unique > 1)
    .map((c) => ({ c, f: toNumber(first[c.name] ?? null), l: toNumber(last[c.name] ?? null) }))
    .filter((x): x is { c: ColProfile; f: number; l: number } => x.f != null && x.l != null && x.f !== 0)
    .map((x) => ({ ...x, pct: ((x.l - x.f) / Math.abs(x.f)) * 100 }))
    .sort((p, q) => Math.abs(q.pct) - Math.abs(p.pct))
    .slice(0, 4);
  for (const x of cand) out.push({ label: `${x.c.name} (${z})`, value: f(x.l, x.c), hint: `${f(x.f, x.c)} em ${a} → ${f(x.l, x.c)} em ${z}: ${x.pct >= 0 ? '+' : ''}${fmtNum(x.pct)}%` });
  return out;
}
