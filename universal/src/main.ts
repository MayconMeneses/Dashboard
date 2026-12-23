import { Chart, registerables } from 'chart.js';
import L from 'leaflet';
import 'leaflet/dist/leaflet.css';
import * as pdfjs from 'pdfjs-dist/legacy/build/pdf.mjs';
import PdfWorker from 'pdfjs-dist/legacy/build/pdf.worker.min.mjs?worker&inline';
import { parseFile } from './parse.js';
import { inferLocale, locale, profileTable, toNumber } from './profile.js';
import type { LocaleInfo } from './profile.js';
import { csvField } from './csv.js';
import { acceptAttr } from './formats.js';
import { printCharts, setChartMode } from './design/chartTheme.js';
import { PALETTE } from './design/palette.js';
import { $, download, el } from './app/dom.js';
import { mostrarCobertura } from './app/cobertura.js';
import { itemDeAviso, notasDeGrafia } from './app/avisos.js';
import { mostrarGuia, organizar } from './app/destaque.js';
import { fmtMetric, indicadoresProprios } from './app/metricas.js';
import { semanticProfile } from './analytics/semantic.js';
import { fmtNum } from './analytics/format.js';
import { comNomes, exibir, maiuscula, nomear, unidadeDoGrafico, unidades, valorDe } from './analytics/nomes.js';
import { columnInfo, filterNote } from './app/colsInfo.js';
import { filtrarPorRotulo } from './app/filtro.js';
import { filtrarPorTexto } from './app/busca.js';
import { explorerCard } from './app/explorer.js';
import { aplicarOrdem, comId, tornarReordenavel } from './app/ordem.js';
import type { PainelCtx } from './app/painelCtx.js';
import { initPainel, renderPainel } from './app/painelFiltros.js';
import { initBusca, renderChips, renderPeriodo, syncBusca } from './app/topo.js';
import { cellText, TYPE_NAMES } from './app/format.js';
import { escolherForma } from './analytics/forma.js';
import { mesesParciais } from './analytics/conclusao.js';
import { mesBr } from './analytics/insights.js';
import { conferirLegado } from './app/legado.js';
import { explicar, POR_QUE } from './analytics/explicacao.js';
import { explicarCartao } from './app/explicaCartao.js';
import { ligarMenuExportar } from './app/menuExportar.js';
import { initShell } from './app/shell.js';
import { clearPending, handleFiles, initImport, startFile } from './app/importFlow.js';
import { renderJoinPanel } from './app/joinPanel.js';
import { applyJoins, stripJoined } from './join/join.js';
import { registry } from './charts/builtin.js';
import { dataAlt } from './charts/dataAlt.js';
import type { ChartHost } from './charts/host.js';
import { buildReportModel, openReport } from './reports/screen.js';
import type { ReportContext } from './reports/screen.js';
import { currentMode, initTheme, setPrinting } from './design/theme.js';
import { compileFormula, evalAggregate, evalRow, FormulaError } from './formula.js';
import { addMetricColumns, applyRenames, migrateColumn, parseProject, serializeProject } from './project.js';
import type { Metric, ProjectState } from './project.js';
import { buildXlsx } from './xlsx.js';
import { applyMerges } from './similar.js';
import { filterByDate, pageOf, sortRows } from './tableview.js';
import type { SortDir } from './tableview.js';
import { toPercent, toPareto } from './shapes.js';
import { chartData, clickFilters, HOW_TO, HOWTO_SHAPE, insightFor, kpis, qualityAlerts, rateData, rateInsight, suggestCharts } from './suggest.js';
import type { ChartSpec, ColProfile, ColType, Dataset, JoinSpec, Table, Alert } from './types.js';

Chart.register(...registerables);
pdfjs.GlobalWorkerOptions.workerPort = new PdfWorker();
const PDF = { pdfjs: pdfjs as unknown as NonNullable<Parameters<typeof parseFile>[2]>['pdfjs'] };

let dataset: Dataset | null = null;
let table: Table | null = null;
let charts: Chart[] = [];
let maps: L.Map[] = [];
let removed = new Set<string>();
const rateChoice: Record<string, number> = {};
const styleChoice: Record<string, string> = {};
let forced: Record<string, ColType> = {};
let filters: Record<string, string> = {};
let merges: Record<string, Record<string, string>> = {};
let dateRange: { col?: string; from?: string; to?: string } = {};
let sortState: { col: string; dir: SortDir } | null = null;
let search = '';
let chartOrder: string[] = [];
let page = 1;
let pageSize = 50;
// padrão sem fundo: o mapa de fundo da Esri busca imagens na internet e revela a região consultada; só entra por escolha do usuário
let basemap: 'esri' | 'none' = 'none';
let locInfo: LocaleInfo | null = null;
let lastProf: ColProfile[] = [];
let lastKpiProf: ColProfile[] = [];
let lastSpecs: ChartSpec[] = [];
let renames: Record<string, string> = {};
let units: Record<string, string> = {};
let uni = { de: {} as Record<string, string>, criterios: [] as string[] };
let metrics: Metric[] = [];
/** configuração a reaplicar ao próximo arquivo (projeto aberto ou "Atualizar dados") */
let carry: { state: ProjectState; oldTable?: Table; label: string } | null = null;

let mergedFor: Table | null = null;
let mergedKey = '';
let mergedVal: Table | null = null;
/** tabela com campos renomeados, grafias unificadas e métricas por linha; o original nunca é alterado */
function mergedTable(): Table {
  const key = JSON.stringify([merges, renames, metrics]);
  if (mergedVal && mergedFor === table && key === mergedKey) return mergedVal;
  mergedFor = table;
  mergedKey = key;
  mergedVal = addMetricColumns(applyMerges(applyRenames(table!, renames), merges), metrics);
  return mergedVal;
}

const currentLoc = (): LocaleInfo | undefined => {
  const li = locInfo as LocaleInfo | null;
  return li ? { ...li, dateOrder: locale.dateOrder, numbers: locale.numbers } : undefined;
};

/** linhas após os filtros (clique nos gráficos e período) */
function view(): Table {
  const base = mergedTable();
  const keys = Object.keys(filters);
  const dated = !!dateRange.col && !!(dateRange.from || dateRange.to);
  if (!keys.length && !dated && !search.trim()) return base;
  let rows = base.rows;
  if (keys.length) rows = rows.filter((r) => keys.every((k) => String(r[k] ?? '') === filters[k]));
  if (dated) rows = filterByDate(rows, dateRange.col!, dateRange.from, dateRange.to);
  if (search.trim()) rows = filtrarPorTexto(rows, base.columns, search);
  return { ...base, rows };
}

const appCtx: PainelCtx = {
  filters: () => filters,
  setFilter: (c, v) => {
    const { [c]: _antigo, ...resto } = filters;
    void _antigo;
    filters = v == null ? resto : { ...resto, [c]: v };
    page = 1;
    render();
  },
  dateRange: () => dateRange,
  setDateRange: (r) => ((dateRange = r), (page = 1), render()),
  search: () => search,
  setSearch: (v) => ((search = v), (page = 1), render()),
  prof: () => lastProf,
  limparTudo: () => ((filters = {}), (dateRange = {}), (search = ''), (page = 1), render()),
};

function toggleFilter(col: string, value: string) {
  if (filters[col] === value) delete filters[col];
  else filters = { ...filters, [col]: value };
  page = 1;
  render();
}

function fail(m: string) {
  $('msg').textContent = m;
}

function reset() {
  charts.forEach((c) => c.destroy());
  maps.forEach((m) => m.remove());
  charts = [];
  maps = [];
}

/** O que os desenhos de gráfico extraídos (src/charts/) usam da tela. */
const host: ChartHost = {
  addChart: (c) => charts.push(c),
  addMap: (m) => maps.push(m),
  toggleFilter: (col, value) => toggleFilter(col, value),
};

/** Filtro por rótulo de gráfico: clique na barra ou botão da tabela de dados. */
const pickLabel = (spec: ChartSpec, rotulo: string) =>
  filtrarPorRotulo(spec, rotulo, {
    periodoDe: dateRange.from,
    aplicarPeriodo: (r) => ((dateRange = r), (page = 1), render()),
    alternarFiltro: toggleFilter,
  });

function drawChart(spec0: ChartSpec, t: Table): HTMLElement {
  let spec: ChartSpec = { ...spec0, unit: unidadeDoGrafico(spec0, uni.de) };
  const base = { titulo: spec0.title, colunas: t.columns, score: spec0.score };
  const nm = (c: string) => exibir(c, t.columns);
  const card = el('div', { className: 'chart' });
  const x = el('button', { className: 'x', type: 'button', title: 'Remover este gráfico', ariaLabel: 'Remover este gráfico' }, '✕');
  x.onclick = () => {
    removed.add(spec.id);
    render();
  };
  card.append(el('header', {}, el('h3', {}, spec.title), x), el('p', { className: 'desc' }, spec.description));

  const rc = { card, spec, t, host, forced, basemap, onBasemap: (b: 'esri' | 'none') => ((basemap = b), render()), rerender: render };
  const byKind = registry.forKind(spec.kind)?.(rc);
  if (byKind) return explicarCartao(byKind, explicar(spec, t, spec.kind), base, { porQue: spec.why ?? POR_QUE[spec.kind] ?? '', comoLer: spec.howTo ?? HOW_TO[spec.kind] ?? '' });
  let periodPick: HTMLElement | null = null;
  if (spec.kind === 'part' && spec.part && !spec.part.all && spec.x) {
    // rosca de um período: o usuário escolhe qual
    const labs = t.rows.filter((r) => r[spec.x!] != null).map((r) => String(r[spec.x!]));
    const cur = Math.min(labs.length - 1, rateChoice[spec.id] ?? labs.length - 1);
    spec = { ...spec, row: cur };
    const sel = el('select', { ariaLabel: `Escolher ${spec.x}` }, ...labs.map((l, i) => el('option', { value: String(i), selected: i === cur }, l)));
    sel.onchange = () => {
      rateChoice[spec0.id] = Number(sel.value);
      render();
    };
    periodPick = el('p', { className: 'rate-pick' }, `${spec.x}: `, sel);
  }
  const d = comNomes(spec, chartData(t, spec), t.columns);
  if (!d.labels.length) {
    card.append(el('p', {}, 'Sem dados suficientes para este gráfico.'));
    return card;
  }
  const rate = spec.rate ? rateData(t, spec, rateChoice[spec.id] ?? 0) : null;
  if (spec.rate && rate) {
    const sel = el('select', { ariaLabel: 'Definição de positividade' }, ...spec.rate.options.map((o, i) => el('option', { value: String(i), selected: i === (rateChoice[spec.id] ?? 0) }, o.label)));
    sel.onchange = () => {
      rateChoice[spec.id] = Number(sel.value);
      render();
    };
    card.append(el('p', { className: 'rate-pick' }, 'Positividade: ', sel, el('span', { className: 'muted' }, ' ' + rate.explain)));
  }
  // escolha do desenho: o sistema recomenda (regras em shapes.ts) e o usuário pode trocar por alternativas compatíveis
  const { shape, why, opcoes } = escolherForma(spec, d, styleChoice[spec.id]);
  if (opcoes.length > 1) {
    const sel = el('select', { ariaLabel: 'Tipo de gráfico' }, ...opcoes.map((o) => el('option', { value: o.style, selected: o.style === shape }, o.label + (o.recommended ? ' · recomendado' : ''))));
    sel.onchange = () => {
      styleChoice[spec.id] = sel.value;
      render();
    };
    card.append(el('p', { className: 'rate-pick' }, 'Tipo de gráfico: ', sel));
  }
  if (periodPick) card.append(periodPick);
  const insight = insightFor(spec, d, mesesParciais(spec, t)) + (rate ? ' ' + rateInsight(rate) : '');
  card.append(el('p', { className: 'insight' }, el('b', {}, 'Destaque: '), insight));
  const leitura = { porQue: why || POR_QUE[shape] || 'Escolhido pelo tipo dos dados.', comoLer: HOWTO_SHAPE[shape] ?? spec.howTo ?? HOW_TO[spec.kind] ?? '' };
  card.append(el('details', { className: 'howto' }, el('summary', {}, 'Sobre este gráfico'), el('p', {}, el('b', {}, 'Por que: '), leitura.porQue), ...(spec.reasons?.length ? [el('ul', {}, ...spec.reasons.map((r) => el('li', {}, r)))] : [])));
  explicarCartao(card, explicar(spec, t, shape, d), base, leitura);
  const byShape = registry.forShape(shape)?.({ ...rc, d });
  if (byShape) return byShape;

  const canvas = el('canvas', { role: 'img', ariaLabel: `${spec.title}. ${insight}` });
  card.append(el('div', { className: 'box' }, canvas));
  const vl = valorDe(spec, fmtNum);
  card.append(dataAlt(d.labels, d.datasets?.map((s) => ({ ...s, label: nm(s.label) })) ?? [{ label: spec.y ? nm(spec.y) : 'Registros', values: d.values }], spec.x && clickFilters(spec) ? (l) => pickLabel(spec, l) : undefined, (v, i) => (d.datasets?.[i]?.line ? fmtNum(v) : vl(v))));
  const donut = shape === 'donut';
  const horizontal = shape === 'hbar';
  const percent = shape === 'percent';
  const stacked = shape === 'stacked' || percent || shape === 'area';
  const isLine = shape === 'line' || shape === 'area';
  const radar = shape === 'radar';
  const pareto = shape === 'pareto';
  const des = percent ? toPercent(d) : d;
  const overlay = d.datasets?.find((s) => s.line);
  let labels = des.labels;
  let datasets: object[];
  const colorOf = (i: number) => PALETTE[i % PALETTE.length]!;
  if (pareto) {
    const p = toPareto(d);
    labels = p.labels;
    datasets = [
      { type: 'bar', label: spec.y ? nm(spec.y) : 'Registros', data: p.values, backgroundColor: PALETTE[0], order: 1 },
      { type: 'line', label: '% acumulado', data: p.cumulative, yAxisID: 'y1', borderColor: '#D55E00', backgroundColor: '#D55E00', borderWidth: 3, pointRadius: 3, tension: 0.15, order: -1 },
    ];
  } else if (des.datasets) {
    const sets = radar ? [...des.datasets].sort((x, y) => y.values.reduce((a, v) => a + (Number.isNaN(v) ? 0 : v), 0) - x.values.reduce((a, v) => a + (Number.isNaN(v) ? 0 : v), 0)).slice(0, 6) : des.datasets;
    datasets = sets.map((s, i) => (s.line ? { type: 'line', label: nm(s.label), data: s.values.map((v) => (Number.isNaN(v) ? null : v)), yAxisID: 'y1', borderColor: '#882255', backgroundColor: '#882255', borderWidth: 3, pointRadius: 5, tension: 0, spanGaps: false, order: -1 } : { label: nm(s.label), data: s.values.map((v) => (Number.isNaN(v) ? null : v)), backgroundColor: radar || shape === 'area' ? colorOf(i) + '55' : colorOf(i), borderColor: colorOf(i), tension: labels.length <= 24 ? 0 : 0.25, pointRadius: isLine || radar ? 4 : 0, borderWidth: isLine || radar ? 2 : 0, fill: shape === 'area' || radar, spanGaps: false }));
  } else {
    datasets = [{ label: spec.y ? nm(spec.y) : 'Registros', data: des.values.map((v) => (Number.isNaN(v) ? null : v)), backgroundColor: donut ? labels.map((_, i) => colorOf(i)) : shape === 'area' ? PALETTE[0] + '55' : PALETTE[0], borderColor: donut ? '#ffffff' : PALETTE[0], tension: 0.25, fill: shape === 'area', barThickness: horizontal ? 14 : undefined, spanGaps: false }];
  }
  if (rate) datasets.push({ type: 'line', label: rate.name, data: rate.values.map((v) => (Number.isNaN(v) ? null : v)), yAxisID: 'y1', borderColor: '#D55E00', backgroundColor: '#D55E00', borderWidth: 3, pointRadius: 4, tension: 0.2, spanGaps: false, order: -1 });
  // até 25 itens todos os nomes aparecem; barras deitadas ganham altura para isso
  const nomes = !isLine && labels.length <= 25 ? { autoSkip: false } : {};
  if (horizontal && labels.length > 12) canvas.parentElement!.style.height = `${labels.length * 20 + 40}px`;
  const type = radar ? 'radar' : isLine ? 'line' : donut ? 'doughnut' : 'bar';
  const fmt = (v: number, pct: boolean) => (pct ? `${new Intl.NumberFormat('pt-BR', { maximumFractionDigits: 1 }).format(v)}%` : vl(v));
  charts.push(
    new Chart(canvas, {
      type,
      data: { labels: labels.map(mesBr), datasets: datasets as never },
      options: {
        indexAxis: horizontal ? 'y' : 'x',
        responsive: true,
        maintainAspectRatio: false,
        onClick: (_e, els) => {
          const i = els[0]?.index;
          if (i != null && labels[i] != null) pickLabel(spec, labels[i]!);
        },
        onHover: (e, els) => {
          const c = e.native?.target as HTMLElement | null;
          if (c) c.style.cursor = els.length && clickFilters(spec) ? 'pointer' : 'default';
        },
        plugins: {
          legend: { display: donut || radar || !!d.datasets || pareto, position: 'bottom' },
          tooltip: {
            callbacks: {
              label: (c) => {
                const v = (horizontal ? c.parsed.x : radar ? (c.parsed as { r: number }).r : c.parsed.y) as number | null;
                const pct = (c.dataset as { yAxisID?: string }).yAxisID === 'y1' || percent || spec.kind === 'change' || spec.kind === 'profile';
                return `${c.dataset.label ?? ''}: ${v == null ? 'sem dado' : fmt(v, pct)}`;
              },
              afterLabel: (c) => {
                if (!percent || !d.datasets) return '';
                const raw = d.datasets[c.datasetIndex]?.values[c.dataIndex];
                return raw == null || Number.isNaN(raw) ? '' : `(${new Intl.NumberFormat('pt-BR').format(raw)} no total)`;
              },
            },
          },
        },
        scales: donut || radar ? (radar ? { r: { beginAtZero: true } } : {}) : { x: { stacked, ...(horizontal ? { beginAtZero: true } : { ticks: nomes }) }, y: { stacked, beginAtZero: true, ...(horizontal ? { ticks: nomes } : {}), ...(percent ? { max: 100, ticks: { callback: (v: string | number) => `${v}%` } } : {}) }, ...(rate || pareto || overlay ? { y1: { position: 'right', min: 0, ...(overlay ? {} : { max: 100 }), grid: { drawOnChartArea: false }, ticks: { callback: (v: string | number) => `${v}%` }, title: { display: true, text: pareto ? '% acumulado' : overlay ? overlay.label : 'Positividade (%)' } } } : {}) },
      },
    }),
  );
  return card;
}

function render() {
  if (!table) return;
  reset();
  const full = mergedTable();
  const t = view();
  const prof = profileTable(full, forced);
  lastProf = prof;
  uni = unidades(full, prof, semanticProfile(full, prof, forced), units);
  $('ttl').textContent = full.title ?? full.name;
  $('ctx').textContent = full.context ?? '';
  const alerts = [...qualityAlerts(full, prof, currentLoc()), ...uni.criterios.map((text): Alert => ({ level: 'info', text }))];
  renderChips(appCtx);
  const notas = notasDeGrafia(merges, (m) => ((merges = m), render()));
  $('alerts').replaceChildren(...notas, ...alerts.map((a) => itemDeAviso(a, merges, (m) => ((merges = m), render()))));
  ($('alertsBox') as HTMLElement).hidden = !alerts.length && !notas.length;
  renderPeriodo(prof, appCtx);
  const metricKpis = indicadoresProprios(metrics, full.columns, t);
  // tipos vêm da tabela inteira; soma, média e período acompanham as linhas filtradas
  lastKpiProf = t.rows.length === full.rows.length ? prof : profileTable(t, Object.fromEntries(prof.map((p) => [p.name, p.type])));
  const note = Object.keys(filters).length ? filterNote(prof, lastKpiProf) : null;
  $('chips').querySelector('.filter-note')?.remove();
  if (note) $('chips').append(note);
  $('kpis').replaceChildren(...[...kpis(t, lastKpiProf, uni.de), ...metricKpis].map((k) => el('div', { className: 'kpi', title: k.hint ?? '' }, el('b', {}, k.value), el('span', {}, maiuscula(nomear(k.label, t.columns, true))))));
  renderMetrics(full, t);
  renderTools();
  const specs = suggestCharts(full, prof, Number(($('level') as HTMLSelectElement).value)).filter((s) => !removed.has(s.id));
  lastSpecs = specs;
  mostrarCobertura(full, prof, specs, dataset, table);
  const cartoes = full.noCharts ? [] : organizar(aplicarOrdem(specs, chartOrder).map((s) => comId(drawChart(s, t), s.id)), chartOrder.length > 0);
  $('charts').replaceChildren(...(full.noCharts ? [el('div', { className: 'card' }, el('p', {}, 'Sem gráficos: este documento não tem tabelas com colunas alinhadas, só texto. O texto extraído está na tabela abaixo; para gráficos, use o arquivo original em Excel ou CSV.'))] : [...cartoes, ...[explorerCard(full, prof, forced, (s) => drawChart(s, t), render)].filter((c): c is HTMLElement => c != null)]));
  mostrarGuia(cartoes);
  tornarReordenavel($('charts'), (nova) => ((chartOrder = nova), render()));
  renderTable();
  renderPainel(appCtx);
  syncBusca(appCtx);
  const th = ['Coluna (pode renomear)', 'Unidade', 'Tipo (pode corrigir)', 'Preenchidas', 'Vazias', 'Valores distintos', 'Valores inválidos', 'Papel e origem'];
  const info = columnInfo(full, prof, { renames, forced, units, merges, metrics });
  $('cols').replaceChildren(
    el('thead', {}, el('tr', {}, ...th.map((h) => el('th', {}, h)))),
    el(
      'tbody',
      {},
      ...prof.map((p) => {
        const sel = el('select', { ariaLabel: `Tipo da coluna ${p.name}` }, ...Object.entries(TYPE_NAMES).map(([v, n]) => el('option', { value: v, selected: v === p.type }, n)));
        sel.onchange = () => {
          forced = { ...forced, [p.name]: sel.value as ColType };
          removed = new Set();
          render();
        };
        const isMetric = metrics.some((mt) => mt.name === p.name || `${mt.name} (métrica)` === p.name);
        const nameIn = el('input', { type: 'text', value: p.name, ariaLabel: `Nome da coluna ${p.name}`, disabled: isMetric, className: 'cell-in' });
        // re-renderiza depois do evento: trocar o campo com foco dentro do próprio handler dispara blur no nó removido
        nameIn.onchange = () => setTimeout(() => renameColumn(p.name, nameIn.value), 0);
        const unitIn = el('input', { type: 'text', value: uni.de[p.name] ?? '', placeholder: '—', ariaLabel: `Unidade da coluna ${p.name}`, className: 'cell-in short' });
        unitIn.onchange = () => {
          units = { ...units, [p.name]: unitIn.value.trim() }; // vazio vale: tira a unidade que o sistema deduziu
          setTimeout(render, 0);
        };
        return el('tr', {}, el('td', {}, nameIn), el('td', {}, unitIn), el('td', {}, sel), el('td', {}, String(p.filled)), el('td', {}, String(p.missing)), el('td', {}, String(p.unique)), el('td', {}, p.invalidCount ? `${p.invalidCount} (ex.: linha ${p.invalid![0]!.row}: “${p.invalid![0]!.value}”)` : '—'), info.get(p.name) ?? el('td', {}));
      }),
    ),
  );
}

const unitOf = (c: string) => units[c] ?? (lastProf.find((p) => p.name === c)?.percent ? '%' : undefined);
const withUnit = (c: string) => (unitOf(c) ? `${c} (${unitOf(c)})` : c);

/** Renomeia um campo e leva junto filtros, tipos, junções, período e fórmulas que o citam. */
function renameColumn(cur: string, next: string) {
  const name = next.trim();
  if (!name || name === cur) return;
  const exists = mergedTable().columns.includes(name);
  if (exists) {
    fail(`Já existe uma coluna chamada “${name}”. Escolha outro nome.`);
    render();
    return;
  }
  const orig = Object.keys(renames).find((k) => renames[k] === cur) ?? cur;
  if (name === orig) delete renames[orig];
  else renames = { ...renames, [orig]: name };
  const s = migrateColumn({ forced, filters, merges, units, dateRange, metrics }, cur, name);
  forced = (s.forced ?? {}) as Record<string, ColType>;
  filters = s.filters ?? {};
  merges = s.merges ?? {};
  units = s.units ?? {};
  dateRange = s.dateRange ?? {};
  metrics = s.metrics ?? [];
  if (sortState?.col === cur) sortState = { ...sortState, col: name };
  $('msg').textContent = '';
  render();
}

function renderMetrics(full: Table, t: Table) {
  const box = $('metricsBox');
  const cols = full.columns;
  const list = el('div', {});
  for (const mt of metrics) {
    let res = '';
    try {
      const c = compileFormula(mt.formula, cols.filter((x) => !metrics.some((o) => o.name === x) || true));
      res = c.aggregate ? `Indicador: ${fmtMetric(evalAggregate(c, t.rows), mt.unit)}` : `Coluna criada em todas as linhas (ex.: ${fmtMetric(t.rows[0] ? evalRow(c, t.rows[0]) : null, mt.unit)})`;
    } catch (e) {
      res = `Fórmula com problema: ${e instanceof Error ? e.message : ''}`;
    }
    const rm = el('button', { type: 'button', className: 'mini' }, 'Remover');
    rm.onclick = () => ((metrics = metrics.filter((o) => o.id !== mt.id)), render());
    list.append(el('div', { className: 'metric-row' }, el('b', {}, mt.name + (mt.unit ? ` (${mt.unit})` : '')), el('code', {}, mt.formula), el('span', { className: 'muted' }, ' → ' + res), rm));
  }
  const name = el('input', { type: 'text', placeholder: 'Ex.: Taxa por 100 mil', ariaLabel: 'Nome da métrica', maxLength: 60 });
  const unit = el('input', { type: 'text', placeholder: 'unidade (opcional)', ariaLabel: 'Unidade da métrica', maxLength: 20, className: 'short' });
  const formula = el('input', { type: 'text', placeholder: 'Ex.: [Notificados] / [População] * 100000', ariaLabel: 'Fórmula da métrica', className: 'wide' });
  const msg = el('p', { className: 'muted', role: 'status' });
  const chips = el('div', { className: 'chips-cols' }, ...cols.slice(0, 24).map((c) => {
    const b = el('button', { type: 'button', className: 'mini' }, `[${c}]`);
    b.onclick = () => ((formula.value += `[${c}]`), formula.focus());
    return b;
  }));
  const test = el('button', { type: 'button' }, 'Testar');
  const add = el('button', { type: 'button', className: 'primary' }, 'Adicionar métrica');
  const check = (): { ok: boolean; text: string } => {
    try {
      const c = compileFormula(formula.value, cols);
      return { ok: true, text: c.aggregate ? `Vale ${fmtMetric(evalAggregate(c, t.rows), unit.value.trim())} com os filtros atuais (um indicador).` : `Vale ${fmtMetric(t.rows[0] ? evalRow(c, t.rows[0]) : null, unit.value.trim())} na primeira linha (cria uma coluna nova).` };
    } catch (e) {
      return { ok: false, text: e instanceof FormulaError ? e.message : 'Fórmula inválida.' };
    }
  };
  test.onclick = () => (msg.textContent = check().text);
  add.onclick = () => {
    if (!name.value.trim()) {
      msg.textContent = 'Dê um nome à métrica.';
      return;
    }
    const r = check();
    msg.textContent = r.text;
    if (!r.ok) return;
    metrics = [...metrics, { id: `m${Date.now().toString(36)}`, name: name.value.trim(), unit: unit.value.trim() || undefined, formula: formula.value.trim() }];
    render();
  };
  box.replaceChildren(
    el('h2', {}, 'Métricas próprias'),
    el('p', { className: 'muted' }, 'Crie contas com as colunas: números, [Coluna], + − × ÷, ( ), ABS, ROUND. Com SUM, AVG, MIN, MAX, COUNT, SUMIF([soma],[coluna],"valor") e COUNTIF([coluna],"valor") vira um indicador único (respeita os filtros); sem elas vira uma coluna nova. Vazio ou divisão por zero dá “sem dado”, nunca zero.'),
    list,
    el('div', { className: 'metric-form' }, name, unit, formula, test, add),
    el('p', { className: 'muted small' }, 'Clique para inserir uma coluna: '),
    chips,
    msg,
  );
}

function renderTools() {
  const restore = $('btnRestore') as HTMLButtonElement;
  restore.hidden = removed.size === 0;
  restore.textContent = `Restaurar ${removed.size} gráfico(s) removido(s)`;
}

function baseName() {
  return (dataset?.fileName ?? 'painel').replace(/\.[^.]+$/, '').replace(/[\\/:*?"<>|]+/g, '-');
}

function saveProject() {
  if (!dataset || !table) return;
  const info = dataset.info;
  const txt = serializeProject({
    salvoEm: new Date().toISOString(),
    painel: __APP_VERSION__,
    origem: { arquivo: dataset.fileName, sha256: info?.sha256, formato: info?.format, tabela: table.title ?? table.name },
    leitura: { encoding: info?.encoding, delimiter: info?.delimiter },
    estado: captureState(),
  });
  download(`${baseName()}.projeto.json`, 'application/json', txt);
}

async function openProject(f: File) {
  try {
    const p = parseProject(await f.text());
    carry = { state: p.estado, label: `Projeto “${p.origem.arquivo || f.name}” (salvo em ${p.salvoEm ? new Date(p.salvoEm).toLocaleString('pt-BR') : 'data desconhecida'}, painel ${p.painel || '?'})${p.migrado ? ' ' + p.migrado.join(' ') : ''}` };
    reset();
    clearPending();
    $('preview').hidden = true;
    $('app').hidden = true;
    $('actions').hidden = true;
    $('drop').hidden = false;
    $('note').textContent = `Projeto aberto: ${carry.label}. Agora escolha o arquivo de dados — pode ser o mesmo ou uma versão atualizada; os filtros e ajustes serão reaplicados.`;
    $('msg').textContent = '';
  } catch (e) {
    fail(e instanceof Error ? e.message : 'Não foi possível abrir o projeto.');
  }
}

function updateData() {
  if (!dataset || !table) return;
  carry = { state: captureState(), oldTable: table, label: `Arquivo anterior “${dataset.fileName}”` };
  ($('file') as HTMLInputElement).value = '';
  ($('file') as HTMLInputElement).click();
}

function downloadExcel() {
  if (!dataset || !table) return;
  const t = view();
  const types = Object.fromEntries(lastProf.map((p) => [p.name, p.type]));
  const isNum = (c: string) => types[c] === 'number' || types[c] === 'integer';
  const rows = t.rows.map((r) => t.columns.map((c) => (isNum(c) && r[c] != null ? (toNumber(r[c]) ?? String(r[c])) : r[c] instanceof Date ? r[c] : (r[c] as string | number | null))));
  const model = buildReportModel(reportContext()!);
  const info: [string, string][] = [...model.origin, ...model.records, ...model.adjustments.map((a, i) => [`Ajuste ${i + 1}`, a] as [string, string]), ...model.kpis.map(([k, v]) => [`Indicador: ${k}`, v] as [string, string]), ['Gerado em', model.generatedAt]];
  const bytes = buildXlsx([
    { name: 'Dados', columns: t.columns.map(withUnit), rows },
    { name: 'Origem e ajustes', columns: ['Campo', 'Valor'], rows: info },
  ]);
  download(`${baseName()}.xlsx`, 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet', bytes);
}

function renderTable() {
  if (!table) return;
  const base = mergedTable();
  const tv = view();
  const needle = ($('q') as HTMLInputElement).value.trim().toLowerCase();
  let rows = needle ? tv.rows.filter((r) => base.columns.some((c) => String(r[c] ?? '').toLowerCase().includes(needle))) : tv.rows;
  const types = Object.fromEntries(lastProf.map((p) => [p.name, p.type]));
  if (sortState && base.columns.includes(sortState.col)) rows = sortRows(rows, sortState.col, sortState.dir, types[sortState.col] as ColType | undefined);
  const pg = pageOf(rows, page, pageSize);
  page = pg.page;
  const heads = base.columns.map((c) => {
    const th = el('th', {});
    const active = sortState?.col === c;
    th.setAttribute('aria-sort', active ? (sortState!.dir === 'asc' ? 'ascending' : 'descending') : 'none');
    const b = el('button', { type: 'button', className: 'sortbtn', title: 'Clique para ordenar' }, withUnit(c) + (active ? (sortState!.dir === 'asc' ? ' ▲' : ' ▼') : ''));
    b.onclick = () => {
      sortState = !active ? { col: c, dir: 'asc' } : sortState!.dir === 'asc' ? { col: c, dir: 'desc' } : null;
      renderTable();
    };
    th.append(b);
    return th;
  });
  $('tbl').replaceChildren(el('thead', {}, el('tr', {}, ...heads)), el('tbody', {}, ...pg.items.map((r) => el('tr', {}, ...base.columns.map((c) => el('td', {}, cellText(r[c])))))));
  $('tinfo').textContent = `Mostrando ${pg.from}–${pg.to} de ${rows.length} linha(s)${rows.length !== base.rows.length ? ` (filtradas de ${base.rows.length})` : ''}. “—” significa sem dado (não é zero).`;
  const prev = el('button', { type: 'button', disabled: pg.page <= 1 }, '‹ Anterior');
  const next = el('button', { type: 'button', disabled: pg.page >= pg.pages }, 'Próxima ›');
  prev.onclick = () => ((page = pg.page - 1), renderTable());
  next.onclick = () => ((page = pg.page + 1), renderTable());
  const sz = el('select', { ariaLabel: 'Linhas por página' }, ...[25, 50, 100, 500].map((n) => el('option', { value: String(n), selected: n === pageSize }, `${n} por página`)));
  sz.onchange = () => ((pageSize = Number(sz.value)), (page = 1), renderTable());
  $('pager').replaceChildren(prev, el('span', {}, ` Página ${pg.page} de ${pg.pages} `), next, ' ', sz);
}

type SharedState = ProjectState;

function load(ds0: Dataset, st0: SharedState = {}) {
  let st = st0;
  // as relações são receitas: refaz sobre as tabelas de origem (as da própria st, ou as que já estavam no conjunto)
  const src = stripJoined(ds0);
  const jr = applyJoins(src.ds, st.joins ?? src.joins);
  const ds = jr.ds;
  dataset = ds;
  if (st.locale) Object.assign(locale, st.locale);
  const alvo = ds.tables[st.tableIndex ?? 0] ?? ds.tables[0]!;
  const leg = conferirLegado(st, alvo, st.porPosicao ? profileTable(alvo) : []);
  st = leg.estado;
  clearPending();
  $('preview').hidden = true;
  removed = new Set(st.removed ?? []);
  forced = st.forced ?? {};
  filters = st.filters ?? {};
  merges = st.merges ?? {};
  dateRange = st.dateRange ?? {};
  basemap = st.basemap ?? 'none';
  pageSize = st.pageSize ?? 50;
  search = st.search ?? '';
  chartOrder = st.chartOrder ?? [];
  renames = st.renames ?? {};
  units = st.units ?? {};
  metrics = st.metrics ?? [];
  sortState = null;
  page = 1;
  locInfo = inferLocale(ds.tables);
  if (st.locale) {
    locale.dateOrder = st.locale.dateOrder;
    locale.numbers = st.locale.numbers;
  }
  Object.assign(styleChoice, st.styleChoice ?? {});
  Object.assign(rateChoice, st.rateChoice ?? {});
  if (st.level) ($('level') as HTMLSelectElement).value = st.level;
  $('msg').textContent = [...jr.dropped, leg.aviso].filter(Boolean).join(' ');
  const sel = $('tableSel') as HTMLSelectElement;
  sel.replaceChildren(...ds.tables.map((t, i) => el('option', { value: String(i) }, `${t.title ?? t.name} (${t.rows.length})`)));
  sel.hidden = ds.tables.length < 2;
  table = ds.tables[st.tableIndex ?? 0] ?? ds.tables[0]!;
  sel.value = String(ds.tables.indexOf(table));
  document.title = `Dashboard – ${ds.fileName}`;
  $('drop').hidden = true;
  $('app').hidden = false;
  $('actions').hidden = false;
  renderJoinPanel({ dataset: () => dataset, confirm: confirmJoin });
  render();
}

/** Relação confirmada na tela: guarda a receita junto das demais e abre a tabela nova. */
function confirmJoin(spec: JoinSpec) {
  if (!dataset) return;
  load(dataset, { ...captureState(), joins: [...stripJoined(dataset).joins, spec], tableIndex: dataset.tables.length });
}

const csvCell = (v: unknown) => csvField(v);

function captureState(): SharedState {
  return { level: ($('level') as HTMLSelectElement).value, tableIndex: dataset && table ? dataset.tables.indexOf(table) : 0, forced, filters, removed: [...removed], styleChoice: { ...styleChoice }, rateChoice: { ...rateChoice }, merges, locale: { dateOrder: locale.dateOrder, numbers: locale.numbers }, dateRange, basemap, pageSize, renames, units, metrics, joins: dataset ? stripJoined(dataset).joins : [], search, chartOrder };
}

/** Gera um único .html com o painel e os dados embutidos, abrindo igual ao que está na tela. */
function exportHtml(opts: { title: string; fileName: string; readonly: boolean }) {
  if (!dataset) return;
  const payload = JSON.stringify({ dataset: stripJoined(dataset).ds, state: captureState(), readonly: opts.readonly, title: opts.title }).replace(/</g, '\\u003c');
  const clone = document.documentElement.cloneNode(true) as HTMLElement;
  clone.querySelector('#snapshot')?.remove();
  // volta ao estado inicial: o painel recompõe tudo a partir dos dados embutidos
  for (const id of ['kpis', 'charts', 'chips', 'alerts', 'tbl', 'cols', 'ttl', 'ctx', 'tinfo', 'msg', 'metricsBox', 'note']) clone.querySelector('#' + id)?.replaceChildren();
  clone.querySelector('#app')?.setAttribute('hidden', '');
  clone.querySelector('#actions')?.setAttribute('hidden', '');
  clone.querySelector('#drop')?.removeAttribute('hidden');
  clone.querySelector('title')!.textContent = opts.title;
  clone.querySelector('body')?.classList.remove('shared');
  const s = el('script', { id: 'snapshot', type: 'application/json' });
  s.textContent = payload;
  clone.querySelector('body')!.append(s);
  const name = opts.fileName.replace(/[\\/:*?"<>|]+/g, '-').replace(/\.html?$/i, '') || 'painel';
  download(`${name}.html`, 'text/html', '<!doctype html>\n' + clone.outerHTML.replace(/<canvas[^>]*><\/canvas>/g, ''));
}

/** Estado atual do painel, entregue ao módulo de relatório. */
function reportContext(): ReportContext | null {
  if (!dataset || !table) return null;
  return {
    dataset,
    table,
    full: mergedTable(),
    view: view(),
    charts,
    maps,
    specs: lastSpecs,
    prof: lastProf,
    kpiProf: lastKpiProf,
    loc: currentLoc(),
    unidades: uni,
    state: { filters, dateRange, merges, forced, removed: [...removed], renames, units, metrics, locale: { dateOrder: locale.dateOrder, numbers: locale.numbers } },
  };
}

function openShareDialog() {
  if (!dataset || !table) return;
  const dlg = $('shareDlg') as HTMLDialogElement;
  const title = $('shTitle') as HTMLInputElement;
  const file = $('shFile') as HTMLInputElement;
  title.value = table.title ?? dataset.fileName.replace(/\.[^.]+$/, '');
  file.value = `painel-${dataset.fileName.replace(/\.[^.]+$/, '')}`;
  dlg.showModal();
}

function init() {
  initBusca(appCtx);
  initPainel(appCtx);
  initImport({
    load,
    fail,
    currentLoc,
    takeCarry: () => {
      const c = carry;
      carry = null;
      return c;
    },
    setLocInfo: (li) => {
      locInfo = li;
    },
    parseDefaults: PDF,
  });
  initTheme((m) => {
    setChartMode(m);
    if (table) render();
  });
  initShell();
  const drop = $('drop');
  const file = $<HTMLInputElement>('file');
  drop.onclick = () => file.click();
  drop.onkeydown = (e) => (e.key === 'Enter' || e.key === ' ') && (e.preventDefault(), file.click());
  file.onchange = () => file.files?.length && void handleFiles([...file.files]);
  file.multiple = true;
  file.accept = acceptAttr();
  drop.ondragover = (e) => (e.preventDefault(), drop.classList.add('over'));
  drop.ondragleave = () => drop.classList.remove('over');
  drop.ondrop = (e) => {
    e.preventDefault();
    drop.classList.remove('over');
    if (e.dataTransfer?.files.length) void handleFiles([...e.dataTransfer.files]);
  };
  $('level').onchange = () => render();
  $('tableSel').onchange = () => {
    table = dataset!.tables[Number(($('tableSel') as HTMLSelectElement).value)]!;
    removed = new Set();
    forced = {};
    filters = {};
    merges = {};
    renames = {};
    units = {};
    metrics = [];
    dateRange = {};
    sortState = null;
    page = 1;
    render();
  };
  $('q').oninput = () => ((page = 1), renderTable());
  $('btnNew').onclick = () => {
    reset();
    clearPending();
    $('preview').hidden = true;
    file.value = '';
    $('drop').hidden = false;
    $('app').hidden = true;
    $('actions').hidden = true;
  };
  $('btnHtml').onclick = openShareDialog;
  $('shCancel').onclick = () => ($('shareDlg') as HTMLDialogElement).close();
  $('shGo').onclick = () => {
    exportHtml({ title: ($('shTitle') as HTMLInputElement).value.trim() || 'Painel', fileName: ($('shFile') as HTMLInputElement).value.trim(), readonly: ($('shRead') as HTMLInputElement).checked });
    ($('shareDlg') as HTMLDialogElement).close();
  };
  $('btnPrint').onclick = () => window.print();
  ligarMenuExportar();
  $('btnRestore').onclick = () => ((removed = new Set()), render());
  $('btnSaveProj').onclick = saveProject;
  const pf = $<HTMLInputElement>('projFile');
  const askProj = () => ((pf.value = ''), pf.click());
  $('btnOpenProj').onclick = askProj;
  $('btnOpenProj2').onclick = (e) => (e.stopPropagation(), askProj());
  pf.onclick = (e) => e.stopPropagation();
  pf.onchange = () => pf.files?.[0] && void openProject(pf.files[0]);
  $('btnUpdate').onclick = updateData;
  $('btnXlsx').onclick = downloadExcel;
  $('btnReport').onclick = () => {
    const ctx = reportContext();
    if (ctx) void openReport(ctx, fail);
  };
  window.addEventListener('beforeprint', () => {
    setPrinting(true);
    printCharts(charts, true, 'light');
    maps.forEach((mp) => mp.invalidateSize());
  });
  window.addEventListener('afterprint', () => {
    setPrinting(false);
    printCharts(charts, false, currentMode());
  });
  $('btnCsv').onclick = () => table && download(`${table.name}.csv`, 'text/csv;charset=utf-8', '﻿' + [table.columns.map(csvCell).join(';'), ...view().rows.map((r) => table!.columns.map((c) => csvCell(r[c])).join(';'))].join('\n'));

  const snap = document.getElementById('snapshot');
  if (snap?.textContent) {
    try {
      const raw = JSON.parse(snap.textContent) as { dataset?: Dataset; state?: SharedState; readonly?: boolean; title?: string } & Dataset;
      // formato novo: { dataset, state, readonly, title }; formato antigo: o próprio dataset
      const ds = raw.dataset ?? raw;
      if (raw.readonly) document.body.classList.add('shared');
      // datas voltam como texto ISO após a serialização; o perfil as reconhece
      load(ds, raw.state ?? {});
      if (raw.title) document.title = raw.title;
    } catch {
      fail('Os dados embutidos neste arquivo estão corrompidos.');
    }
  }
}
init();

// ponte usada pelo aplicativo de desktop (Electron) para abrir arquivos pelo menu ou pelo Windows
(window as unknown as { __abrirArquivo: (name: string, b64: string) => Promise<void> }).__abrirArquivo = async (name, b64) => {
  try {
    const bin = atob(b64);
    const bytes = Uint8Array.from(bin, (c) => c.charCodeAt(0));
    await startFile(name, bytes);
  } catch (e) {
    fail(e instanceof Error ? e.message : 'Não foi possível ler o arquivo.');
  }
};
