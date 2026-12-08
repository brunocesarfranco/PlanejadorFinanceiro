#!/usr/bin/env node
/**
 * Mapas compactos do projeto, gerados na hora a partir do código (por isso nunca desatualizam).
 * Servem para saber "o que existe e com que assinatura" sem abrir os arquivos inteiros.
 *
 *   node .claude/scripts/mapa.mjs dominio [módulo…]  assinaturas de web/src/domain (ex.: dominio saldo projecao)
 *   node .claude/scripts/mapa.mjs dominio schema     formato de cada entidade (tipos do schema já resolvidos)
 *   node .claude/scripts/mapa.mjs ui [arquivo…]      componentes de web/src/ui e gráficos compartilhados
 *   node .claude/scripts/mapa.mjs css [termo]        seções de styles.css, com as linhas e as classes de cada uma
 *   node .claude/scripts/mapa.mjs dados              contagens de data/*.json (nunca imprime valores nem nomes)
 *
 * Funciona de qualquer pasta: os caminhos partem da localização deste arquivo.
 */
import { createRequire } from 'node:module';
import { existsSync, readFileSync, readdirSync, statSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import path from 'node:path';

const raiz = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const web = path.join(raiz, 'web');
const src = path.join(web, 'src');
const rel = (p) => path.relative(raiz, p).replace(/\\/g, '/');
const unix = (p) => p.replace(/\\/g, '/');

const [comando, ...args] = process.argv.slice(2);

// --------------------------------------------------------------------------------------------
// Assinaturas (TypeScript): usa o compilador do próprio projeto para emitir só as declarações.
// --------------------------------------------------------------------------------------------
function compilador(arquivos) {
  if (!existsSync(path.join(web, 'node_modules/typescript'))) {
    console.error('web/node_modules/typescript não existe: rode `npm install` em web/.');
    process.exit(1);
  }
  const ts = createRequire(path.join(web, 'package.json'))('typescript');
  const lido = ts.readConfigFile(path.join(web, 'tsconfig.json'), ts.sys.readFile);
  const { options } = ts.parseJsonConfigFileContent(lido.config, ts.sys, web);
  const programa = ts.createProgram(arquivos.map(unix), {
    ...options, noEmit: false, declaration: true, emitDeclarationOnly: true, noUnusedLocals: false, noUnusedParameters: false,
  });
  return { ts, programa };
}

const LIMITE_COMENTARIO = 220;
const LIMITE_BLOCO = 140;
const LIMITE_LINHA = 400;

/** Tira o que não ajuda a ler a assinatura: imports, `export declare`, comentários longos, blocos espalhados. */
function compactar(dts) {
  return dts
    // Comentário em uma linha só, cortado: a explicação completa fica no arquivo.
    .replace(/\/\*\*([\s\S]*?)\*\//g, (_, c) => {
      const t = c.split('\n').map((l) => l.replace(/^\s*\*?\s?/, '').trim()).filter(Boolean).join(' ');
      return `/** ${t.length > LIMITE_COMENTARIO ? `${t.slice(0, LIMITE_COMENTARIO)}…` : t} */`;
    })
    .split('\n')
    .filter((l) => l.trim() && !/^import |^export \{\};?$/.test(l))
    .map((l) => l
      .replace(/^export \{ (.+) \};?$/, '// reexporta: $1')
      .replace(/^export declare |^export |^declare /, '')
      .replace(/import\("react(\/jsx-runtime)?"\)\./g, '')
      .replace(/\bJSX\.Element\b/g, 'JSX')
      .replace(/\breadonly /g, '')
      .replace(/^( {4})+/, (m) => ' '.repeat(m.length / 2)))
    .map((l) => (l.length > LIMITE_LINHA ? `${l.slice(0, LIMITE_LINHA)} …` : l))
    .join('\n')
    // Bloco só com campos simples e curto: cabe em uma linha.
    .replace(/\{\n((?:[ \t]+[^\n{}/]+;\n)+)[ \t]*\}/g, (bloco, campos) => {
      const linha = `{ ${campos.split('\n').map((l) => l.trim()).filter(Boolean).join(' ').replace(/;$/, '')} }`;
      return linha.length <= LIMITE_BLOCO ? linha : bloco;
    });
}

function assinaturas(arquivos) {
  const { programa } = compilador(arquivos);
  for (const arq of arquivos) {
    let texto = '';
    programa.emit(programa.getSourceFile(unix(arq)), (_nome, t) => (texto = t));
    console.log(`\n## ${rel(arq)}\n${compactar(texto)}`);
  }
}

/** schema.ts: os schemas Zod viram declarações enormes; aqui sai o formato final de cada tipo. */
function formatoDoSchema() {
  const arq = path.join(src, 'domain/schema.ts');
  const { ts, programa } = compilador([arq]);
  const checker = programa.getTypeChecker();
  const flags = ts.TypeFormatFlags.NoTruncation | ts.TypeFormatFlags.InTypeAlias | ts.TypeFormatFlags.UseSingleQuotesForStringLiteralType;
  const tipos = [];
  ts.forEachChild(programa.getSourceFile(unix(arq)), (no) => {
    if (!ts.isTypeAliasDeclaration(no)) return;
    const tipo = checker.getTypeAtLocation(no.name);
    tipos.push({
      nome: no.name.text,
      campos: checker.getPropertiesOfType(tipo).map((p) => p.name).sort().join(','),
      texto: checker.typeToString(tipo, no, flags).replace(/(\?: [^;]*?) \| undefined;/g, '$1;').replace(/; \}/g, ' }'),
    });
  });
  // Onde um tipo aparece por extenso dentro de outro, mostra só o nome (maiores primeiro).
  const porTamanho = [...tipos].sort((a, b) => b.texto.length - a.texto.length);
  console.log(`\n## ${rel(arq)} (formato resolvido; validações, mensagens e padrões estão no arquivo)`);
  for (const t of tipos) {
    // "NovoX" é a entrada da API: o mesmo que X, sem o id.
    const entidade = tipos.find((e) => e.nome === t.nome.replace(/^Nov[oa]/, '') && e !== t);
    if (entidade && entidade.campos === [...t.campos.split(','), 'id'].sort().join(',')) {
      console.log(`${t.nome} = ${entidade.nome} sem id`);
      continue;
    }
    let texto = t.texto;
    for (const o of porTamanho) if (o !== t && o.texto.length > 12) texto = texto.split(o.texto).join(o.nome);
    console.log(`${t.nome} = ${texto}`);
  }
}

function dominio() {
  const dir = path.join(src, 'domain');
  const todos = readdirSync(dir).filter((f) => f.endsWith('.ts') && !f.endsWith('.test.ts')).map((f) => f.replace(/\.ts$/, ''));
  const pedidos = args.length ? args.map((a) => a.replace(/\.ts$/, '')) : todos.filter((m) => m !== 'schema');
  const invalidos = pedidos.filter((m) => !todos.includes(m));
  if (invalidos.length) return sair(`Módulo desconhecido: ${invalidos.join(', ')}. Existem: ${todos.join(', ')}.`);
  const comuns = pedidos.filter((m) => m !== 'schema');
  if (comuns.length) assinaturas(comuns.map((m) => path.join(dir, `${m}.ts`)));
  if (pedidos.includes('schema')) formatoDoSchema();
  if (!args.length) console.log('\n(schema.ts fica de fora por padrão: peça com "dominio schema".)');
}

function ui() {
  const dir = path.join(src, 'ui');
  const padrao = [
    ...readdirSync(dir).filter((f) => /\.tsx?$/.test(f)).map((f) => path.join(dir, f)),
    path.join(src, 'features/carteira/comum.ts'),
    path.join(src, 'features/carteira/graficos.tsx'),
    path.join(src, 'features/planejamento/graficoCaixa.tsx'),
  ];
  const arquivos = args.length ? padrao.filter((p) => args.some((a) => path.basename(p).toLowerCase().startsWith(a.toLowerCase()))) : padrao;
  if (!arquivos.length) return sair(`Nada encontrado para: ${args.join(', ')}. Existem: ${padrao.map((p) => path.basename(p)).join(', ')}.`);
  const icones = arquivos.find((p) => path.basename(p) === 'icons.tsx');
  assinaturas(arquivos.filter((p) => p !== icones));
  if (icones) {
    const nomes = [...readFileSync(icones, 'utf8').matchAll(/^ {2}(\w+): '/gm)].map((m) => m[1]);
    console.log(`\n## ${rel(icones)}\nIcone({ nome: NomeIcone; tamanho?: number (18) } & SVGProps)  // traço 24×24, herda a cor do texto`);
    console.log(`NomeIcone = ${nomes.join(' | ')}`);
  }
}

// --------------------------------------------------------------------------------------------
// CSS: índice das seções de styles.css (o arquivo é grande; leia só o trecho que interessa).
// --------------------------------------------------------------------------------------------
function css() {
  const arq = path.join(src, 'styles.css');
  const linhas = readFileSync(arq, 'utf8').split('\n');
  // Apaga o conteúdo dos blocos { … } mantendo as quebras de linha: sobram só os seletores.
  let seletores = linhas.join('\n').replace(/\/\*[\s\S]*?\*\//g, (c) => c.replace(/[^\n]/g, ' '));
  for (let antes = ''; antes !== seletores;) {
    antes = seletores;
    seletores = seletores.replace(/\{[^{}]*\}/g, (b) => b.replace(/[^\n]/g, ' '));
  }
  const sel = seletores.split('\n');

  const secoes = [];
  linhas.forEach((l, i) => {
    const m = l.match(/^\/\*\s*-*\s*(.*?)\s*-*\s*(\*\/)?\s*$/);
    if (m && l.startsWith('/*')) secoes.push({ titulo: (m[1] || '(tokens de cor/tema e base)').replace(/[.:]+$/, ''), inicio: i + 1, classes: new Set() });
  });
  if (!secoes.length || secoes[0].inicio > 1) secoes.unshift({ titulo: '(início)', inicio: 1, classes: new Set() });
  secoes.forEach((s, i) => (s.fim = (secoes[i + 1]?.inicio ?? linhas.length + 1) - 1));
  sel.forEach((l, i) => {
    const s = secoes.findLast((x) => x.inicio <= i + 1);
    for (const m of l.matchAll(/\.(-?[a-zA-Z_][\w-]*)/g)) s.classes.add(m[1]);
  });

  const termo = args[0]?.toLowerCase().replace(/^\./, '');
  const visiveis = termo ? secoes.filter((s) => s.titulo.toLowerCase().includes(termo) || [...s.classes].some((c) => c.toLowerCase().includes(termo))) : secoes;
  // Variáveis (--bg, --s1…): do primeiro :root até fechar o último bloco :root (tema claro).
  const raizes = linhas.map((l, i) => (l.startsWith(':root') ? i : -1)).filter((i) => i >= 0);
  const fimTokens = raizes.length ? linhas.findIndex((l, i) => i > raizes.at(-1) && l.startsWith('}')) + 1 : 0;
  console.log(`${rel(arq)}: ${linhas.length} linhas. Leia só o trecho (Read com offset/limit).${raizes.length ? ` Variáveis de cor/tema: linhas ${raizes[0] + 1}-${fimTokens}.` : ''}`);
  for (const s of visiveis) {
    const classes = [...s.classes].filter((c) => !termo || s.titulo.toLowerCase().includes(termo) || c.toLowerCase().includes(termo));
    console.log(`${String(s.inicio).padStart(4)}-${String(s.fim).padEnd(4)} ${s.titulo}${classes.length ? ` | ${classes.map((c) => `.${c}`).join(' ')}` : ''}`);
  }
  if (termo) {
    const achados = sel.map((l, i) => ({ l: linhas[i], i })).filter(({ i }) => new RegExp(`\\.[\\w-]*${termo.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}`, 'i').test(sel[i]));
    console.log(achados.length ? `\nSeletores com "${termo}":` : `\nNenhum seletor com "${termo}".`);
    for (const { l, i } of achados.slice(0, 40)) console.log(`${String(i + 1).padStart(4)}  ${l.trim().slice(0, 150)}`);
    if (achados.length > 40) console.log(`      … +${achados.length - 40}`);
  }
}

// --------------------------------------------------------------------------------------------
// Dados: só contagens e períodos. Os arquivos são pessoais e grandes: nunca despeje o conteúdo.
// --------------------------------------------------------------------------------------------
function dados() {
  const dir = path.join(raiz, 'data');
  if (!existsSync(dir)) return console.log('Sem pasta data/: a carteira nasce vazia na primeira gravação do app.');
  const arquivos = readdirSync(dir).filter((f) => f.endsWith('.json')).sort();
  const kb = (f) => `${Math.round(statSync(path.join(dir, f)).size / 1024)} KB`;
  const conta = (lista, chave) => Object.entries(lista.reduce((m, x) => ({ ...m, [chave(x)]: (m[chave(x)] ?? 0) + 1 }), {})).map(([k, n]) => `${k} ${n}`).join(', ') || '—';
  for (const f of arquivos.filter((x) => !x.includes('.antes-'))) {
    const c = JSON.parse(readFileSync(path.join(dir, f), 'utf8'));
    const ls = c.lancamentos ?? [];
    const datas = ls.map((l) => l.data).sort();
    console.log(`\n## data/${f} (${kb(f)}${f.startsWith('demo') ? ', fictício' : ', DADOS REAIS'})`);
    console.log(`versao ${c.versao} · saldo inicial em ${c.saldoInicial?.data ?? '?'}`);
    console.log(`lancamentos ${ls.length}: ${conta(ls, (l) => l.status)} · a definir ${ls.filter((l) => l.valorCentavos === null).length} · de conta fixa ${ls.filter((l) => l.recorrenciaId).length} · com investimento ${ls.filter((l) => l.investimentoId).length}`);
    console.log(`  período ${datas[0] ?? '—'} a ${datas.at(-1) ?? '—'} · categorias: ${conta(ls, (l) => l.categoria)}`);
    console.log(`recorrencias ${(c.recorrencias ?? []).length} · investimentos ${(c.investimentos ?? []).length} (${conta(c.investimentos ?? [], (i) => i.tipo ?? 'renda_fixa')})`);
    console.log(`operacoes ${(c.operacoes ?? []).length} · proventos ${(c.proventos ?? []).length} · metas ${Object.keys(c.metas ?? {}).length}`);
  }
  const copias = arquivos.filter((x) => x.includes('.antes-'));
  if (copias.length) console.log(`\nCópias de segurança (${copias.length}): ${copias.map((f) => `${f} ${kb(f)}`).join(' · ')}`);
}

function sair(msg) {
  console.error(msg);
  process.exitCode = 1;
}

const comandos = { dominio, ui, css, dados };
if (comandos[comando]) comandos[comando]();
else sair('Uso: node .claude/scripts/mapa.mjs <dominio [módulo…|schema] | ui [arquivo…] | css [termo] | dados>');
