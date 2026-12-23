// Confere se o programa dentro do HTML gerado está íntegro. Uma versão do Vite já gerou um painel que não abria, com todos os testes passando.
// Uso: node confere-html.mjs <arquivo.html>
import { execFileSync } from 'node:child_process';
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

const arquivo = process.argv[2];
const html = readFileSync(arquivo, 'utf8');
const scripts = [...html.matchAll(/<script type="module"[^>]*>([\s\S]*?)<\/script>/g)].map((m) => m[1]);
if (!scripts.length) {
  console.error(`${arquivo}: nenhum programa dentro do HTML.`);
  process.exit(1);
}
const pasta = mkdtempSync(join(tmpdir(), 'confere-html-'));
try {
  for (const s of scripts) {
    const f = join(pasta, 'painel.mjs');
    writeFileSync(f, s);
    execFileSync(process.execPath, ['--check', f], { stdio: 'pipe' });
  }
  console.log(`${arquivo}: programa íntegro.`);
} catch (e) {
  console.error(`${arquivo}: o painel gerado não abre no navegador (${String(e.stderr ?? e).match(/SyntaxError:.*/)?.[0] ?? 'erro de sintaxe'}).`);
  process.exitCode = 1;
} finally {
  rmSync(pasta, { recursive: true, force: true });
}
