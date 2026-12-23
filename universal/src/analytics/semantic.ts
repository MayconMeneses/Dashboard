import { MOEDA } from '../profile.js';
import type { ColProfile, ColType, Table } from '../types.js';

/** Papel analítico da coluna: o que ela é para o painel, além do tipo técnico. */
export type Role = 'identifier' | 'measure' | 'dimension' | 'time' | 'geo' | 'flag' | 'text';
export type Unit = 'percent' | 'currency' | 'count';

export interface Semantic {
  name: string;
  role: Role;
  unit?: Unit;
  /** somar os valores faz sentido (contagem, dinheiro, quantidade); percentual e taxa pedem média */
  additive: boolean;
  /** cada regra que decidiu o papel, em frase, para o usuário conferir */
  reasons: string[];
  /** o tipo foi corrigido à mão pelo usuário */
  manual: boolean;
  /** tempo em sequência de períodos (ano, mês por extenso), não data completa */
  period?: boolean;
}

const CODE_NAME = /(^|[\s_.-])(cep|cpf|cnpj|rg|telefone|fone|celular|matr[ií]cula|ibge|c[oó]digo|cod|id|sku|ean|gtin|pedido|protocolo|processo|inscri[cç][aã]o|nf|nfe)($|[\s_.-])/i;
/** códigos e colocações reconhecidos a partir da 0.10.0: só valem para número inteiro sem moeda */
const CODE_NAME_NOVO = /(^|[\s_.-])(isbn|issn|renavam|chassi|pis|cns|siape|nis|tombo|posi[cç][aã]o|ranking|rank|coloca[cç][aã]o)($|[\s_.-])/i;
/** nome que indica coordenada (lat_origem, longitude_destino…): vale quando os valores cabem em graus */
const COORD_NAME = /(^|[\s_.-])(lat|latitude|lon|lng|long|longitude)($|[\s_.-])/i;

/** Valores como “0001” ou “01310” (zeros à esquerda): código, não quantidade — somar “01310” com “00042” não tem sentido. */
function temZerosAEsquerda(t: Table, name: string): boolean {
  let n = 0;
  let com = 0;
  for (const r of t.rows) {
    const v = r[name];
    if (typeof v !== 'string' || !v.trim()) continue;
    n++;
    if (/^0\d+$/.test(v.trim())) com++;
    if (n >= 200) break;
  }
  return n > 0 && com / n >= 0.5;
}
/** CPF, ISBN, chave ou registro sem nome revelador: inteiros de 11 algarismos ou mais, sempre do mesmo tamanho */
function codigoComprido(t: Table, p: ColProfile): boolean {
  if (p.type !== 'integer' || p.filled <= 5 || p.unique < p.filled * 0.95) return false;
  const textos = t.rows.map((r) => r[p.name]).filter((v) => v != null && v !== '').map(String);
  return textos.every((v) => /^\d+$/.test(v.trim())) && String(p.min).length === String(p.max).length && String(p.min).length >= 11;
}
/** Colunas que só passaram a ser lidas como código (ou deixadas fora da soma, por misturar moedas) a partir da 0.10.0. */
export const codigoNovo = (t: Table, p: ColProfile): boolean =>
  (CODE_NAME_NOVO.test(p.name) && p.type === 'integer' && (p.min ?? 0) >= 0 && !moedasDe(t, p.name).length) || codigoComprido(t, p) || moedasDe(t, p.name).length > 1;
const PERCENT_NAME = /(%|percentual|porcentagem|propor[cç][aã]o|taxa|[ií]ndice|cobertura|raz[aã]o)/i;
const CURRENCY_NAME = /(valor|pre[cç]o|custo|receita|faturamento|sal[aá]rio|despesa|r\$)/i;
const COUNT_NAME = /(qtd|quant|total|n[úu]mero de|casos|[óo]bitos|nascidos|habitantes|popula[cç][aã]o)/i;

/** grandezas que não se acumulam: somar idades, notas ou temperaturas não responde a nada */
const NAO_SOMA = /(^|[\s_.-])(idade|notas?(?![\s_.-]*fisca)|m[eé]dias?|(ticket|valor|custo|pre[cç]o|prazo|sal[aá]rio|gasto|consumo|peso)[\s_.-]m[eé]dio|temperatura|altura|imc|umidade|press[aã]o|velocidade|pontua[cç][aã]o|score|satisfa[cç][aã]o|tempo|espera|dura[cç][aã]o|incid[eê]ncia|preval[eê]ncia|letalidade|coeficiente|produtividade|densidade|rendimento|idh|glicemia|glicose|colesterol|hemoglobina|creatinina|satura[cç][aã]o)($|[\s_.-])/i;
/** razão entre duas grandezas (por 100 mil, kg/ha, km/h): também só tem média */
const RAZAO = /(100[\s_.]?(mil|000|k)|1\.?000[\s_]hab|(^|[\s_.(-])(kg|t|ton|sc|km|m|l|g|mg|mcg|ui|r\$)([/_]| por )(ha|m2|m²|hab|km|dl|ml|l|h|litro|hora|habitante|hectare)($|[\s_.)-]))/i;
/** preço de uma unidade: somar os preços de itens diferentes não dá valor nenhum */
const UNITARIO = /^(?!.*(^|[\s_.-])tota(l|is)($|[\s_.-])).*(^|[\s_.-])(pre[cç]os?|unit[aá]ri[oa]s?|cota[cç][aã]o)($|[\s_.-])/i;
/** moedas diferentes na mesma coluna: nem soma nem média fazem sentido */
export function moedasDe(t: Table, name: string): string[] {
  const s = new Set<string>();
  for (const r of t.rows) {
    const v = r[name];
    const m = typeof v === 'string' ? MOEDA.exec(v) : null;
    if (m) s.add((m[1] ?? m[2])!);
  }
  return [...s];
}
/** disciplina escolar como nome inteiro da coluna: os valores são notas */
const DISCIPLINA = /^(matem[aá]tica|portugu[eê]s|l[ií]ngua portuguesa|hist[oó]ria|geografia|ci[eê]ncias|f[ií]sica|qu[ií]mica|biologia|ingl[eê]s|espanhol|reda[cç][aã]o|artes?|filosofia|sociologia|educa[cç][aã]o f[ií]sica)$/i;

function firstFilled(t: Table, name: string): string {
  for (const r of t.rows) {
    const v = r[name];
    if (v != null && v !== '') return String(v).trim();
  }
  return '';
}

/** Deduz o papel de uma coluna. Só regras explícitas, determinísticas: o mesmo arquivo dá sempre o mesmo resultado. */
export function semanticOf(p: ColProfile, t: Table, forced: Record<string, ColType> = {}): Semantic {
  const manual = forced[p.name] != null;
  const out: Semantic = { name: p.name, role: 'text', additive: false, reasons: [], manual };
  const say = (s: string) => out.reasons.push(s);
  if (manual) say(`Tipo definido por você: ${p.type}.`);
  if (p.type === 'lat' || p.type === 'lon') {
    out.role = 'geo';
    say('Coordenada geográfica: não se soma nem se faz média.');
  } else if (p.type === 'date' || p.period) {
    out.role = 'time';
    if (p.period) out.period = true;
    say(p.period ? 'Sequência de períodos (ano, mês, semana…): serve de eixo de tempo.' : 'Datas: serve de eixo de tempo.');
  } else if (p.type === 'boolean') {
    out.role = 'flag';
    say('Dois valores (sim/não): vira proporção, não soma.');
  } else if (p.type === 'id') {
    out.role = 'identifier';
    say('Quase todos os valores são distintos: identifica o registro, não é medida.');
  } else if (p.type === 'number' || p.type === 'integer') {
    const sample = firstFilled(t, p.name);
    if (COORD_NAME.test(p.name) && (p.min ?? 0) >= -180 && (p.max ?? 0) <= 180) {
      out.role = 'geo';
      say(`O nome “${p.name}” e os valores (em graus) indicam uma coordenada: não se soma nem se faz média.`);
    } else if (CODE_NAME.test(p.name) && (p.min ?? 0) >= 0) {
      out.role = 'identifier';
      say(`O nome “${p.name}” indica um código: somar ou tirar média de códigos não tem significado.`);
    } else if (temZerosAEsquerda(t, p.name)) {
      out.role = 'identifier';
      say('Os valores têm zeros à esquerda (como “0001”): é um código, não uma quantidade.');
    } else if (codigoNovo(t, p) && moedasDe(t, p.name).length < 2) {
      out.role = 'identifier';
      say(CODE_NAME_NOVO.test(p.name) ? `O nome “${p.name}” indica um código ou uma colocação: somar ou tirar média não tem significado.` : 'Números compridos, todos com a mesma quantidade de algarismos e quase sem repetição: é um código, não uma quantidade.');
    } else if (moedasDe(t, p.name).length > 1) {
      say('Mistura moedas diferentes: somar ou tirar média sem converter daria um número falso.');
    } else {
      out.role = 'measure';
      if (p.percent || PERCENT_NAME.test(p.name)) {
        out.unit = 'percent';
        say(p.percent ? 'Os valores terminam em %: percentual não se soma, usa-se a média.' : `O nome “${p.name}” indica taxa ou proporção: usa-se a média, não a soma.`);
      } else if (MOEDA.test(sample) || CURRENCY_NAME.test(p.name)) {
        out.unit = 'currency';
        out.additive = !UNITARIO.test(p.name) && !NAO_SOMA.test(p.name);
        say(out.additive ? 'Valor em dinheiro: pode ser somado.' : 'Preço de uma unidade ou valor médio: usa-se a média, não a soma.');
      } else if (NAO_SOMA.test(p.name) || RAZAO.test(p.name) || (DISCIPLINA.test(p.name.trim()) && (p.min ?? 0) >= 0 && (p.max ?? 0) <= 1000)) {
        say(`“${p.name}” é uma grandeza que não se acumula: usa-se a média, não a soma.`);
      } else {
        if (p.type === 'integer' && COUNT_NAME.test(p.name)) out.unit = 'count';
        out.additive = true;
        say(out.unit === 'count' ? 'Contagem inteira: pode ser somada.' : 'Valor numérico: pode ser somado e comparado.');
      }
    }
  } else if (p.type === 'category') {
    out.role = 'dimension';
    say(`${p.unique} valor(es) distinto(s) repetidos entre os registros: serve para agrupar.`);
  } else {
    say('Texto livre: sem agrupamento nem conta.');
  }
  return out;
}

export const semanticProfile = (t: Table, prof: ColProfile[], forced: Record<string, ColType> = {}): Semantic[] => prof.map((p) => semanticOf(p, t, forced));

/** Como agregar uma coluna de medida: percentual e taxa pedem média; o resto, soma. */
export const aggFor = (s: Semantic | undefined): 'sum' | 'mean' => (s && s.role === 'measure' && !s.additive ? 'mean' : 'sum');

/** Frases que explicam, coluna por coluna, por que o gráfico usa os dados que usa. */
export function explainColumns(cols: (string | undefined)[], sem: Semantic[]): string[] {
  const by = new Map(sem.map((s) => [s.name, s]));
  return [...new Set(cols.filter((c): c is string => !!c))].flatMap((c) => {
    const s = by.get(c);
    return s ? [`“${c}”: ${s.reasons.join(' ')}`] : [];
  });
}

/** O que mudou de uma coluna entre a tabela inteira e o recorte filtrado (para o usuário ver o efeito do filtro). */
export interface FilterEffect {
  name: string;
  filledFull: number;
  filledView: number;
  uniqueFull: number;
  uniqueView: number;
}

export function filterEffects(full: ColProfile[], view: ColProfile[]): FilterEffect[] {
  const v = new Map(view.map((p) => [p.name, p]));
  return full.flatMap((f) => {
    const w = v.get(f.name);
    return w && (w.filled !== f.filled || w.unique !== f.unique) ? [{ name: f.name, filledFull: f.filled, filledView: w.filled, uniqueFull: f.unique, uniqueView: w.unique }] : [];
  });
}

/** Linhagem: de onde vem cada coluna e o que foi feito com ela (nome original, tipo corrigido, unidade, junção de grafias). */
export interface LineageState {
  renames: Record<string, string>;
  forced: Record<string, ColType>;
  units: Record<string, string>;
  /** coluna → (grafia original → grafia unificada), como no projeto salvo */
  merges: Record<string, Record<string, string>>;
  metrics: { name: string }[];
}

export function lineageOf(column: string, st: LineageState): string[] {
  const out: string[] = [];
  const original = Object.entries(st.renames).find(([, to]) => to === column)?.[0];
  if (original) out.push(`Renomeada de “${original}”.`);
  if (st.metrics.some((m) => m.name === column || `${m.name} (métrica)` === column)) out.push('Calculada por você a partir de outras colunas (métrica).');
  if (st.forced[column]) out.push(`Tipo corrigido por você para ${st.forced[column]}.`);
  if (st.units[column]) out.push(`Unidade informada por você: ${st.units[column]}.`);
  const mg = Object.entries(st.merges[column] ?? {}).filter(([a, b]) => a !== b);
  if (mg.length) out.push(`${mg.length} grafia(s) unificada(s): ${mg.slice(0, 5).map(([a, b]) => `“${a}” → “${b}”`).join('; ')}${mg.length > 5 ? '…' : ''}.`);
  return out.length ? out : ['Lida do arquivo sem alteração.'];
}
