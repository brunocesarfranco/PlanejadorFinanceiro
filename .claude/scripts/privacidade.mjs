#!/usr/bin/env node
/**
 * Confere se algum dado real vazou para arquivos que o git publicaria (LGPD).
 *
 * O que olha: arquivos rastreados + novos não ignorados (o que um `git add -A` levaria).
 *   [caminho]  arquivo que nunca deveria ser versionado (data/, financas*.json, .env, importador)
 *   [valor]    número que existe nos dados reais e não nos fictícios (em centavos ou em reais)
 *   [texto]    nome/descrição de duas ou mais palavras que só existe nos dados reais
 *
 * "Real" = data/financas*.json (inclui as cópias .antes-*). "Fictício" = data/demo.json e
 * web/scripts/gerar-demo.ts. O conteúdo de data/ nunca é impresso: só o trecho que já está
 * em um arquivo publicável, com arquivo:linha.
 *
 *   node .claude/scripts/privacidade.mjs [--tudo]   sai com código 1 se achar algo; --tudo lista sem limite
 */
import { execFileSync } from 'node:child_process';
import { existsSync, readFileSync, readdirSync, statSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import path from 'node:path';

const raiz = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const dirDados = path.join(raiz, 'data');
const MAX_ACHADOS = 30;
const VALOR_MINIMO = 10000; // R$ 100,00: abaixo disso a coincidência é provável demais
const CAMPOS_TEXTO = new Set(['fonte', 'descricao', 'obs', 'nome', 'instituicao']);
/** Textos que o próprio app grava nos lançamentos: aparecem nos dados reais, mas não são pessoais. */
const ROTULOS_DO_APP = new Set(['ajuste de saldo']);
const NAO_TEXTO = /\.(png|jpe?g|gif|webp|ico|pdf|woff2?|ttf|zip|gz)$|(^|\/)package-lock\.json$/i;

const normalizar = (s) => s.normalize('NFD').replace(/\p{Diacritic}/gu, '').toLowerCase().replace(/\s+/g, ' ').trim();

const nuncaVersionar = (p) =>
  (p.startsWith('data/') && p !== 'data/README.md') ||
  /(^|\/)financas[^/]*\.json$/.test(p) ||
  /\.antes-[^/]*\.json$/.test(p) ||
  /(^|\/)importar-notion\.ts$/.test(p) ||
  /^web\/scripts\/[^/]*\.local\./.test(p) ||
  (/(^|\/)\.env/.test(p) && !p.endsWith('.env.example'));

/** Junta os valores em centavos e os textos livres de um ou mais arquivos de carteira. */
function coletar(arquivos) {
  const valores = new Set();
  const textos = new Set();
  const andar = (x, chave) => {
    if (Array.isArray(x)) x.forEach((y) => andar(y, chave));
    else if (x && typeof x === 'object') Object.entries(x).forEach(([k, v]) => andar(v, k));
    else if (typeof x === 'number' && /centavos$/i.test(chave ?? '')) valores.add(Math.abs(x));
    else if (typeof x === 'string' && CAMPOS_TEXTO.has(chave)) textos.add(normalizar(x));
  };
  for (const f of arquivos) andar(JSON.parse(readFileSync(f, 'utf8')));
  return { valores, textos };
}

/** "123456" | "1.234,56" | "1234,56" | "1234.56" | "1234.5" -> centavos; qualquer outra coisa -> null. */
function emCentavos(token) {
  if (/^\d{5,}$/.test(token)) return Number(token);
  let m = token.match(/^(\d{1,3}(?:\.\d{3})+)(?:,(\d{1,2}))?$/);
  if (m) return Number(m[1].replace(/\./g, '')) * 100 + Number((m[2] ?? '').padEnd(2, '0'));
  m = token.match(/^(\d+)[.,](\d{1,2})$/);
  return m ? Number(m[1]) * 100 + Number(m[2].padEnd(2, '0')) : null;
}

const jsons = existsSync(dirDados) ? readdirSync(dirDados).filter((f) => f.endsWith('.json')).map((f) => path.join(dirDados, f)) : [];
const reais = coletar(jsons.filter((f) => path.basename(f).startsWith('financas')));
const demo = coletar(jsons.filter((f) => path.basename(f).startsWith('demo')));
const gerador = path.join(raiz, 'web/scripts/gerar-demo.ts');
const textoFicticio = existsSync(gerador) ? normalizar(readFileSync(gerador, 'utf8')) : '';

const valoresReais = new Set([...reais.valores].filter((v) => v >= VALOR_MINIMO && v % 100 !== 0 && !demo.valores.has(v)));
const textosReais = [...reais.textos].filter(
  (t) => t.length >= 8 && t.includes(' ') && !ROTULOS_DO_APP.has(t) && !demo.textos.has(t) && !textoFicticio.includes(t),
);

let listagem;
try {
  listagem = execFileSync('git', ['-C', raiz, 'ls-files', '-z', '--cached', '--others', '--exclude-standard'], { encoding: 'utf8' });
} catch {
  console.error('Não consegui listar os arquivos com o git (repositório ausente ou git fora do PATH).');
  process.exit(1);
}
const publicaveis = listagem.split('\0').filter((p) => p && existsSync(path.join(raiz, p)));

const achados = [];
const porArquivo = new Map();
const achou = (p, texto) => {
  achados.push(texto);
  porArquivo.set(p, (porArquivo.get(p) ?? 0) + 1);
};
let lidos = 0;
for (const p of publicaveis) {
  if (nuncaVersionar(p)) achou(p, `[caminho] ${p}  (não deveria ser versionado: confira o .gitignore)`);
  const abs = path.join(raiz, p);
  if (NAO_TEXTO.test(p) || statSync(abs).size > 1_000_000) continue;
  lidos++;
  readFileSync(abs, 'utf8').split('\n').forEach((linha, i) => {
    const vistos = new Set();
    for (const [token] of linha.matchAll(/(?<![\w.,])\d[\d.,]*\d(?!\w)/g)) {
      if (valoresReais.has(emCentavos(token)) && !vistos.has(token)) achou(p, `[valor]   ${p}:${i + 1}  ${token}`);
      vistos.add(token);
    }
    if (!textosReais.length) return;
    const n = normalizar(linha);
    for (const t of textosReais) if (n.includes(t)) achou(p, `[texto]   ${p}:${i + 1}  "${t}"`);
  });
}

const escopo = jsons.some((f) => path.basename(f).startsWith('financas'))
  ? `${valoresReais.size} valores e ${textosReais.length} textos dos dados reais conferidos em ${lidos} arquivos`
  : `sem data/financas*.json nesta máquina: só os caminhos de ${publicaveis.length} arquivos foram conferidos`;

if (!achados.length) console.log(`privacidade ok (${escopo})`);
else {
  const limite = process.argv.includes('--tudo') ? Infinity : MAX_ACHADOS;
  console.log(`privacidade: ${achados.length} achado(s) em arquivos que o git publicaria (${escopo})`);
  console.log(`por arquivo: ${[...porArquivo].sort((a, b) => b[1] - a[1]).map(([p, n]) => `${p} ${n}`).join(' · ')}`);
  for (const a of achados.slice(0, limite)) console.log(`  ${a}`);
  if (achados.length > limite) console.log(`  … +${achados.length - limite} (use --tudo para listar todos)`);
  process.exitCode = 1;
}
