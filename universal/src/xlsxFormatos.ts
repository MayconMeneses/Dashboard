import { strFromU8, unzipSync } from 'fflate';

type Formato = '%' | 'R$' | 'US$' | '$' | '€' | '£';
type Grade = unknown[][];

const semEntidades = (s: string) => s.replace(/&quot;/g, '"').replace(/&amp;/g, '&').replace(/&#(\d+);/g, (_, n: string) => String.fromCodePoint(Number(n)));
const atributo = (tag: string, nome: string) => new RegExp(`(?:^|\\s)${nome}="([^"]*)"`).exec(tag)?.[1];

/** O que o código de formato mostra ao lado do número; formato comum (geral, data, milhar) não devolve nada. */
export function formatoDoCodigo(codigo: string): Formato | undefined {
  const c = semEntidades(codigo).split(';')[0]!;
  const moeda = /R\$/.test(c) ? 'R$' : /US\$/.test(c) ? 'US$' : /€/.test(c) ? '€' : /£/.test(c) ? '£' : /\$\$|"\$"|\\\$|(^|[^[])\$/.test(c) ? '$' : undefined;
  if (moeda) return moeda;
  return /%/.test(c.replace(/"[^"]*"/g, '')) ? '%' : undefined;
}

/** Formato de cada estilo de célula (índice usado no atributo “s” das células). */
function estilos(xml: string): (Formato | undefined)[] {
  const codigos = new Map<string, string>([['9', '0%'], ['10', '0.00%']]);
  for (const m of xml.matchAll(/<numFmt\s([^>]*?)\/?>/g)) codigos.set(atributo(m[1]!, 'numFmtId') ?? '', atributo(m[1]!, 'formatCode') ?? '');
  const xfs = /<cellXfs[^>]*>([\s\S]*?)<\/cellXfs>/.exec(xml)?.[1] ?? '';
  return [...xfs.matchAll(/<xf\s([^>]*?)\/?>/g)].map((m) => formatoDoCodigo(codigos.get(atributo(m[1]!, 'numFmtId') ?? '') ?? ''));
}

function posicao(ref: string): [number, number] | null {
  const m = /^([A-Z]+)(\d+)$/.exec(ref);
  return m ? [Number(m[2]) - 1, [...m[1]!].reduce((a, l) => a * 26 + l.charCodeAt(0) - 64, 0) - 1] : null;
}

// criados uma vez: um formatador por célula deixava planilha grande dez vezes mais lenta
const PORCENTO = new Intl.NumberFormat('pt-BR', { maximumFractionDigits: 6 });
const DINHEIRO = new Intl.NumberFormat('pt-BR', { minimumFractionDigits: 2, maximumFractionDigits: 6 });

/** Como a planilha mostra: 0,6 em célula de porcentagem é “60%”; 1234,5 em célula de moeda é “R$ 1.234,50”. */
export function comoAparece(v: number, f: Formato): string {
  const n = f === '%' ? v * 100 : Math.abs(v);
  const s = (f === '%' ? PORCENTO : DINHEIRO).format(n);
  return f === '%' ? `${s}%` : `${v < 0 ? '-' : ''}${f} ${s}`;
}

/**
 * O leitor de planilhas devolve só o número. Aqui o formato da célula volta a valer, para porcentagem e moeda chegarem ao painel
 * como no Excel. Só troca a célula cujo valor confere com o do arquivo; qualquer dúvida deixa como estava.
 */
export function aplicarFormatos(bytes: Uint8Array, planilhas: { sheet: string; data: Grade }[]): void {
  const partes = unzipSync(bytes, { filter: (f) => /^xl\/(styles\.xml|workbook\.xml|_rels\/workbook\.xml\.rels)$/.test(f.name) });
  const texto = (n: string) => (partes[n] ? strFromU8(partes[n]) : '');
  const fmt = estilos(texto('xl/styles.xml'));
  if (!fmt.some(Boolean)) return;
  const rels = new Map([...texto('xl/_rels/workbook.xml.rels').matchAll(/<Relationship\s([^>]*?)\/?>/g)].map((m) => [atributo(m[1]!, 'Id'), atributo(m[1]!, 'Target')]));
  for (const m of texto('xl/workbook.xml').matchAll(/<sheet\s([^>]*?)\/?>/g)) {
    const alvo = rels.get(atributo(m[1]!, 'r:id'));
    const grade = planilhas.find((p) => p.sheet === semEntidades(atributo(m[1]!, 'name') ?? ''))?.data;
    if (!alvo || !grade) continue;
    const caminho = alvo.startsWith('/') ? alvo.slice(1) : `xl/${alvo}`;
    const xml = unzipSync(bytes, { filter: (f) => f.name === caminho })[caminho];
    if (!xml) continue;
    for (const c of strFromU8(xml).matchAll(/<c\s([^>]*?)>(?:<f[^>]*?(?:\/>|>[^<]*<\/f>))?<v>([^<]*)<\/v>/g)) {
      const f = fmt[Number(atributo(c[1]!, 's') ?? -1)];
      const pos = f && posicao(atributo(c[1]!, 'r') ?? '');
      if (!f || !pos) continue;
      const linha = grade[pos[0]];
      const v = linha?.[pos[1]];
      if (typeof v === 'number' && v === Number(c[2])) linha![pos[1]] = comoAparece(v, f);
    }
  }
}
