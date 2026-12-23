import { toDate, toNumber } from '../profile.js';
import type { ChartSpec, Table } from '../types.js';
import type { SeriesData } from './chartData.js';
import type { Pergunta } from './curadoria.js';
import { somavel } from './forma.js';
import { br } from './format.js';
import { mesBr, quem, rotulo } from './insights.js';
import { comUnidade, exibir, valorDe } from './nomes.js';

const ok = (v: number | undefined): v is number => v != null && !Number.isNaN(v);
const pct = (v: number) => `${br(Math.round(v * 10) / 10)}%`;
const soma = (a: number[]) => a.reduce((x, y) => x + y, 0);

/** Todos os itens têm o mesmo valor: o desenho não acrescenta nada à frase. */
export function semVariacao(s: ChartSpec, d?: SeriesData): boolean {
  if (!d || d.datasets || d.fora || ['part', 'profile', 'change', 'hist', 'map', 'funnel', 'bubble', 'scatter'].includes(s.kind)) return false;
  const v = d.values.filter(ok);
  return v.length >= 2 && v.length === d.values.length && v.every((x) => Math.abs(x - v[0]!) <= Math.abs(v[0]!) * 1e-9);
}

/** Primeiro e último mês só entram na comparação se o arquivo cobre o mês quase todo (até 7 dias de falta em cada ponta). */
export function mesesParciais(s: ChartSpec, t: Table): { inicio: boolean; fim: boolean } {
  if (s.kind !== 'line' || s.passo || !s.x || !somavel(s)) return { inicio: false, fim: false };
  let min = Infinity;
  let max = -Infinity;
  const dias0 = new Set<number>();
  for (const r of t.rows) {
    const x = toDate(r[s.x!] ?? null);
    const n = x == null ? Number.NaN : Number(x);
    if (Number.isNaN(n)) continue;
    dias0.add(new Date(n).getUTCDate());
    if (n < min) min = n;
    if (n > max) max = n;
  }
  // dado mensal (sempre o mesmo dia): cada linha já é o mês inteiro
  if (!Number.isFinite(min) || dias0.size === 1) return { inicio: false, fim: false };
  const a = new Date(min);
  const z = new Date(max);
  const dias = new Date(Date.UTC(z.getUTCFullYear(), z.getUTCMonth() + 1, 0)).getUTCDate();
  return { inicio: a.getUTCDate() > 8, fim: z.getUTCDate() < dias - 7 };
}

function evolucao(s: ChartSpec, t: Table, d: SeriesData): string {
  let pts = d.values.map((v, i) => ({ v, l: rotulo(s, d.labels[i]!) })).filter((p) => ok(p.v));
  const { inicio, fim } = mesesParciais(s, t);
  if (inicio || fim) {
    const inteiros = pts.slice(inicio ? 1 : 0, fim ? -1 : undefined);
    if (inteiros.length < 2) return '';
    pts = inteiros;
  }
  if (pts.length < 2) return '';
  const val = valorDe(s);
  const nome = s.agg === 'count' || !s.y ? 'Registros' : exibir(s.y, t.columns);
  const a = pts[0]!;
  const z = pts[pts.length - 1]!;
  const top = pts.reduce((x, y) => (y.v > x.v ? y : x));
  const low = pts.reduce((x, y) => (y.v < x.v ? y : x));
  if (top.v === low.v) return `${nome}: sem mudança entre ${a.l} e ${z.l}`;
  const tops = pts.filter((x) => x.v === top.v).length;
  const pico = tops > 1 ? `${nome}: pico de ${val(top.v)}, repetido em ${tops} períodos` : `${nome}: pico em ${top.l} (${val(top.v)})`;
  // um dia isolado não mostra tendência: comparar só o primeiro com o último enganaria
  if (s.passo === 'dia') return low.v > 0 && (top.v - low.v) / top.v <= 0.1 ? `${nome}: estável entre ${a.l} e ${z.l}` : pico;
  if (low.v < 0 || a.v <= 0) return pico;
  // o meio foge das pontas: dizer só “alta” ou “queda” entre elas esconderia o que aconteceu
  const subiu = top.v >= Math.max(a.v, z.v) * 1.25;
  const caiu = low.v <= Math.min(a.v, z.v) * 0.8;
  if (subiu && caiu) return `${nome}: sobe e desce, de ${val(low.v)} (${low.l}) a ${val(top.v)} (${top.l})`;
  if (subiu) return pico;
  if (caiu) return `${nome}: menor valor em ${low.l} (${val(low.v)})`;
  const dif = z.v - a.v;
  const rumo = dif > 0 ? 'alta' : 'queda';
  if (Math.abs(dif / a.v) >= 0.05) {
    if (s.unit === '%') return `${nome}: ${rumo} de ${br(Math.abs(dif))} ${Math.round(Math.abs(dif) * 10) / 10 === 1 ? 'ponto percentual' : 'pontos percentuais'} entre ${a.l} e ${z.l}`;
    // base pequena: 2 para 3 é “alta de 50%”, mas é só um registro
    if (s.agg === 'count' && Math.max(a.v, z.v) < 20) return `${nome}: de ${val(a.v)} em ${a.l} para ${val(z.v)} em ${z.l}`;
    return `${nome}: ${rumo} de ${pct(Math.abs((dif / a.v) * 100))} entre ${a.l} e ${z.l}`;
  }
  return (top.v - low.v) / (soma(pts.map((x) => x.v)) / pts.length) <= 0.15 ? `${nome}: estável entre ${a.l} e ${z.l}` : `${nome}: sobe e desce, com pico em ${top.l} (${val(top.v)})`;
}

function itens(s: ChartSpec, t: Table, d: SeriesData): string {
  const v = d.values.map((x, i) => [x, i] as const).filter(([x]) => ok(x));
  if (v.length < 2) return '';
  const val = valorDe(s);
  const x = exibir(s.x ?? '', t.columns);
  const conta = s.agg === 'count' || !s.y;
  const tema = conta ? x : `${exibir(s.y!, t.columns)} por ${x}`;
  const maior = Math.max(...v.map(([n]) => n));
  const menor = Math.min(...v.map(([n]) => n));
  const [quais, empate] = quem(d.labels.map((l) => rotulo(s, l)), v, maior);
  if (!somavel(s)) {
    // uma linha por item: não houve média, o número é o do próprio arquivo
    const qual = s.agg === 'mean' && t.rows.length === d.values.length ? 'valor' : { mean: 'média', median: 'mediana', ratio: 'taxa', max: 'valor' }[s.agg as string];
    if (qual && maior === menor) return `${tema}: mesm${qual === 'valor' ? 'o' : 'a'} ${qual} em todos (${val(maior)})`;
    return qual ? `${tema}: maior ${qual} em ${quais} (${val(maior)})` : '';
  }
  const total = soma(v.map(([n]) => n)) + (d.fora?.soma ?? 0);
  if (menor < 0 || total <= 0) return `${tema}: maior valor em ${quais} (${val(maior)})`;
  const parte = pct((maior / total) * 100);
  if (maior === menor && !d.fora) return `${tema}: mesmo valor em todos (${val(maior)}${conta ? ' registros' : ''} cada)`;
  if (menor > 0 && maior / menor < 1.1 && !d.fora) return `${tema}: divisão quase igual entre ${v.length === 2 ? 'os dois grupos' : `os ${v.length} grupos`}`;
  const iguais = v.filter(([n]) => n === maior).length;
  if (iguais > 3) return `${tema}: ${iguais} empatados na frente (${val(maior)}${conta ? ' registros' : ''} cada)`;
  if (empate) return `${tema}: ${quais} empatados na frente (${val(maior)}${conta ? ' registros' : ''} cada)`;
  const vazios = conta && t.rows.some((r) => r[s.x!] == null || r[s.x!] === '');
  return conta ? `${x}: “${quais}” é o mais frequente, com ${parte} dos registros${vazios ? ' preenchidos' : ''}` : `${tema}: ${quais} lidera com ${val(maior)} (${parte} do total)`;
}

/**
 * Grupo cujo perfil mais se afasta do conjunto. Contagem: só grupos com pelo menos 5 registros. `firme` diz se a diferença é grande
 * demais para ser acaso (30 registros ou mais, 10 pontos ou mais e acima de 3 erros-padrão); sem isso ela não vira título.
 */
export function maiorDesvio(d: SeriesData, conta = true): { dif: number; col: string; serie: string; parte: number; todo: number; firme: boolean } | null {
  const ds = (d.datasets ?? []).filter((s) => !s.line);
  const geral = soma(ds.flatMap((s) => s.values).filter(ok));
  if (geral <= 0) return null;
  let maior = { dif: 0, col: '', serie: '', parte: 0, todo: 0, firme: false };
  d.labels.forEach((col, i) => {
    const n = soma(ds.map((s) => s.values[i]!).filter(ok));
    if (n <= 0 || (conta && n < 5)) return;
    for (const s of ds) {
      const parte = ((ok(s.values[i]) ? s.values[i]! : 0) / n) * 100;
      const todo = (soma(s.values.filter(ok)) / geral) * 100;
      const dif = parte - todo;
      if (Math.abs(dif) > Math.abs(maior.dif)) maior = { dif, col, serie: s.label, parte, todo, firme: conta && n >= 30 && Math.abs(dif) >= Math.max(10, 3 * Math.sqrt((todo * (100 - todo)) / n)) };
    }
  });
  return maior.dif ? maior : null;
}

function relacao(s: ChartSpec, t: Table): string {
  const p = t.rows.map((r) => [toNumber(r[s.x!] ?? null), toNumber(r[s.y!] ?? null)] as const).filter((q): q is readonly [number, number] => q[0] != null && q[1] != null);
  if (p.length < 8) return '';
  const mx = soma(p.map((q) => q[0])) / p.length;
  const my = soma(p.map((q) => q[1])) / p.length;
  const xy = soma(p.map((q) => (q[0] - mx) * (q[1] - my)));
  const den = Math.sqrt(soma(p.map((q) => (q[0] - mx) ** 2)) * soma(p.map((q) => (q[1] - my) ** 2)));
  const r = den ? xy / den : 0;
  const [a, b] = [exibir(s.x!, t.columns), exibir(s.y!, t.columns)];
  if (Math.abs(r) < 0.3) return `${a} e ${b}: sem relação clara`;
  if (Math.abs(r) * Math.sqrt(p.length) < 3) return ''; // poucos pontos: pode ser acaso
  return `Quando ${a} aumenta, ${b} costuma ${r > 0 ? 'aumentar' : 'diminuir'}${Math.abs(r) < 0.7 ? ' (relação moderada)' : ''}`;
}

function distribuicao(s: ChartSpec, t: Table): string {
  const v = t.rows.map((r) => toNumber(r[s.x!] ?? null)).filter((x): x is number => x != null).sort((a, b) => a - b);
  if (v.length < 8) return '';
  const q = (p: number) => v[Math.min(v.length - 1, Math.floor(p * v.length))]!;
  const val = (n: number) => comUnidade(n, s.unit);
  const nome = exibir(s.x!, t.columns);
  return q(0.25) === q(0.75) ? `${nome}: pelo menos metade dos registros tem o valor ${val(q(0.5))}` : `${nome}: cerca de metade dos registros fica entre ${val(q(0.25))} e ${val(q(0.75))}`;
}

/** Colunas lado a lado por período: o que aconteceu com as duas primeiras. */
function series(s: ChartSpec, t: Table, d: SeriesData): string {
  const cols = (d.datasets ?? []).filter((x) => !x.line);
  const frases = cols.slice(0, 2).map((c) => evolucao({ ...s, y: c.label, agg: 'sum' }, t, { labels: d.labels, values: c.values })).filter(Boolean);
  return frases.length === Math.min(2, cols.length) && cols.length <= 2 ? frases.join('; ') : (frases[0] ?? '');
}

function parte(s: ChartSpec, t: Table, d: SeriesData): string {
  const nome = `${exibir(s.part!.part, t.columns)}`;
  const todo = exibir(s.part!.whole, t.columns);
  if (!d.datasets) return d.values.length === 2 && soma(d.values) > 0 ? `${nome}: ${pct((d.values[0]! / soma(d.values)) * 100)} de ${todo}` : '';
  const [p, resto] = [d.datasets[0]!.values, d.datasets[1]!.values];
  const v = p.map((x, i) => ({ l: rotulo(s, d.labels[i]!), v: (x / (x + resto[i]!)) * 100 })).filter((x) => ok(x.v));
  if (v.length < 2) return '';
  const a = v[0]!;
  const z = v[v.length - 1]!;
  return `${nome}: ${pct(a.v)} de ${todo} em ${a.l} e ${pct(z.v)} em ${z.l}`;
}

/** Conclusão em uma frase para o título do gráfico; vazia quando os dados não sustentam uma. */
export function conclusao(s: ChartSpec, t: Table, grupo: Pergunta, d?: SeriesData): string {
  if (s.kind === 'hist') return distribuicao(s, t);
  if (s.kind === 'scatter') return relacao(s, t);
  if (!d) return '';
  if (s.kind === 'part') return parte(s, t, d);
  if (s.kind === 'multi') return grupo === 'evolucao' ? series(s, t, d) : '';
  if (['profile', 'map', 'funnel', 'bubble'].includes(s.kind)) return '';
  if (s.kind === 'change') {
    const [n, v] = [d.labels.length, d.values];
    if (!n) return '';
    if (v[0]! > 0) return `Maior alta: ${exibir(d.labels[0]!, t.columns)} (+${pct(v[0]!)})`;
    return v[n - 1]! < 0 ? `Maior queda: ${exibir(d.labels[n - 1]!, t.columns)} (${pct(v[n - 1]!)})` : '';
  }
  if (d.datasets) {
    if (grupo !== 'cruzamento' || s.agg !== 'count') return '';
    const m = maiorDesvio(d);
    return m?.firme ? `${mesBr(m.col)} foge do padrão: “${m.serie}” é ${pct(m.parte)}, contra ${pct(m.todo)} no conjunto` : '';
  }
  return grupo === 'evolucao' ? evolucao(s, t, d) : itens(s, t, d);
}
