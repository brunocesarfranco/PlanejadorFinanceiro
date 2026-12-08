#!/usr/bin/env node
/**
 * Typecheck + testes com saída curta: uma linha quando passa; quando quebra, só as falhas (limitadas).
 * Substitui `npm run typecheck` + `npm test` na conferência do dia a dia.
 *
 *   node .claude/scripts/checar.mjs            tudo
 *   node .claude/scripts/checar.mjs saldo      typecheck + só os testes cujo arquivo contém "saldo"
 *   node .claude/scripts/checar.mjs --tipos    só typecheck      |   --testes [filtro]   só testes
 *
 * Sai com código 1 se algo falhar. Funciona de qualquer pasta.
 */
import { spawn } from 'node:child_process';
import { existsSync, mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { fileURLToPath } from 'node:url';
import path from 'node:path';

const raiz = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const web = path.join(raiz, 'web');
const MAX_ERROS = 15;
const MAX_FALHAS = 8;

const args = process.argv.slice(2);
const filtros = args.filter((a) => !a.startsWith('--'));
const fazTipos = !args.includes('--testes');
const fazTestes = !args.includes('--tipos');

const semCor = (s) => s.replace(/\x1B\[[0-9;]*m/g, '');
const curta = (l, n = 220) => (l.length > n ? `${l.slice(0, n)}…` : l);
const relWeb = (p) => path.relative(web, p).replace(/\\/g, '/');

/** Roda um executável de web/node_modules com o próprio node (sem .cmd, igual em qualquer sistema). */
const rodar = (entrada, params) =>
  new Promise((ok) => {
    const p = spawn(process.execPath, [path.join(web, 'node_modules', entrada), ...params], { cwd: web });
    let saida = '';
    p.stdout.on('data', (d) => (saida += d));
    p.stderr.on('data', (d) => (saida += d));
    p.on('error', (e) => ok({ codigo: 1, saida: String(e) }));
    p.on('close', (codigo) => ok({ codigo, saida: semCor(saida) }));
  });

const fim = (saida, n = 12) => saida.trim().split('\n').slice(-n).map((l) => `  ${curta(l)}`);

async function tipos() {
  const { codigo, saida } = await rodar('typescript/bin/tsc', ['--noEmit', '--pretty', 'false']);
  if (codigo === 0) return { ok: true, linhas: ['typecheck ok'] };
  const erros = saida.split('\n').filter((l) => /error TS\d+/.test(l));
  if (!erros.length) return { ok: false, linhas: ['typecheck falhou sem listar erros:', ...fim(saida)] };
  const linhas = [`typecheck: ${erros.length} erro(s)`, ...erros.slice(0, MAX_ERROS).map((l) => `  ${curta(l.trim())}`)];
  if (erros.length > MAX_ERROS) linhas.push(`  … +${erros.length - MAX_ERROS} (corrija os primeiros: costumam derrubar os demais)`);
  return { ok: false, linhas };
}

/** Mensagem da falha sem a pilha de chamadas, mais a linha do teste quando dá para achar. */
function resumirFalha(arquivo, mensagem) {
  const texto = semCor(mensagem ?? '');
  const base = path.basename(arquivo).replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  const linha = texto.match(new RegExp(`${base}:(\\d+):\\d+`))?.[1];
  const corpo = texto.split('\n').filter((l) => l.trim() && !/^\s+at /.test(l)).slice(0, 6).map((l) => `    ${curta(l.trim())}`);
  return { linha, corpo };
}

async function testes() {
  const pasta = mkdtempSync(path.join(tmpdir(), 'checar-'));
  const arquivo = path.join(pasta, 'vitest.json');
  try {
    const { saida } = await rodar('vitest/vitest.mjs', ['run', '--reporter=json', `--outputFile=${arquivo}`, ...filtros]);
    if (!existsSync(arquivo)) return { ok: false, linhas: ['testes: o vitest não gerou resultado:', ...fim(saida)] };
    const r = JSON.parse(readFileSync(arquivo, 'utf8'));
    const alvo = filtros.length ? ` (filtro: ${filtros.join(' ')})` : '';
    if (!r.numTotalTests && !r.numFailedTestSuites) return { ok: false, linhas: [`testes: nenhum arquivo de teste encontrado${alvo}`] };
    if (r.success) return { ok: true, linhas: [`testes ok (${r.numPassedTests} em ${r.numTotalTestSuites ? r.testResults.length : 0} arquivo(s))${alvo}`] };

    const falhas = [];
    for (const t of r.testResults) {
      const nome = relWeb(t.name);
      const quebrados = t.assertionResults.filter((a) => a.status === 'failed');
      for (const a of quebrados) {
        const { linha, corpo } = resumirFalha(t.name, a.failureMessages?.[0]);
        falhas.push([`  ${nome}${linha ? `:${linha}` : ''} › ${a.fullName}`, ...corpo]);
      }
      // Arquivo que nem chegou a rodar (erro de import, de sintaxe…).
      if (!quebrados.length && t.status === 'failed') falhas.push([`  ${nome} não rodou`, ...resumirFalha(t.name, t.message).corpo]);
    }
    const linhas = [`testes: ${r.numFailedTests} de ${r.numTotalTests} falharam${alvo}`, ...falhas.slice(0, MAX_FALHAS).flat()];
    if (falhas.length > MAX_FALHAS) linhas.push(`  … +${falhas.length - MAX_FALHAS} falha(s)`);
    return { ok: false, linhas };
  } finally {
    rmSync(pasta, { recursive: true, force: true });
  }
}

if (!existsSync(path.join(web, 'node_modules'))) {
  console.error('web/node_modules não existe: rode `npm install` em web/.');
  process.exit(1);
}
const resultados = await Promise.all([fazTipos ? tipos() : null, fazTestes ? testes() : null]);
for (const r of resultados) if (r) console.log(r.linhas.join('\n'));
process.exitCode = resultados.some((r) => r && !r.ok) ? 1 : 0;
