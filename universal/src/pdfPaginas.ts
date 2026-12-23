import { toNumber } from './profile.js';

const cheias = (r: string[]) => r.filter((c) => c.trim() !== '');
const texto = (r: string[]) => cheias(r).join(' ').replace(/\s+/g, ' ').trim();
/** “Página 2 de 5”, “pág. 2”, “2/5” ou só “2”; número de quatro algarismos pode ser ano e fica */
const numeroDePagina = (r: string[]) => /^(p[áa]g(ina|\.)?\s*\d+(\s*(de|\/)\s*\d+)?|\d{1,3}\s*(de|\/)\s*\d{1,3}|\d{1,3})$/i.test(texto(r));
const cabecalho = (r: string[]) => cheias(r).length >= 3 && cheias(r).every((c) => toNumber(c) == null);

/**
 * Tabela que continua na página seguinte é uma tabela só. O cabeçalho repetido no alto de cada página, o título e o número da página
 * não são dados. Quando o texto acima do cabeçalho muda de uma página para outra (Janeiro, Fevereiro…), são quadros diferentes e
 * continuam separados.
 */
export function unirPaginas(paginas: string[][][]): string[][] {
  const out: string[][] = [];
  let topo: { acima: string[]; cab: string; colunas: number } | null = null;
  paginas.forEach((pag, k) => {
    let linhas = pag.filter((r) => cheias(r).length);
    while (paginas.length > 1 && linhas.length && numeroDePagina(linhas[linhas.length - 1]!)) linhas = linhas.slice(0, -1);
    while (paginas.length > 1 && linhas.length && numeroDePagina(linhas[0]!)) linhas = linhas.slice(1);
    if (!linhas.length) return;
    const i = linhas.findIndex(cabecalho);
    const este = i >= 0 ? { acima: linhas.slice(0, i).map(texto), cab: texto(linhas[i]!), colunas: linhas[i]!.length } : null;
    const primeira = linhas[0]!;
    const repete = !!topo && !!este && este.cab === topo.cab && este.colunas === topo.colunas && este.acima.every((x) => topo!.acima.includes(x));
    // sem cabeçalho na página nova: continua se tem as mesmas colunas e já começa por uma linha de dados
    const continua = !!topo && !este && primeira.length === topo.colunas && cheias(primeira).length >= topo.colunas * 0.6 && primeira.some((c) => toNumber(c) != null);
    if (k > 0 && !repete && !continua) out.push([]);
    out.push(...(repete ? linhas.slice(i + 1) : linhas));
    if (este && !repete) topo = este;
  });
  out.push([]);
  return out;
}
