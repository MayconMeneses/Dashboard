import { toNumber } from '../profile.js';
import type { ChartSpec, ColProfile, Table } from '../types.js';
import { detectarPares } from '../geo/pares.js';
import { findRelations } from './quality.js';
import { aggFor, explainColumns, semanticProfile } from './semantic.js';
import { assinatura, colunasEquivalentes, complementos, emOrdem, escolherVariados, semRepeticao, variarFormas } from './curadoria.js';
import { completar } from './cobertura.js';
import { suggestTidy } from './tidy.js';
import { nascimento, passoDoTempo, textoDoPasso } from './passo.js';
import { colunasDeTempo, graficosDeColunasTempo } from './colunasTempo.js';

/** Sugere gráficos conforme os tipos de coluna; `level` 1 = enxuto … 3 = completo. */
export function suggestCharts(t: Table, prof: ColProfile[], level = 2): ChartSpec[] {
  if (t.noCharts) return [];
  if (t.tidy) return suggestTidy(t, level);
  const out: ChartSpec[] = [];
  const sem = semanticProfile(t, prof);
  const semOf = (name: string) => sem.find((s) => s.name === name);
  const labelOk = (p: ColProfile) => (p.type === 'category' || p.type === 'text' || p.type === 'id') && p.filled === t.rows.length && p.unique === t.rows.length;
  const labelCol = t.rows.length >= 2 && t.rows.length <= 40 ? (prof.find((p) => p.period && labelOk(p)) ?? (t.rows.length >= 3 ? prof.find(labelOk) : undefined)) : undefined;
  const period = !!labelCol?.period;
  const cats = prof.filter((p) => p.type === 'category' && p.unique >= 2 && p.unique < p.filled).sort((a, b) => a.unique - b.unique);
  // código numérico (CEP, CPF, IBGE…) não é medida: somar, tirar média ou fazer histograma dele não tem significado
  const nums = prof.filter((p) => (p.type === 'number' || p.type === 'integer') && p.unique > 1 && !['identifier', 'geo', 'text'].includes(semOf(p.name)?.role ?? ''));
  const dates = prof.filter((p) => p.type === 'date');
  const bools = prof.filter((p) => p.type === 'boolean');
  const lat = prof.find((p) => p.type === 'lat');
  const lon = prof.find((p) => p.type === 'lon');
  const how = (name: string) => (aggFor(semOf(name)) === 'mean' ? { agg: 'mean' as const, word: 'Média' } : { agg: 'sum' as const, word: 'Soma' });
  let n = 0;
  const id = (k: string) => `${k}-${n++}`;

  const pares = detectarPares(t.columns);
  if (!(lat && lon) && pares.length >= 2) out.push({ id: id('map'), kind: 'map', flow: true, title: `Mapa de fluxos: ${pares[0]!.nome} → ${pares[1]!.nome}`, description: `Uma linha reta de “${pares[0]!.nome}” a “${pares[1]!.nome}” em cada registro (não é o trajeto real); cor pela medida escolhida.`, score: 94 });
  if (lat && lon) out.push({ id: id('map'), kind: 'map', title: 'Mapa dos registros', description: `Cada ponto é um registro com coordenadas (${lat.filled} de ${t.rows.length}).`, score: 95 });

  for (const d of dates.slice(0, 2)) {
    const passo = passoDoTempo(t, d.name);
    const tx = textoDoPasso(passo);
    out.push({ id: id('line'), kind: 'line', x: d.name, agg: 'count', ...(passo ? { passo } : {}), title: `Registros ${tx.por} – ${d.name}`, description: `Quantidade de registros ${tx.cada}; ${tx.vazios}.`, score: 90 });
    const m = nums[0];
    if (m && level >= 3 && !nascimento(d.name)) out.push({ id: id('line'), kind: 'line', x: d.name, y: m.name, agg: how(m.name).agg, ...(passo ? { passo } : {}), title: `${m.name} ${tx.por}`, description: `${how(m.name).word} de “${m.name}” ${tx.cada}.`, score: 60 });
  }
  cats.slice(0, level === 1 ? 2 : level === 2 ? 4 : 6).forEach((c, i) => {
    out.push({ id: id('cat'), kind: 'pivot', style: 'hbar', x: c.name, agg: 'count', ...(c.period ? { period: true, keepOrder: true, chrono: true } : {}), title: `Registros por ${c.name}`, description: `Quantos registros há para cada valor de “${c.name}”${c.period ? ', em ordem de tempo' : ' (até 25 valores mais frequentes)'}.`, score: 85 - i * 5 });
  });
  for (const b of bools.slice(0, 2)) out.push({ id: id('bool'), kind: 'pivot', style: 'donut', x: b.name, agg: 'count', title: `${b.name}`, description: 'Distribuição Sim/Não.', score: 70 });
  if (labelCol) {
    nums.filter((m) => m.filled >= 2).slice(0, level === 1 ? 3 : level === 2 ? 6 : 10).forEach((m, i) => {
      out.push({ id: id('lab'), kind: 'bar', x: labelCol.name, y: m.name, agg: how(m.name).agg, keepOrder: true, ...(period ? { period } : {}), title: `${m.name} por ${labelCol.name}`, description: `Valor de “${m.name}” em cada linha de “${labelCol.name}”, na ordem do arquivo. Linha sem valor fica sem barra (não é zero).`, score: 88 - i });
    });
  }
  if (labelCol && period) periodCharts(t, prof, labelCol, nums, level, out, id);
  else if (labelCol) {
    // agrupa colunas de mesma ordem de grandeza para compará-las lado a lado
    const groups = new Map<string, ColProfile[]>();
    const antes = new Map<number, string[]>();
    for (const m of nums.filter((x) => x.filled >= 2 && (x.max ?? 0) > 0)) {
      // casos ao lado de porcentagem ou de taxa não é comparação: só entram juntas colunas do mesmo tipo de número
      const k = `${Math.floor(Math.log10(m.max!))}|${semOf(m.name)?.additive}|${semOf(m.name)?.unit === 'percent' || m.percent}`;
      groups.set(k, [...(groups.get(k) ?? []), m]);
      const ordem = Math.floor(Math.log10(m.max!));
      antes.set(ordem, [...(antes.get(ordem) ?? []), m.name]);
    }
    // a numeração dos gráficos segue a da 0.9.0, para o projeto salvo não esconder outro no lugar; grupo novo ganha identificador pelo conteúdo
    const numerados = new Map([...antes.values()].filter((g) => g.length >= 2).slice(0, level === 1 ? 1 : 3).map((g) => [g.slice(0, 4).join('|'), id('multi')]));
    [...groups.values()].filter((g) => g.length >= 2).slice(0, level === 1 ? 1 : 3).forEach((g, i) => {
      const cols = g.slice(0, 4);
      const nomes = cols.map((c) => c.name).join('|');
      out.push({ id: numerados.get(nomes) ?? `multi:${nomes}`, kind: 'multi', x: labelCol.name, series: cols.map((c) => c.name), keepOrder: true, title: `Comparativo: ${cols.map((c) => c.name).join(' × ')}`, description: `Colunas de ordem de grandeza parecida, lado a lado por “${labelCol.name}”. Linha sem valor fica sem barra (não é zero).`, score: 92 - i });
    });
  }
  if (t.rows.length >= 12) nums.slice(0, level === 1 ? 1 : level === 2 ? 3 : 5).forEach((m, i) => {
    out.push({ id: id('hist'), kind: 'hist', x: m.name, title: `Distribuição de ${m.name}`, description: `Quantos registros caem em cada faixa de “${m.name}”.`, score: 75 - i * 5 });
  });
  const eq = colunasEquivalentes(t, prof);
  // ano e mês têm gráfico de evolução próprio; com mais de 25 grupos (municípios, bairros) o gráfico mostra os maiores e diz quanto ficou de fora
  const grupos = cats.filter((c) => !c.period && !eq.has(c.name));
  const c0 = grupos.find((c) => c.unique <= 25) ?? grupos[0];
  // a comparação principal usa o total em dinheiro quando a primeira medida é o preço de uma unidade, que só tem média
  const principal = nums[0] && semOf(nums[0].name)?.unit === 'currency' && !semOf(nums[0].name)?.additive ? (nums.find((m) => semOf(m.name)?.additive && semOf(m.name)?.unit === 'currency') ?? nums[0]) : nums[0];
  if (c0 && principal && level >= 2) out.push({ id: id('catnum'), kind: 'hbar', x: c0.name, y: principal.name, agg: how(principal.name).agg, title: `${principal.name} por ${c0.name}`, description: `${how(principal.name).word} de “${principal.name}” para cada valor de “${c0.name}”.`, score: 80 });
  // taxa (%) que sai de duas colunas: o gráfico por categoria usa a taxa geral (soma ÷ soma), não a média das taxas das linhas
  if (c0 && level >= 2) {
    for (const r of findRelations(t, prof).filter((x) => x.bad.length === 0 && x.p !== nums[0]?.name && !semOf(x.p)?.additive).slice(0, 2)) {
      out.push({ id: id('taxa'), kind: 'hbar', x: c0.name, y: r.p, agg: 'ratio', ratio: { num: r.a, den: r.b }, title: `${r.p} por ${c0.name} (taxa geral)`, description: `Taxa geral de “${r.p}” para cada valor de “${c0.name}”: soma de “${r.a}” ÷ soma de “${r.b}” × 100 (não a média das taxas de cada linha, que dá o mesmo peso a linhas pequenas e grandes).`, score: 79 });
    }
  }
  const c1 = cats.find((c) => c.name !== c0?.name && c.unique <= 8);
  if (c0 && c1 && c0.unique <= 15 && level >= 3) {
    out.push({ id: id('stack'), kind: 'pivot', style: 'stacked', x: c0.name, seriesBy: c1.name, agg: 'count', title: `${c0.name} × ${c1.name}`, description: `Quantos registros há em cada combinação de “${c0.name}” e “${c1.name}”.`, score: 55 });
    if (c0.unique >= 4 && c1.unique >= 3) out.push({ id: id('heat'), kind: 'pivot', style: 'heatmap', lockStyle: true, x: c0.name, seriesBy: c1.name, agg: 'count', title: `Mapa de calor: ${c0.name} × ${c1.name}`, description: `Mesma contagem, em cores: quanto mais escura a célula, mais registros.`, score: 50 });
  }

  if (level >= 2) {
    const pair = bestCorrelation(t, nums.filter((c) => c.unique > 2));
    if (pair) out.push({ id: id('sc'), kind: 'scatter', x: pair.a, y: pair.b, title: `${pair.a} × ${pair.b}`, description: `Cada ponto é um registro. Correlação de Pearson ${pair.r.toFixed(2).replace('.', ',')} (${Math.abs(pair.r) >= 0.7 ? 'forte' : 'moderada'}); correlação não prova causa.`, score: 65 });
  }

  const inMulti = new Set(out.filter((c) => c.kind === 'multi').flatMap((c) => [...(c.series ?? []), ...(c.lineSeries ?? [])]));
  const final = level >= 3 ? out : out.filter((c) => !(c.id.startsWith('lab') && c.y && inMulti.has(c.y)));
  const limit = period ? (level === 1 ? 6 : level === 2 ? 18 : 26) : level === 1 ? 4 : level === 2 ? 9 : 15;
  // curadoria: completa as perguntas que faltam, tira o que só repetiria outro gráfico e só então aplica o limite
  // o que a sugestão básica já traz tem preferência: o id dela pode estar guardado em projetos salvos
  const jaTem = new Set(final.map((s) => assinatura(s, eq)));
  const novos = level >= 2 && !labelCol ? complementos(t, prof, sem, nums, eq).filter((s) => !jaTem.has(assinatura(s, eq))) : [];
  const todos = semRepeticao([...final, ...novos], eq);
  const escolhidos = labelCol ? todos.sort((a, b) => b.score - a.score).slice(0, limit) : escolherVariados(todos, limit, prof);
  // toda vaga livre vai primeiro para coluna que ainda não aparece em nenhum gráfico
  const extras = level === 1 ? 0 : (level === 2 ? 12 : 30) + limit - escolhidos.length;
  const cobertos = completar(escolhidos, todos, t, prof, sem, eq, extras, labelCol?.name);
  // o que a sugestão básica já mostrava continua no painel se houver espaço, mesmo que as perguntas novas ocupem as primeiras vagas
  if (level > 1 && !labelCol) {
    const basicos = semRepeticao(final, eq).sort((a, b) => b.score - a.score).slice(0, limit).filter((s) => todos.includes(s) && !cobertos.includes(s));
    cobertos.push(...basicos.slice(0, Math.max(0, limit + 12 - cobertos.length)));
  }
  // períodos escritos nas colunas: uma linha do tempo e um total por item no lugar de um gráfico para cada mês
  const tempo = colunasDeTempo(prof, sem);
  const usa = (s: ChartSpec) => [s.x, s.y, ...(s.series ?? []), ...(s.indicators ?? [])].some((c) => c != null && tempo.includes(c));
  const finais = labelCol ? cobertos : variarFormas(emOrdem(cobertos, prof), prof);
  return (tempo.length ? [...graficosDeColunasTempo(t, prof, sem, tempo), ...finais.filter((s) => !usa(s))] : finais).map((c) => ({ ...c, reasons: explainColumns([c.x, c.y, c.seriesBy, ...(c.series ?? [])], sem) }));
}

export function pearson(xs: number[], ys: number[]): number {
  const n = xs.length;
  const mx = xs.reduce((a, b) => a + b, 0) / n;
  const my = ys.reduce((a, b) => a + b, 0) / n;
  let sxy = 0;
  let sxx = 0;
  let syy = 0;
  for (let i = 0; i < n; i++) {
    sxy += (xs[i]! - mx) * (ys[i]! - my);
    sxx += (xs[i]! - mx) ** 2;
    syy += (ys[i]! - my) ** 2;
  }
  return sxx && syy ? sxy / Math.sqrt(sxx * syy) : 0;
}

/** Par de colunas numéricas com maior |correlação| (≥ 0,5), usando só linhas em que ambas têm valor. */
export function bestCorrelation(t: Table, nums: ColProfile[]): { a: string; b: string; r: number } | null {
  let best: { a: string; b: string; r: number } | null = null;
  const cols = nums.slice(0, 8);
  for (let i = 0; i < cols.length; i++) {
    for (let j = i + 1; j < cols.length; j++) {
      const xs: number[] = [];
      const ys: number[] = [];
      for (const r of t.rows) {
        const a = toNumber(r[cols[i]!.name] ?? null);
        const b = toNumber(r[cols[j]!.name] ?? null);
        if (a != null && b != null) {
          xs.push(a);
          ys.push(b);
        }
      }
      if (xs.length < 8) continue;
      const r = pearson(xs, ys);
      if (Math.abs(r) >= 0.5 && (!best || Math.abs(r) > Math.abs(best.r))) best = { a: cols[i]!.name, b: cols[j]!.name, r };
    }
  }
  return best;
}

/** O clique vira filtro só quando o rótulo é valor real da coluna; as faixas do histograma são calculadas e não existem nas linhas. */
export const clickFilters = (s: ChartSpec) => !!s.x && s.kind !== 'part' && s.kind !== 'profile' && s.kind !== 'change' && s.kind !== 'hist';

/**
 * Quadro com um período por linha (ex.: anos): colunas agrupadas por padrão, com linha de percentual por cima quando
 * há uma taxa que sai das colunas; roscas e colunas empilhadas para “parte do todo”; barras de variação; radar do perfil.
 */
export function periodCharts(t: Table, prof: ColProfile[], label: ColProfile, nums: ColProfile[], level: number, out: ChartSpec[], id: (k: string) => string) {
  const x = label.name;
  const usable = nums.filter((c) => c.filled >= 2 && (c.max ?? 0) > 0);
  const rels = findRelations(t, prof).filter((r) => r.bad.length === 0);
  const nCombo = level === 1 ? 2 : level === 2 ? 4 : 6;
  const used = new Set<string>();
  rels.slice(0, nCombo).forEach((r, i) => {
    used.add(r.p);
    used.add(r.a);
    used.add(r.b);
    out.push({
      id: id('combo'), kind: 'multi', x, series: [r.b, r.a], lineSeries: [r.p], keepOrder: true, period: true,
      title: `${r.b} e ${r.a}, com ${r.p} (linha)`,
      description: `Colunas: valores de cada “${x}”. Linha (eixo da direita, %): “${r.p}”, que é “${r.a}” ÷ “${r.b}” × 100.`,
      score: 95 - i,
    });
  });
  rels.slice(0, level === 1 ? 1 : 3).forEach((r, i) => {
    out.push({ id: id('partall'), kind: 'part', x, part: { whole: r.b, part: r.a, all: true }, keepOrder: true, period: true, style: 'stacked', lockStyle: true, title: `${r.a} dentro de ${r.b}, por ${x}`, description: `Cada coluna é o total de “${r.b}” dividido entre “${r.a}” e o restante.`, score: 89 - i });
    if (level >= 2) out.push({ id: id('part'), kind: 'part', x, part: { whole: r.b, part: r.a }, title: `${r.a} em relação a ${r.b}`, description: `Rosca de um ${x} (escolha no seletor): a fatia colorida é “${r.a}”; a outra é o restante de “${r.b}”.`, score: 81 - i });
  });
  const rest = usable.filter((c) => !used.has(c.name));
  const groups = new Map<string, ColProfile[]>();
  for (const m of rest) {
    const k = m.percent ? 'pct' : String(Math.floor(Math.log10(m.max!)));
    groups.set(k, [...(groups.get(k) ?? []), m]);
  }
  const chunks = [...groups.entries()].flatMap(([k, g]) => g.reduce<ColProfile[][]>((acc, c, i) => (i % 4 ? acc[acc.length - 1]!.push(c) : acc.push([c]), acc), []).map((cols) => ({ k, cols })));
  chunks.slice(0, level === 1 ? 1 : level === 2 ? 6 : 10).forEach(({ k, cols }, i) => {
    out.push({
      id: id('multi'), kind: 'multi', x, series: cols.map((c) => c.name), keepOrder: true, period: true,
      title: `${cols.map((c) => c.name).join(' × ')}${k === 'pct' ? ' (%)' : ''}`,
      description: `Colunas por “${x}”${k === 'pct' ? ', todas em percentual' : ', de ordem de grandeza parecida para dividir o mesmo eixo'}. Ponto sem valor fica sem coluna (não é zero).`,
      score: 91 - i,
    });
  });
  const varying = usable.filter((c) => c.unique > 1);
  if (level >= 2 && varying.length >= 3 && t.rows.length >= 2) out.push({ id: id('change'), kind: 'change', x, indicators: varying.map((c) => c.name), title: `O que mais mudou do primeiro ao último ${x} (%)`, description: 'Variação percentual de cada indicador entre o primeiro e o último período.', score: 90 });
  const radarCols = varying.filter((c) => !c.percent).slice(0, 8);
  if (level >= 2 && radarCols.length >= 3 && t.rows.length >= 2 && t.rows.length <= 6) out.push({ id: id('profile'), kind: 'profile', x, indicators: radarCols.map((c) => c.name), title: `Perfil dos indicadores por ${x}`, description: 'Radar: cada eixo é um indicador, em % do maior valor dele entre os períodos.', score: 83 });
}
