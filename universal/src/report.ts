import type { Content, TableCell, TDocumentDefinitions } from 'pdfmake/interfaces';
import type { FichaColuna } from './analytics/cobertura.js';
import type { Pergunta } from './analytics/curadoria.js';
import { agrupar, guiaDeLeitura, maisVariados, principaisAchados } from './reports/resumo.js';
import type { ColType } from './types.js';

export interface StateForReport {
  filters: Record<string, string>;
  dateRange: { col?: string; from?: string; to?: string };
  merges: Record<string, Record<string, string>>;
  forced: Record<string, ColType>;
  removed: string[];
  renames?: Record<string, string>;
  units?: Record<string, string>;
  metrics?: { name: string; unit?: string; formula: string }[];
  locale: { dateOrder: 'dmy' | 'mdy'; numbers: 'br' | 'us' };
}

const TYPE_PT: Record<string, string> = { number: 'número', integer: 'inteiro', date: 'data', category: 'categoria', boolean: 'sim/não', text: 'texto', id: 'identificador', lat: 'latitude', lon: 'longitude' };

export function formatBytes(n: number): string {
  if (n >= 1048576) return `${(n / 1048576).toFixed(1).replace('.', ',')} MB`;
  return `${Math.max(1, Math.round(n / 1024))} KB`;
}

/** Descreve em frases, para o relatório, tudo o que o usuário filtrou, corrigiu ou escolheu. */
export function describeState(s: StateForReport): string[] {
  const out: string[] = [];
  for (const [k, v] of Object.entries(s.filters)) out.push(`Filtro por clique: ${k} = ${v}`);
  if (s.dateRange.col && (s.dateRange.from || s.dateRange.to)) {
    const f = (d?: string) => (d ? d.split('-').reverse().join('/') : '…');
    out.push(`Período em “${s.dateRange.col}”: de ${f(s.dateRange.from)} até ${f(s.dateRange.to)} (linhas sem data ficam fora)`);
  }
  for (const [col, map] of Object.entries(s.merges)) out.push(`Grafias unificadas em “${col}”: ${Object.entries(map).map(([a, b]) => `“${a}” → “${b}”`).join(', ')}`);
  for (const [col, t] of Object.entries(s.forced)) out.push(`Tipo da coluna “${col}” definido manualmente: ${TYPE_PT[t] ?? t}`);
  for (const [a, b] of Object.entries(s.renames ?? {})) if (b && b !== a) out.push(`Campo renomeado: “${a}” → “${b}”`);
  for (const [c, u] of Object.entries(s.units ?? {})) if (u) out.push(`Unidade de “${c}”: ${u}`);
  for (const m of s.metrics ?? []) out.push(`Métrica própria “${m.name}${m.unit ? ` (${m.unit})` : ''}” = ${m.formula}`);
  if (s.removed.length) out.push(`${s.removed.length} gráfico(s) removido(s) do painel pelo usuário`);
  out.push(`Interpretação regional: datas com barra como ${s.locale.dateOrder === 'dmy' ? 'dia/mês/ano' : 'mês/dia/ano'}; números com ${s.locale.numbers === 'br' ? 'ponto de milhar e vírgula decimal (padrão brasileiro)' : 'vírgula de milhar e ponto decimal (padrão americano)'}`);
  return out;
}

// ---------------------------------------------------------------------------------------------
// PDF de verdade (texto selecionável, tabelas, páginas numeradas), gerado no próprio painel.
// ---------------------------------------------------------------------------------------------
export interface ReportChart {
  /** nome do gráfico (“Registros por UF”) */
  title: string;
  /** conclusão em uma frase: vira o título */
  titulo?: string;
  forma?: string;
  /** todos os valores são iguais: vira frase, sem desenho */
  plano?: boolean;
  /** poucos itens: cabe em meia largura, ao lado de outro */
  metade?: boolean;
  /** pergunta que o gráfico responde, o que os números dizem e o cuidado na leitura */
  grupo?: Pergunta;
  pergunta?: string;
  leitura?: string[];
  cuidado?: string;
  /** descrição, definição da taxa etc., na ordem em que devem aparecer */
  paragraphs: string[];
  insight?: string;
  why?: string;
  howTo?: string;
  /** imagens dos gráficos (um ou vários, como nos gráficos pequenos) */
  images: { title?: string; dataUrl: string; alto?: boolean }[];
  heat?: { rows: string[]; cols: string[]; cells: (number | null)[][]; min: number; max: number };
  note?: string;
}

export interface ReportModel {
  title: string;
  generatedAt: string;
  version: string;
  origin: [string, string][];
  records: [string, string][];
  adjustments: string[];
  /** nome, valor e detalhe */
  kpis: [string, string, string?][];
  charts: ReportChart[];
  /** todas as colunas da tabela, com ou sem gráfico */
  colunas?: FichaColuna[];
  /** as outras tabelas do mesmo arquivo, que não estão nos gráficos */
  outras?: { titulo: string; linhas: number; colunas: FichaColuna[] }[];
  criteria: string[];
  limits: string[];
  reproduce: string;
  sample?: { columns: string[]; rows: string[][] };
  /** tabela territorial (mapa temático em forma de tabela), para dados com coordenadas ou formas */
  territory?: { title: string; columns: string[]; rows: string[][]; notes: string[] };
}

export type ReportTemplate = 'completo' | 'resumido';

/**
 * Modelos do relatório. “Completo” leva tudo. “Resumido” leva até 4 gráficos, sem o anexo de amostra e com a tabela territorial curta;
 * filtros, ajustes, critérios, limitações e fontes continuam (rastreabilidade não se resume) e o texto diz o que ficou de fora.
 */
export function applyTemplate(m: ReportModel, tpl: ReportTemplate): ReportModel {
  if (tpl === 'completo') return m;
  const omitidos = Math.max(0, m.charts.length - 4);
  const { sample: _amostra, ...resto } = m;
  void _amostra;
  return {
    ...resto,
    charts: maisVariados(m.charts, 4),
    ...(m.territory ? { territory: { ...m.territory, rows: m.territory.rows.slice(0, 10) } } : {}),
    limits: [`Relatório resumido: ${omitidos} gráfico(s), o anexo de amostra dos dados e parte da tabela territorial ficaram de fora; gere o relatório completo para ver tudo.`, ...m.limits],
  };
}

/** A fonte do PDF (Roboto) não tem setas, ✓ nem triângulos: troca por equivalentes simples. */
export const pdfText = (s: string) => s.replace(/→/g, '->').replace(/[▲▼]/g, '').replace(/✓/g, 'ok').replace(/ /g, ' ');

const COLORS = { ink: '#1f2937', muted: '#6b7280', line: '#e5e7eb', accent: '#2563eb', head: '#f3f4f6' };

function heatColor(v: number, min: number, max: number): { fill: string; text: string } {
  const f = max > min ? (v - min) / (max - min) : 1;
  // mistura branco -> azul (#2563eb), igual ao mapa de calor da tela
  const a = 0.08 + f * 0.82;
  const mix = (c: number) => Math.round(255 + (c - 255) * a);
  const hex = (n: number) => n.toString(16).padStart(2, '0');
  return { fill: `#${hex(mix(0x25))}${hex(mix(0x63))}${hex(mix(0xeb))}`, text: f > 0.55 ? '#ffffff' : COLORS.ink };
}

const kv = (rows: [string, string][]): Content => ({
  table: { widths: [150, '*'], body: rows.map(([k, v]) => [{ text: pdfText(k), color: COLORS.muted }, { text: pdfText(v) }] as TableCell[]) },
  layout: 'lightHorizontalLines',
  margin: [0, 0, 0, 6],
});

const bullets = (items: string[]): Content => (items.length ? { ul: items.map((x) => pdfText(x)), margin: [0, 0, 0, 6] } : { text: 'Nenhum.', color: COLORS.muted, margin: [0, 0, 0, 6] });

function chartBlock(c: ReportChart, meia = false): Content {
  const stack: Content[] = [{ text: pdfText(c.titulo || c.title), style: 'h3' }];
  if (c.titulo) stack.push({ text: pdfText(c.title), color: COLORS.muted, margin: [0, 0, 0, 3] });
  if (c.pergunta) stack.push({ text: pdfText(c.pergunta), italics: true, margin: [0, 0, 0, 3] });
  if (c.insight) stack.push({ text: [{ text: 'Destaque: ', bold: true }, pdfText(c.insight)], margin: [0, 2, 0, 3] });
  if (c.leitura?.length) stack.push({ ul: c.leitura.map((x) => pdfText(x)), margin: [0, 0, 0, 4] });
  if (c.heat) {
    const h = c.heat;
    const fs = h.cols.length > 12 ? 6.5 : 8;
    const head: TableCell[] = [{ text: '', fillColor: COLORS.head }, ...h.cols.map((x) => ({ text: pdfText(x), bold: true, fontSize: fs, alignment: 'center' as const, fillColor: COLORS.head }))];
    const body: TableCell[][] = h.rows.map((r, ri) => [
      { text: pdfText(r), bold: true, fontSize: fs, fillColor: COLORS.head },
      ...h.cells[ri]!.map((v): TableCell => {
        if (v == null || Number.isNaN(v)) return { text: '—', alignment: 'center', color: COLORS.muted, fontSize: fs };
        const col = heatColor(v, h.min, h.max);
        return { text: new Intl.NumberFormat('pt-BR').format(v), alignment: 'center', fontSize: fs, fillColor: col.fill, color: col.text };
      }),
    ]);
    stack.push({ table: { headerRows: 1, widths: ['auto', ...h.cols.map(() => '*')], body: [head, ...body] }, layout: { hLineColor: () => '#ffffff', vLineColor: () => '#ffffff' }, margin: [0, 2, 0, 2] });
    stack.push({ text: '— = sem dado (não é zero). Cor mais escura = valor maior.', fontSize: 8, color: COLORS.muted });
  } else if (c.images.length === 1) {
    stack.push({ image: c.images[0]!.dataUrl, fit: meia ? [250, 160] : c.metade ? [320, 200] : [515, c.images[0]!.alto ? 370 : 205], margin: [0, 2, 0, 2] });
  } else if (c.images.length > 1) {
    for (let i = 0; i < c.images.length; i += 3) {
      const row = c.images.slice(i, i + 3);
      stack.push({
        columns: row.map((im) => ({ stack: [{ text: pdfText(im.title ?? ''), fontSize: 8, bold: true }, { image: im.dataUrl, fit: [165, 105] }] })),
        columnGap: 8,
        margin: [0, 2, 0, 4],
      });
    }
  }
  for (const p of c.paragraphs) if (p) stack.push({ text: pdfText(p), fontSize: 8, color: COLORS.muted, margin: [0, 0, 0, 2] });
  if (c.note) stack.push({ text: pdfText(c.note), italics: true, color: COLORS.muted, fontSize: 8.5 });
  return { stack, unbreakable: c.images.length > 0 || !!c.heat, margin: [0, 0, 0, 10] };
}

/** Gráficos pequenos vão lado a lado; os de muitos itens ou de linha ocupam a largura toda. */
export function emPares(charts: ReportChart[]): ReportChart[][] {
  const out: ReportChart[][] = [];
  let aberto: ReportChart[] | null = null;
  for (const c of charts) {
    if (c.metade && aberto) {
      aberto.push(c);
      aberto = null;
      continue;
    }
    const linha = [c];
    out.push(linha);
    if (c.metade) aberto = linha;
  }
  return out;
}

const linhaDeGraficos = (l: ReportChart[]): Content => (l.length === 1 ? chartBlock(l[0]!) : { columns: l.map((c) => ({ width: '*', stack: [chartBlock(c, true)] })), columnGap: 15, unbreakable: true });

function capa(m: ReportModel): Content[] {
  const periodo = m.kpis.find(([k]) => k.startsWith('Período ('))?.[1];
  const registros = m.kpis.find(([k]) => k === 'Registros')?.[1];
  const linhas: [string, string][] = [['Arquivo', m.origin[0]?.[1] ?? ''], ...(periodo ? [['Período dos dados', periodo] as [string, string]] : []), ...(registros ? [['Registros', registros] as [string, string]] : []), ['Gerado em', m.generatedAt]];
  return [
    { text: 'Relatório de análise de dados', color: COLORS.accent, bold: true, fontSize: 12, margin: [0, 190, 0, 8] },
    { text: pdfText(m.title), fontSize: 28, bold: true, lineHeight: 1.1, margin: [0, 0, 0, 14] },
    { canvas: [{ type: 'line', x1: 0, y1: 0, x2: 90, y2: 0, lineWidth: 3, lineColor: COLORS.accent }], margin: [0, 0, 0, 20] },
    kv(linhas),
    { text: `Dashboard Universal ${pdfText(m.version)}`, color: COLORS.muted, margin: [0, 10, 0, 0], pageBreak: 'after' },
  ];
}

/** Resumo de uma página: os números principais e o que os gráficos mostraram. */
function resumo(m: ReportModel): Content[] {
  const n = m.kpis.filter(([k]) => k !== 'Colunas' && !k.startsWith('Período (')).slice(0, 6);
  const cel = ([k, v]: [string, string, string?]): TableCell => ({ stack: [{ text: pdfText(v), fontSize: 15, bold: true }, { text: pdfText(k), fontSize: 8.5, color: COLORS.muted }], fillColor: COLORS.head, margin: [8, 7, 8, 7] });
  const linhas: TableCell[][] = [];
  for (let i = 0; i < n.length; i += 3) linhas.push([0, 1, 2].map((j) => (n[i + j] ? cel(n[i + j]!) : { text: '' })));
  const achados = principaisAchados(m);
  return [
    { text: 'Resumo', style: 'h1' },
    ...(linhas.length ? [{ table: { widths: ['*', '*', '*'], body: linhas }, layout: { hLineWidth: () => 4, vLineWidth: () => 4, hLineColor: () => '#ffffff', vLineColor: () => '#ffffff' }, margin: [0, 4, 0, 6] } as Content] : []),
    ...(achados.length ? [{ text: 'Principais achados', style: 'h2', headlineLevel: 1 }, { ul: achados.map(pdfText), fontSize: 11, lineHeight: 1.3, margin: [0, 0, 0, 6] } as Content] : []),
  ];
}

function tabelaColunas(cols: FichaColuna[], onde: boolean): Content {
  const cel = (text: string, bold = false): TableCell => ({ text: pdfText(text), fontSize: 8, ...(bold ? { bold } : {}) });
  const cab = (text: string): TableCell => ({ text, bold: true, fillColor: COLORS.head, fontSize: 8 });
  return {
    table: {
      headerRows: 1,
      dontBreakRows: true,
      keepWithHeaderRows: 1,
      widths: onde ? [95, 62, '*', 160] : [120, 70, '*'],
      body: [['Coluna', 'O que é', 'Resumo', ...(onde ? ['Onde aparece'] : [])].map(cab), ...cols.map((c) => [cel(c.coluna, true), cel(c.papel), cel(c.resumo), ...(onde ? [cel(c.graficos.length ? `${c.graficos.slice(0, 3).join('; ')}${c.graficos.length > 3 ? ` e mais ${c.graficos.length - 3}` : ''}` : `Sem gráfico. ${c.motivo}`)] : [])])],
    },
    layout: 'lightHorizontalLines',
    margin: [0, 0, 0, 6],
  };
}

/** Monta a definição do documento PDF (pdfmake) a partir do modelo do relatório. */
export function buildPdfDoc(m: ReportModel): TDocumentDefinitions {
  const planos = m.charts.filter((c) => c.plano);
  const grupos = agrupar(m.charts.filter((c) => !c.plano));
  const guia = guiaDeLeitura(m.charts.filter((c) => !c.plano).map((c) => ({ ...c, comoLer: c.howTo, porQue: c.why })));
  let secao = grupos.length;
  const content: Content[] = [
    ...capa(m),
    ...resumo(m),
    { text: '1. Filtros, período e ajustes aplicados', style: 'h2', headlineLevel: 1, pageBreak: 'before' },
    bullets(m.adjustments),
    { text: '2. Indicadores', style: 'h2', headlineLevel: 1 },
    kv(m.kpis.map(([k, v, d]) => [k, d ? `${v} (${d})` : v])),
    { text: '3. Gráficos', style: 'h2', headlineLevel: 1 },
    ...grupos.flatMap((g, i): Content[] => {
      const [primeiro, ...resto] = emPares(g.charts).map(linhaDeGraficos);
      const cabeca: Content[] = [{ text: `3.${i + 1} ${g.titulo}`, style: 'grupo', headlineLevel: 1 }, ...(g.intro ? [{ text: g.intro, color: COLORS.muted, margin: [0, 0, 0, 4] as [number, number, number, number] }] : [])];
      // o título do grupo nunca fica sozinho no fim da página
      return [{ stack: [...cabeca, primeiro!], unbreakable: true }, ...resto];
    }),
    ...(planos.length ? [{ text: `3.${++secao} Sem variação`, style: 'grupo', headlineLevel: 1 }, { text: 'Nestes, todos os itens têm o mesmo valor: a frase já informa tudo.', color: COLORS.muted, margin: [0, 0, 0, 4] } as Content, bullets(planos.map((c) => `${c.title}: ${c.insight ?? ''}`))] : []),
    ...(guia.comoLer.length ? [{ text: `3.${++secao} Como ler estes gráficos`, style: 'grupo', headlineLevel: 1 }, kv(guia.comoLer), { text: 'Cuidados na leitura', bold: true, margin: [0, 4, 0, 3] } as Content, kv(guia.cuidados)] : []),
    ...(m.colunas?.length ? [
      // tabela curta fica inteira na página; a longa começa em página nova, para o cabeçalho não ficar sozinho
      { unbreakable: m.colunas.length <= 12, ...(m.colunas.length > 12 ? { pageBreak: 'before' as const } : {}), stack: [
      { text: `3.${++secao} Todas as colunas do arquivo`, style: 'grupo', headlineLevel: 1 } as Content,
      { text: 'Resumo de cada coluna e onde ela aparece. As que não têm gráfico trazem o motivo.', color: COLORS.muted, margin: [0, 0, 0, 4] as [number, number, number, number] } as Content,
      tabelaColunas(m.colunas, true)] } as Content,
    ] : []),
    ...(m.outras?.length ? [
      { text: `3.${++secao} Outras tabelas do mesmo arquivo`, style: 'grupo', headlineLevel: 1 } as Content,
      { text: 'Não estão nos gráficos acima. Para analisar uma delas, escolha a tabela no seletor do painel e gere o relatório de novo.', color: COLORS.muted, margin: [0, 0, 0, 4] as [number, number, number, number] } as Content,
      ...m.outras.flatMap((o): Content[] => [{ unbreakable: o.colunas.length <= 12, stack: [{ text: pdfText(`${o.titulo} (${o.linhas} linhas)`), style: 'h3' }, ...(o.colunas.length ? [tabelaColunas(o.colunas, false)] : [])] }]),
    ] : []),
    { text: '4. Critérios de cálculo', style: 'h2', headlineLevel: 1 },
    bullets(m.criteria),
    { text: '5. Limitações e avisos', style: 'h2', headlineLevel: 1 },
    bullets(m.limits),
    { text: '6. Como reproduzir', style: 'h2', headlineLevel: 1 },
    { text: pdfText(m.reproduce), margin: [0, 0, 0, 6] },
  ];
  if (m.sample && m.sample.rows.length) {
    content.push({ text: 'Anexo A. Amostra dos dados analisados', style: 'h2', headlineLevel: 1 }, {
      text: `Primeiras ${m.sample.rows.length} linhas (após filtros e ajustes), em até ${m.sample.columns.length} colunas.`,
      color: COLORS.muted,
      margin: [0, 0, 0, 4],
    }, {
      table: { headerRows: 1, widths: m.sample.columns.map(() => '*'), body: [m.sample.columns.map((c) => ({ text: pdfText(c), bold: true, fillColor: COLORS.head, fontSize: 8 })), ...m.sample.rows.map((r) => r.map((c) => ({ text: pdfText(c), fontSize: 8 })))] },
      layout: 'lightHorizontalLines',
    });
  }
  if (m.territory) {
    const tr = m.territory;
    content.push({ text: `Anexo B. ${tr.title}`, style: 'h2', headlineLevel: 1 }, bullets(tr.notes), {
      table: { headerRows: 1, widths: tr.columns.map(() => '*'), body: [tr.columns.map((c) => ({ text: pdfText(c), bold: true, fillColor: COLORS.head, fontSize: 8 })), ...tr.rows.map((r) => r.map((c) => ({ text: pdfText(c), fontSize: 8 })))] },
      layout: 'lightHorizontalLines',
    });
  }
  return {
    info: { title: pdfText(m.title), author: 'Dashboard Universal', subject: 'Relatório de análise de dados', creator: `Dashboard Universal ${m.version}` },
    pageSize: 'A4',
    // título de seção nunca fica sozinho no fim da página
    pageBreakBefore: (n, f) => !!n.headlineLevel && f.getFollowingNodesOnPage().length === 0,
    pageMargins: [40, 48, 40, 46],
    defaultStyle: { fontSize: 9.5, color: COLORS.ink, lineHeight: 1.15 },
    styles: {
      h1: { fontSize: 18, bold: true, margin: [0, 0, 0, 4] },
      h2: { fontSize: 12.5, bold: true, color: COLORS.accent, margin: [0, 12, 0, 5] },
      grupo: { fontSize: 11.5, bold: true, margin: [0, 8, 0, 3] },
      h3: { fontSize: 10.5, bold: true, margin: [0, 4, 0, 2] },
    },
    footer: (page: number, pages: number): Content => ({
      columns: [{ text: pdfText(`${m.title} · Dashboard Universal ${m.version}`), alignment: 'left' }, { text: `Página ${page} de ${pages}`, alignment: 'right' }],
      margin: [40, 14, 40, 0],
      fontSize: 8,
      color: COLORS.muted,
    }),
    content,
  };
}
