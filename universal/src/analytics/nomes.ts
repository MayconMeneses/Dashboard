import type { ChartSpec, ColProfile, Table } from '../types.js';
import { br } from './format.js';
import { moedasDe, type Semantic } from './semantic.js';

/** Siglas que ficam em maiúsculas. */
const SIGLAS = new Set(['uf', 'cpf', 'cnpj', 'cep', 'rg', 'id', 'ibge', 'sus', 'ubs', 'nf', 'sku', 'ean', 'ddd', 'imc', 'iptu', 'icms', 'iss', 'pib', 'idh', 'ong', 'rh', 'ti', 'url', 'ip']);

/** Palavras comuns em cabeçalhos sem acento. Só entra aqui o que não tem outro sentido sem o acento. */
const ACENTOS: Record<string, string> = Object.fromEntries(
  ('mês média número código município período usuário funcionário salário horário calendário início término preço serviço endereço máximo mínimo último próximo título crédito débito ' +
    'histórico público privado técnico médico clínica farmácia veículo matrícula família óbito óbitos saúde área município municípios códigos preços serviços números médias meses usuários funcionários salários ' +
    'comentário formulário orçamento líquido índice análise trânsito distância frequência ocorrência ocorrências referência transferência agência gerência urgência emergência ciência experiência ' +
    'sistólica diastólica ambulatório unitário unitária empréstimo empréstimos página português matemática história física química ciências inglês música laboratório território domicílio prontuário necessário secretário diário diária mensalidade três sábado terça ' +
    'responsável disponível nível combustível móvel imóvel imóveis cônjuge gênero espécie série séries países região regiões mão pão razão padrão órgão').split(' ').map((p) => [semAcento(p), p]),
);
/** terminam em “cao”/“sao” sem virar “ção”/“são” */
const PROPRIAS: Record<string, string> = { balcao: 'balcão', falcao: 'falcão', vulcao: 'vulcão' };

function semAcento(s: string): string {
  return s.normalize('NFD').replace(/[\u0300-\u036f]/g, '');
}

function acentuar(p: string): string {
  if (Object.hasOwn(PROPRIAS, p)) return PROPRIAS[p]!;
  if (Object.hasOwn(ACENTOS, p)) return ACENTOS[p]!;
  if (p.length >= 4) {
    if (/[eâa]ncias?$/.test(p) && p.length >= 6) return p.replace(/enc(ias?)$/, 'ênc$1').replace(/anc(ias?)$/, 'ânc$1');
    if (/[aeiounprs]cao$/.test(p)) return p.replace(/cao$/, 'ção');
    if (/[aeiounprs]coes$/.test(p)) return p.replace(/coes$/, 'ções');
    if (/[aeiounrs]sao$/.test(p)) return p.replace(/sao$/, 'são');
    if (/[aeiounrs]soes$/.test(p)) return p.replace(/soes$/, 'sões');
  }
  return p;
}

/**
 * Nome de coluna como se escreve num relatório: “situacao” vira “Situação”, “data_abertura” vira “Data abertura”.
 * Só muda o que está em formato de sistema (minúsculas, sublinhado); nome já escrito com cuidado passa igual.
 */
export function bonito(nome: string): string {
  const n = nome.trim();
  if (!n || /[“”"]/.test(n)) return nome;
  if (n.toLowerCase() === 'os') return 'OS';
  const camelo = /^[a-zà-ú]/.test(n) ? n.replace(/([a-zà-ú])([A-Z])(?=[a-zà-ú])/g, '$1 $2') : n;
  const separado = camelo.replace(/_+/g, ' ').trim();
  if (!separado || (separado === n && n !== n.toLowerCase())) return nome;
  const tudoMaiusculo = n === n.toUpperCase();
  const palavras = separado.split(/\s+/).map((p) => {
    if (!/^[\p{L}]+$/u.test(p)) return p;
    const min = p.toLowerCase();
    if (SIGLAS.has(min) || (!tudoMaiusculo && p.length > 1 && p.length <= 4 && p === p.toUpperCase())) return min.toUpperCase();
    return /^[a-z]+$/.test(min) ? acentuar(min) : min;
  });
  return maiuscula(palavras.join(' '));
}

/** Nome de leitura dentro de uma tabela: se duas colunas ficariam com o mesmo nome, as duas seguem como no arquivo. */
export function exibir(coluna: string, colunas: string[]): string {
  if (!colunas.includes(coluna)) return coluna; // valor de categoria não é nome de coluna
  const b = bonito(coluna);
  return b !== coluna && colunas.some((o) => o !== coluna && bonito(o) === b) ? coluna : b;
}

const escapar = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

/** Quando as séries ou os itens do gráfico são colunas do arquivo, mostra o nome de leitura delas. */
export function comNomes<D extends { labels: string[]; datasets?: { label: string }[] }>(s: ChartSpec, d: D, colunas: string[]): D {
  if (!['multi', 'part', 'profile', 'change'].includes(s.kind)) return d;
  const nm = (l: string) => nomear(exibir(l, colunas), colunas);
  return { ...d, labels: s.kind === 'multi' || (s.kind === 'part' && s.part?.all) ? d.labels : d.labels.map(nm), ...(d.datasets ? { datasets: d.datasets.map((x) => (s.kind === 'profile' ? x : { ...x, label: nm(x.label) })) } : {}) };
}

/** Troca, num texto do painel, os nomes de coluna pelo nome de leitura. Fora das aspas só quando `soltos` (título, legenda). */
export function nomear(texto: string, colunas: string[], soltos = false): string {
  const mudam = colunas.filter((c) => c && exibir(c, colunas) !== c).sort((a, b) => b.length - a.length);
  if (!mudam.length) return texto;
  const alvo = mudam.map(escapar).join('|');
  const re = soltos ? new RegExp(`(?<![\\p{L}\\p{N}_])(${alvo})(?![\\p{L}\\p{N}_])`, 'gu') : new RegExp(`(?<=“)(${alvo})(?=”)`, 'gu');
  return texto.replace(re, (c) => exibir(c, colunas));
}

export const maiuscula = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);

/** Escreve um número com a unidade: “R$ 1.234,50”, “12 kg”, “5%”. */
export function comUnidade(n: number, unidade?: string, simples: (x: number) => string = br): string {
  if (!unidade) return simples(n);
  if (/^(R\$|US\$|\$|€|£)$/.test(unidade)) {
    const a = Math.abs(n);
    const casas = Number.isInteger(Math.round(a * 100) / 100) || a >= 100000 ? 0 : 2;
    return `${n < 0 ? '-' : ''}${unidade} ${new Intl.NumberFormat('pt-BR', { minimumFractionDigits: casas, maximumFractionDigits: casas }).format(a)}`;
  }
  return unidade === '%' ? `${simples(n)}%` : `${simples(n)} ${unidade}`;
}

/** Formatador dos valores de um gráfico: contagem não leva unidade, e no histograma a unidade é das faixas, não das barras. */
export const valorDe = (s: Pick<ChartSpec, 'unit' | 'agg' | 'kind'>, simples: (x: number) => string = br) => (n: number): string => (s.agg === 'count' || s.kind === 'hist' ? simples(n) : comUnidade(n, s.unit, simples));

/** Unidade dos números de um gráfico, a partir da unidade de cada coluna; vazia quando não há uma só. */
export function unidadeDoGrafico(s: ChartSpec, de: Record<string, string>): string | undefined {
  if (s.kind === 'hist') return de[s.x ?? ''];
  if (s.agg === 'ratio') return '%';
  if (s.kind === 'multi' || s.porColunas) {
    const u = new Set((s.series ?? []).map((c) => de[c]));
    return u.size === 1 ? [...u][0] : undefined;
  }
  if (s.kind === 'part') return de[s.part?.whole ?? ''];
  if (s.agg === 'count' || ['change', 'profile', 'map', 'funnel', 'bubble'].includes(s.kind)) return undefined;
  return de[s.y ?? ''];
}

/** nome que só pode ser dinheiro; “valor” e “receita” também têm outros sentidos e dependem do resto da tabela */
const DINHEIRO = /(^|[\s_.-])(pre[cç]os?|custos?|faturamento|sal[aá]rios?|despesas?|lucros?|mensalidades?|alugu[eé]is|aluguel|condom[ií]nio|iptu|rendas?|honor[aá]rios|frete|subtotal|valor[\s_.-](total|unit[aá]rio|pago|venda|(d[aeo][\s_.-])?(venda|contrato|fatura|multa|parcela|frete|compra|servi[cç]o|empenho)|empenhado|liquidado|or[cç]ado|mensal|l[ií]quido|bruto|nominal)|vl[\s_.-]?(total|unit|pago))($|[\s_.-])/i;
/** o nome fala de dinheiro, mas o número é outra coisa (quantas, há quantos dias, que parte) */
const NAO_E_VALOR = /(^|[\s_.-])(qtde?|quant\w*|n[uú]mero|n[ºo]|dias?|prazo|atrasad[ao]s?|pendentes?|percentual|perc|m[eê]s|ano|data|tipo|centro)($|[\s_.-])/i;
const COMERCIO = /(vend|client|produt|pagament|pago|fornecedor|fatura|pedido|loja|compra|parcela|venciment|banco|despesa|lan[cç]amento)/i;
const SAUDE = /(paciente|m[eé]dic|prescri|exame|ubs|farm[aá]cia)/i;
const FINANCAS = /(despesa|custo|lucro|saldo|faturamento|valor|imposto)/i;

function dinheiroPeloNome(p: ColProfile, prof: ColProfile[]): boolean {
  if (NAO_E_VALOR.test(p.name)) return false;
  if (DINHEIRO.test(p.name)) return true;
  const outra = (re: RegExp) => prof.some((q) => q.name !== p.name && re.test(q.name));
  if (/^receitas?$/i.test(p.name)) return outra(FINANCAS) && !outra(SAUDE);
  return /^valor(es)?$/i.test(p.name) && outra(COMERCIO);
}

/**
 * Unidade de cada coluna sem perguntar nada: o que o usuário definiu vale primeiro (vazio = sem unidade); depois o símbolo
 * escrito nas células; por último o nome da coluna. Devolve também os critérios, que o relatório mostra.
 */
export function unidades(t: Table, prof: ColProfile[], sem: Semantic[], definidas: Record<string, string>): { de: Record<string, string>; criterios: string[] } {
  const de: Record<string, string> = {};
  const porNome: string[] = [];
  const criterios: string[] = [];
  for (const p of prof) {
    if (Object.hasOwn(definidas, p.name)) {
      if (definidas[p.name]) de[p.name] = definidas[p.name]!;
      continue;
    }
    const s = sem.find((x) => x.name === p.name);
    const simbolos = moedasDe(t, p.name);
    if (simbolos.length > 1 && (p.type === 'number' || p.type === 'integer')) criterios.push(`“${p.name}” mistura moedas (${simbolos.join(', ')}): sem conversão, somar ou tirar média daria um número falso, por isso não há gráfico dela. Separe as moedas em colunas ou converta antes.`);
    if (s?.role !== 'measure') continue;
    if (simbolos.length === 1) de[p.name] = simbolos[0]!;
    else if (p.percent) de[p.name] = '%';
    else if (s.unit !== 'percent' && s.unit !== 'count' && dinheiroPeloNome(p, prof)) {
      de[p.name] = 'R$';
      porNome.push(p.name);
    }
  }
  if (porNome.length) criterios.push(`${porNome.map((c) => `“${c}”`).join(', ')}: valores mostrados em reais (R$) pelo nome da coluna, porque o arquivo não traz o símbolo. Se for outra unidade, mude em Colunas.`);
  return { de, criterios };
}
