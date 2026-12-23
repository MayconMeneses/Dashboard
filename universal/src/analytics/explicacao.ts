import { toNumber } from '../profile.js';
import type { ChartSpec, Table } from '../types.js';
import { faixasInteiras, type SeriesData } from './chartData.js';
import { perguntaDe, type Pergunta } from './curadoria.js';
import { br } from './format.js';
import { somavel } from './forma.js';
import { mesBr, rotulo } from './insights.js';
import { conclusao, maiorDesvio, semVariacao } from './conclusao.js';
import { comUnidade, valorDe } from './nomes.js';

/** O que o gráfico responde e o que os números dele dizem. Só fatos calculados: nada de causa nem opinião. */
export interface Explicacao {
  grupo: Pergunta;
  pergunta: string;
  leitura: string[];
  cuidado: string;
  /** conclusão em uma frase, para o título; vazia quando os dados não sustentam uma */
  titulo: string;
  /** desenho usado: a explicação de como ler é uma só para cada um */
  forma: string;
  /** todos os valores são iguais: a frase basta */
  plano: boolean;
  /** mostra uma medida (dinheiro, quantidade), não só a contagem de registros */
  medida: boolean;
}

const ok = (v: number | undefined): v is number => v != null && !Number.isNaN(v);
const pct = (v: number) => `${br(Math.round(v * 10) / 10)}%`;
const soma = (a: number[]) => a.filter(ok).reduce((x, y) => x + y, 0);

function medida(s: ChartSpec): string {
  if (s.agg === 'count') return 'a quantidade de registros';
  const nome = s.y ? `“${s.y}”` : 'o valor';
  return { mean: `a média de ${nome}`, median: `a mediana de ${nome}`, min: `o menor valor de ${nome}`, max: `o maior valor de ${nome}`, ratio: `a taxa geral de ${nome}` }[s.agg as string] ?? (s.y ? `o total de ${nome}` : nome);
}

function perguntaTexto(s: ChartSpec, grupo: Pergunta, d?: SeriesData): string {
  const x = `“${s.x ?? ''}”`;
  if (s.kind === 'map') return s.flow ? 'De onde para onde vão os registros?' : 'Onde estão os registros e em que pontos eles se concentram?';
  if (s.kind === 'funnel') return 'Em que etapa os casos deixam o processo?';
  if (s.kind === 'bubble') return 'Quem tem muito volume também tem taxa alta?';
  if (s.kind === 'hist') return `Quais valores de ${x} são os mais comuns, e há valores muito fora do padrão?`;
  if (s.kind === 'scatter') return `Quando “${s.x}” aumenta, “${s.y}” também aumenta?`;
  if (s.kind === 'change') return `Quais indicadores mais cresceram e mais caíram do primeiro ao último ${x}?`;
  if (s.kind === 'profile') return `O perfil dos indicadores é parecido em todos os valores de ${x}?`;
  if (s.kind === 'part' && s.part) return s.part.all ? `Quanto de “${s.part.whole}” é “${s.part.part}” em cada ${x}?` : `De todo “${s.part.whole}”, quanto é “${s.part.part}”?`;
  if (s.kind === 'multi') {
    const cols = (s.series ?? []).map((c) => `“${c}”`);
    return cols.length === 1 ? `Quanto vale ${cols[0]} em cada ${x}?` : `Como ${cols.slice(0, -1).join(', ')} e ${cols[cols.length - 1]} se comparam em cada ${x}?`;
  }
  if (grupo === 'evolucao') return `Como ${medida(s)} mudou ao longo do tempo${d?.datasets && s.seriesBy ? `, para cada “${s.seriesBy}”` : ''}?`;
  if (grupo === 'cruzamento') return `O perfil de “${s.seriesBy}” muda conforme ${x}?`;
  if (grupo === 'composicao') return `Como os registros se dividem entre os valores de ${x}?`;
  return `Quais valores de ${x} têm mais e quais têm menos, olhando ${medida(s)}?`;
}

function lerEvolucao(d: SeriesData, s: ChartSpec): string[] {
  const pts = d.values.map((v, i) => ({ v, l: rotulo(s, d.labels[i]!) })).filter((p) => ok(p.v));
  if (pts.length < 3) return [];
  let salto = { dif: 0, de: '', para: '' };
  for (let i = 1; i < pts.length; i++) {
    const dif = pts[i]!.v - pts[i - 1]!.v;
    if (Math.abs(dif) > Math.abs(salto.dif)) salto = { dif, de: pts[i - 1]!.l, para: pts[i]!.l };
  }
  if (!salto.dif) return []; // série constante: o destaque já diz tudo
  const vl = valorDe(s);
  const media = soma(pts.map((p) => p.v)) / pts.length;
  const acima = pts.filter((p) => p.v > media).length;
  const out = [`${s.agg === 'count' || somavel(s) ? 'Em média, ' + vl(media) + ' por período' : 'A média dos períodos é ' + vl(media)}; ${acima} de ${pts.length} ficaram acima disso.`];
  out.push(`A maior mudança de um período para o outro foi de ${salto.de} para ${salto.para}: ${salto.dif > 0 ? 'aumento' : 'queda'} de ${vl(Math.abs(salto.dif))}.`);
  return out;
}

function lerItens(d: SeriesData, s: ChartSpec, forma: string): string[] {
  const it = d.values.map((v, i) => ({ v, l: d.labels[i]! })).filter((p) => ok(p.v)).sort((a, b) => b.v - a.v);
  if (it.length < 2 || it[0]!.v === it[it.length - 1]!.v) return [];
  const a = it[0]!;
  const z = it[it.length - 1]!;
  if (!somavel(s)) return [`A diferença entre “${a.l}” e “${z.l}” é de ${s.unit === '%' ? `${br(a.v - z.v)} pontos percentuais` : valorDe(s)(a.v - z.v)}.`];
  const total = soma(it.map((p) => p.v)) + (d.fora?.soma ?? 0);
  if (total <= 0 || z.v < 0) return [];
  if (forma === 'donut' || it.length <= 4) return [`Divisão do total: ${it.map((p) => `${p.l} ${pct((p.v / total) * 100)}`).join('; ')}.`];
  const tres = (soma(it.slice(0, 3).map((p) => p.v)) / total) * 100;
  const igual = (3 / (it.length + (d.fora?.n ?? 0))) * 100;
  const out = [`Os 3 primeiros (${it.slice(0, 3).map((p) => p.l).join(', ')}) somam ${pct(tres)} do total; se tudo fosse igual, seriam ${pct(igual)}.`];
  if (z.v > 0) out.push(a.v / z.v >= 2 ? `“${a.l}” tem ${br(Math.round((a.v / z.v) * 10) / 10)} vezes o valor de “${z.l}”.` : a.v / z.v >= 1.1 ? `“${a.l}” tem ${pct((a.v / z.v - 1) * 100)} a mais que “${z.l}”.` : 'Os valores são quase iguais entre si: não há um grupo que se destaque.');
  return out;
}

/** Procura o grupo cujo perfil mais se afasta do conjunto. */
function lerCruzamento(d: SeriesData, s: ChartSpec): string[] {
  const conta = s.agg === 'count';
  const maior = maiorDesvio(d, conta);
  if (!maior) return [];
  return [`A maior diferença está em “${maior.col}”: “${maior.serie}” é ${pct(maior.parte)} ${conta ? 'dos registros' : `do total de “${s.y ?? 'valor'}”`} ali, contra ${pct(maior.todo)} no conjunto.`];
}

function numeros(t: Table, col: string): number[] {
  return t.rows.map((r) => toNumber(r[col] ?? null)).filter((x): x is number => x != null).sort((a, b) => a - b);
}

function lerDistribuicao(t: Table, s: ChartSpec): string[] {
  const vl = (n: number) => comUnidade(n, s.unit);
  const v = numeros(t, s.x!);
  if (v.length < 3) return [];
  const q = (p: number) => v[Math.min(v.length - 1, Math.floor(p * v.length))]!;
  const media = soma(v) / v.length;
  const mediana = v.length % 2 ? v[(v.length - 1) / 2]! : (v[v.length / 2 - 1]! + v[v.length / 2]!) / 2;
  const out = [`Metade dos registros fica entre ${vl(q(0.25))} e ${vl(q(0.75))}; o valor do meio (mediana) é ${vl(mediana)} e a média é ${vl(media)}.`];
  const iqr = q(0.75) - q(0.25);
  const fora = v.filter((x) => x > q(0.75) + 1.5 * iqr || x < q(0.25) - 1.5 * iqr).length;
  if (iqr > 0) out.push(fora ? `${fora} registro(s) têm valor muito distante dos demais; vale conferir se estão certos.` : 'Nenhum valor está muito distante dos demais.');
  if (v.every(Number.isInteger)) {
    const { sobra } = faixasInteiras(v[0]!, v[v.length - 1]!);
    if (sobra) out.push(`A última faixa vai até ${vl(v[v.length - 1]! + sobra)} para ter o mesmo tamanho das outras; o maior valor é ${vl(v[v.length - 1]!)}.`);
  }
  return out;
}

function lerRelacao(t: Table, s: ChartSpec): string[] {
  const pares = t.rows.map((r) => [toNumber(r[s.x!] ?? null), toNumber(r[s.y!] ?? null)] as const).filter((p): p is readonly [number, number] => p[0] != null && p[1] != null).sort((a, b) => a[0] - b[0]);
  if (pares.length < 6) return [];
  const n = Math.floor(pares.length / 3);
  const m = (a: readonly (readonly [number, number])[]) => soma(a.map((p) => p[1])) / a.length;
  return [`No terço com menor “${s.x}”, a média de “${s.y}” é ${comUnidade(m(pares.slice(0, n)), s.unit)}; no terço com maior “${s.x}”, é ${comUnidade(m(pares.slice(-n)), s.unit)}.`];
}

function lerSeries(d: SeriesData, s0: ChartSpec): string[] {
  return (d.datasets ?? []).slice(0, 4).flatMap((s) => {
    const p = s.values.map((v, i) => ({ v, l: mesBr(d.labels[i]!) })).filter((x) => ok(x.v));
    if (p.length < 2) return [];
    const vl = s.line ? br : valorDe(s0);
    const top = p.reduce((a, b) => (b.v > a.v ? b : a));
    const low = p.reduce((a, b) => (b.v < a.v ? b : a));
    return top.v === low.v ? [`${s.label}: igual em todos (${vl(top.v)}).`] : [`${s.label}: maior em ${top.l} (${vl(top.v)}) e menor em ${low.l} (${vl(low.v)}).`];
  });
}

/** Motivo da escolha do desenho, para os tipos que não passam pelas regras de compatibilidade. */
export const POR_QUE: Record<string, string> = {
  line: 'O eixo é o tempo: a linha liga os períodos em ordem e deixa ver subidas e quedas.',
  hbar: 'São grupos sem ordem natural: barras deitadas, do maior para o menor, mostram a posição de cada um e deixam o nome legível.',
  bar: 'Cada item tem um valor próprio e a ordem do arquivo importa: colunas permitem comparar as alturas.',
  multi: 'São várias medidas dos mesmos itens: colunas lado a lado mostram as diferenças dentro de cada item.',
  hist: 'É uma medida com muitos valores diferentes: agrupar em faixas mostra onde eles se concentram.',
  scatter: 'São duas medidas do mesmo registro: um ponto por registro mostra se elas andam juntas, o que barras não mostrariam.',
  donut: 'São poucas partes de um mesmo total: a rosca mostra de relance quanto cada uma representa.',
  radar: 'São vários indicadores dos mesmos períodos: o radar junta todos num desenho só e mostra o perfil de cada período.',
  map: 'O arquivo tem coordenadas: só o mapa mostra a posição e a proximidade entre os registros.',
};

const CUIDADO: Record<Pergunta, string> = {
  local: 'Pontos muito próximos se sobrepõem: aproxime o mapa antes de comparar regiões.',
  evolucao: 'O primeiro e o último período podem ter dados incompletos; confira antes de concluir que houve queda ou alta.',
  ranking: 'Um grupo maior tende a ter números maiores: para comparar desempenho, olhe também a proporção.',
  composicao: 'A rosca e as partes mostram proporção, não tamanho: 50% de um total pequeno pode ser pouco.',
  cruzamento: 'Grupos com poucos registros mudam muito de proporção; veja a quantidade na tabela de dados.',
  distribuicao: 'As faixas são calculadas pelo sistema a partir do menor e do maior valor.',
  relacao: 'Poucos pontos isolados podem criar ou esconder uma relação.',
  variacao: 'Um indicador que começa muito pequeno mostra variação grande mesmo com pouca mudança em números.',
};

export function explicar(s: ChartSpec, t: Table, forma: string, d?: SeriesData): Explicacao {
  const grupo: Pergunta = s.kind === 'pivot' && forma === 'donut' ? 'composicao' : perguntaDe(s);
  let leitura: string[] = [];
  if (s.kind === 'hist') leitura = lerDistribuicao(t, s);
  else if (s.kind === 'scatter') leitura = lerRelacao(t, s);
  else if (d && !['change', 'profile', 'part'].includes(s.kind)) {
    if (d.datasets) leitura = grupo === 'cruzamento' && somavel(s) ? lerCruzamento(d, s) : lerSeries(d, s);
    else leitura = grupo === 'evolucao' ? lerEvolucao(d, s) : lerItens(d, s, forma);
  }
  const cuidado = somavel(s) ? CUIDADO[grupo] : grupo === 'ranking' ? 'A média resume muitos valores num só: dois grupos com a mesma média podem ser bem diferentes por dentro.' : CUIDADO[grupo];
  if (d?.fora) leitura.push(`Mostra os ${d.labels.length} maiores; ${d.fora.n === 1 ? 'mais 1 valor fica' : `outros ${br(d.fora.n)} valores ficam`} fora do desenho${somavel(s) ? ` e ${d.fora.n === 1 ? 'soma' : 'somam'} ${br(d.fora.soma)}` : ''}.`);
  return { grupo, pergunta: perguntaTexto(s, grupo, d), leitura, cuidado, titulo: conclusao(s, t, grupo, d), forma, plano: semVariacao(s, d), medida: s.kind === 'multi' || (!!s.y && s.agg !== 'count') };
}
