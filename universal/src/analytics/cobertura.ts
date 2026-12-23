import { passoDoTempo, textoDoPasso } from './passo.js';
import type { ChartSpec, ColProfile, Table } from '../types.js';
import { colunasEquivalentes } from './curadoria.js';
import { fmtNum } from './format.js';
import { comUnidade } from './nomes.js';
import { aggFor, semanticProfile, type Semantic } from './semantic.js';

/** Situação de cada coluna do arquivo: nada fica de fora sem o usuário saber por quê. */
export interface FichaColuna {
  coluna: string;
  papel: string;
  resumo: string;
  /** títulos dos gráficos que usam a coluna */
  graficos: string[];
  /** por que não há gráfico (vazio quando há) */
  motivo: string;
}

const PAPEL: Record<Semantic['role'], string> = { identifier: 'Identificador', measure: 'Medida', dimension: 'Categoria', time: 'Tempo', geo: 'Coordenada', flag: 'Sim ou não', text: 'Texto' };

export function colunasDe(s: ChartSpec): string[] {
  const usadas = [s.x, s.y, s.seriesBy, s.stack, s.ratio?.num, s.ratio?.den, s.part?.whole, s.part?.part, ...(s.series ?? []), ...(s.lineSeries ?? []), ...(s.indicators ?? [])];
  return [...new Set(usadas.filter((c): c is string => !!c))];
}

function contagem(t: Table, col: string): [string, number][] {
  const m = new Map<string, number>();
  for (const r of t.rows) {
    const v = r[col];
    if (v == null || v === '') continue;
    m.set(String(v), (m.get(String(v)) ?? 0) + 1);
  }
  return [...m].sort((a, b) => b[1] - a[1]);
}

/** observação, descrição, endereço: cada linha tem um texto próprio, que não é código */
const textoLongo = (t: Table, p: ColProfile) => p.type === 'id' && t.rows.reduce((a, r) => a + String(r[p.name] ?? '').length, 0) / Math.max(1, p.filled) > 30;

/** Por que a coluna não pede gráfico; vazio quando ela merece um. */
export function semGrafico(t: Table, p: ColProfile, s: Semantic, eq: Map<string, string>): string {
  if (!p.filled) return 'Coluna vazia: não há o que mostrar.';
  if (p.unique === 1) return 'Tem o mesmo valor em todas as linhas preenchidas: não há o que comparar.';
  if (eq.has(p.name)) return `Diz o mesmo que “${eq.get(p.name)}”: um gráfico só repetiria a informação.`;
  if (s.role === 'text' && (p.type === 'number' || p.type === 'integer')) return s.reasons.join(' ');
  if (s.role === 'geo') return 'Coordenada: só faz sentido no mapa, junto com o seu par.';
  if (textoLongo(t, p)) return 'Texto livre, quase sem repetição: leia os textos na tabela de dados.';
  if (s.role === 'identifier') return 'Identifica cada registro (código, nome ou número): serve para localizar, não para comparar.';
  if (s.role === 'text' && !((contagem(t, p.name)[0]?.[1] ?? 0) >= 3 && p.unique <= p.filled * 0.8)) return 'Texto livre, quase sem repetição: leia os textos na tabela de dados.';
  if (p.unique === p.filled && s.role === 'dimension' && !p.period) return 'Dá nome a cada linha: aparece como rótulo, não como valor.';
  return '';
}

/** Gráfico que responde pela coluna quando nenhuma sugestão a usa. O id vem do conteúdo, para projetos salvos continuarem valendo. */
function graficoPara(t: Table, p: ColProfile, s: Semantic, grupo: ColProfile | undefined, rotulo: string | undefined): ChartSpec {
  const n = p.name;
  if (s.role === 'measure') {
    const agg = aggFor(s);
    if (rotulo) return { id: `cob:${n}`, kind: 'bar', x: rotulo, y: n, agg, keepOrder: true, title: `${n} por ${rotulo}`, description: `Valor de “${n}” em cada linha de “${rotulo}”, na ordem do arquivo. Linha sem valor fica sem barra (não é zero).`, score: 40 };
    if (t.rows.length >= 12 && (agg === 'mean' || !grupo)) return { id: `cob:${n}`, kind: 'hist', x: n, title: `Distribuição de ${n}`, description: `Quantos registros caem em cada faixa de “${n}”.`, score: 40 };
    if (grupo) return { id: `cob:${n}`, kind: 'hbar', x: grupo.name, y: n, agg, title: `${n} por ${grupo.name}`, description: `${agg === 'mean' ? 'Média' : 'Soma'} de “${n}” para cada valor de “${grupo.name}”.`, score: 40 };
    return { id: `cob:${n}`, kind: 'hist', x: n, title: `Distribuição de ${n}`, description: `Quantos registros caem em cada faixa de “${n}”.`, score: 40 };
  }
  if (p.type === 'date') {
    const passo = passoDoTempo(t, n);
    const tx = textoDoPasso(passo);
    return { id: `cob:${n}`, kind: 'line', x: n, agg: 'count', ...(passo ? { passo } : {}), title: `Registros ${tx.por} – ${n}`, description: `Quantidade de registros ${tx.cada}; ${tx.vazios}.`, score: 40 };
  }
  if (s.role === 'text' || (p.unique > 60 && !p.period)) return { id: `cob:${n}`, kind: 'hbar', x: n, agg: 'count', title: `Mais frequentes em ${n}`, description: `Os valores que mais se repetem em “${n}”.`, score: 40 };
  return { id: `cob:${n}`, kind: 'pivot', style: 'hbar', x: n, agg: 'count', ...(p.period ? { period: true, keepOrder: true, chrono: true } : {}), title: `Registros por ${n}`, description: `Quantos registros há para cada valor de “${n}”${p.period ? ', em ordem de tempo' : ' (até 25 valores mais frequentes)'}.`, score: 40 };
}

/** Depois de escolher os melhores gráficos, inclui um para cada coluna que merece e ficou de fora, até o limite de gráficos extras. */
export function completar(escolhidos: ChartSpec[], candidatos: ChartSpec[], t: Table, prof: ColProfile[], sem: Semantic[], eq: Map<string, string>, extras: number, rotulo?: string): ChartSpec[] {
  const out = [...escolhidos];
  const usadas = new Set(out.flatMap(colunasDe));
  const grupo = prof.filter((p) => p.type === 'category' && !p.period && p.unique >= 2 && p.unique < p.filled && !eq.has(p.name)).sort((a, b) => a.unique - b.unique)[0];
  // reveza medidas, categorias, sim/não e datas: assim, se faltar vaga, nenhum tipo de informação some inteiro
  const filas = new Map<string, { p: ColProfile; s: Semantic }[]>();
  prof.forEach((p) => {
    const s = sem.find((x) => x.name === p.name);
    if (s && !usadas.has(p.name) && p.name !== rotulo && !semGrafico(t, p, s, eq)) filas.set(s.role, [...(filas.get(s.role) ?? []), { p, s }]);
  });
  const ordem = ['measure', 'dimension', 'flag', 'time', 'text'].map((r) => filas.get(r) ?? []);
  const faltam = Array.from({ length: Math.max(0, ...ordem.map((f) => f.length)) }, (_, i) => ordem.flatMap((f) => f[i] ?? [])).flat();
  let vagas = extras;
  for (const { p, s } of faltam) {
    if (vagas <= 0) break;
    if (usadas.has(p.name)) continue;
    const novo = candidatos.filter((c) => !out.includes(c) && colunasDe(c).includes(p.name)).sort((a, b) => b.score - a.score)[0] ?? graficoPara(t, p, s, grupo, rotulo);
    out.push(novo);
    colunasDe(novo).forEach((c) => usadas.add(c));
    vagas--;
  }
  return out;
}

const pct = (n: number, de: number) => `${fmtNum(Math.round((n / de) * 1000) / 10)}%`;
const dia = (ts: number) => new Date(ts).toLocaleDateString('pt-BR', { timeZone: 'UTC' });

function resumir(t: Table, p: ColProfile, s: Semantic, un?: string): string {
  const u = (n: number) => comUnidade(n, un, fmtNum);
  if (!p.filled) return 'Sem nenhum valor.';
  const falta = p.missing ? ` ${fmtNum(p.missing)} sem valor (${pct(p.missing, p.filled + p.missing)}).` : '';
  if (p.type === 'date' && p.minDate != null) return `De ${dia(p.minDate)} a ${dia(p.maxDate!)}.${falta}`;
  if (s.role === 'measure' && p.mean != null) return `${s.additive ? `Total ${u(p.sum!)}; média` : 'Média'} ${u(p.mean)}; mediana ${u(p.median!)}; de ${u(p.min!)} a ${u(p.max!)}.${falta}`;
  if (s.role === 'geo' && p.type !== 'text') return `${fmtNum(p.filled)} registros com valor.${falta}`;
  const c = contagem(t, p.name);
  if (p.period && c.length > 1) {
    const k = c.map(([v]) => v);
    if (k.every((v) => /^\d+$/.test(v))) k.sort((a, b) => Number(a) - Number(b));
    return `${fmtNum(p.unique)} períodos${k.every((v) => /^\d+$/.test(v)) ? `, de ${k[0]} a ${k[k.length - 1]}` : ''}.${falta}`;
  }
  const curto = (v: string) => (v.length > 40 ? `${v.slice(0, 40)}…` : v);
  if (s.role === 'identifier' || (c[0]?.[1] ?? 0) < 2) return `${fmtNum(p.unique)} valores diferentes em ${fmtNum(p.filled)} registros.${falta}`;
  return `${fmtNum(p.unique)} ${p.unique === 1 ? 'valor' : 'valores diferentes'}; ${p.unique > 3 ? 'mais comuns: ' : ''}${c.slice(0, 3).map(([v, n]) => `${curto(v)} (${pct(n, p.filled)})`).join(', ')}.${falta}`;
}

/** Ficha de todas as colunas, na ordem do arquivo: o que é, o que contém e em que gráfico aparece. */
export function fichas(t: Table, prof: ColProfile[], specs: ChartSpec[], un: Record<string, string> = {}): FichaColuna[] {
  const sem = semanticProfile(t, prof);
  const eq = colunasEquivalentes(t, prof);
  const temMapa = specs.some((s) => s.kind === 'map');
  return prof.map((p, i) => {
    const s = sem[i]!;
    const graficos = specs.filter((x) => colunasDe(x).includes(p.name) || (x.kind === 'map' && s.role === 'geo')).map((x) => x.title);
    const motivo = graficos.length || (temMapa && s.role === 'geo') ? '' : semGrafico(t, p, s, eq) || 'Não coube neste nível de detalhe (escolha “Mais” em Gráficos) ou você retirou o gráfico.';
    return { coluna: p.name, papel: textoLongo(t, p) ? PAPEL.text : PAPEL[s.role], resumo: resumir(t, p, s, un[p.name]), graficos, motivo };
  });
}
