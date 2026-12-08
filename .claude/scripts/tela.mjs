#!/usr/bin/env node
/**
 * Abre uma rota do app no navegador do sistema (Edge ou Chrome, sem janela), já logado no modo demo,
 * e tira um print ou mede a página. Sem dependências: conversa direto com o navegador (DevTools Protocol).
 *
 *   node .claude/scripts/tela.mjs carteira/posicoes                          print da janela (1440×900)
 *   node .claude/scripts/tela.mjs carteira/resumo --inteira --escala 0.5     página inteira, imagem menor
 *   node .claude/scripts/tela.mjs carteira/resumo --so ".grade-2"            só um elemento
 *   node .claude/scripts/tela.mjs carteira/posicoes --sem-print --clicar "th button" --js "document.title"
 *   node .claude/scripts/tela.mjs login                                      tela de login (sem sessão)
 *
 * Ações, executadas na ordem em que aparecem (todas repetíveis):
 *   --clicar <seletor>   --passar <seletor> (mouse em cima)   --esperar <ms>   --js <expressão> (imprime o resultado)
 * Captura:
 *   --saida <arquivo.png>   --inteira   --so <seletor>   --escala <0-1>   --sem-print
 * Estado:
 *   --tema claro|escuro   --privado   --largura N   --altura N
 *   --porta N   padrão 5174 (demo). A 5173 mostra dados reais e exige --reais.
 *
 * Medir com --js custa muito menos contexto do que ler uma imagem: prefira quando a dúvida for número ou texto.
 */
import { spawn } from 'node:child_process';
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';

const args = process.argv.slice(2);
const rota = args[0] && !args[0].startsWith('--') ? args.shift().replace(/^#?\/?/, '') : '';
const op = { porta: 5174, largura: 1440, altura: 900, escala: 1, tema: 'escuro', privado: false, inteira: false, print: true, reais: false, so: null, saida: null };
const acoes = [];
for (let i = 0; i < args.length; i++) {
  const a = args[i];
  const valor = () => args[++i] ?? falhar(`Falta o valor de ${a}`);
  if (a === '--clicar' || a === '--passar' || a === '--js') acoes.push({ tipo: a.slice(2), arg: valor() });
  else if (a === '--esperar') acoes.push({ tipo: 'esperar', arg: Number(valor()) });
  else if (a === '--porta' || a === '--largura' || a === '--altura' || a === '--escala') op[a.slice(2)] = Number(valor());
  else if (a === '--tema' || a === '--so' || a === '--saida') op[a.slice(2)] = valor();
  else if (a === '--privado' || a === '--inteira' || a === '--reais') op[a.slice(2)] = true;
  else if (a === '--sem-print') op.print = false;
  else falhar(`Opção desconhecida: ${a}`);
}
if (!rota) falhar('Uso: node .claude/scripts/tela.mjs <rota> [opções]   (ex.: carteira/posicoes --inteira; veja o cabeçalho do arquivo)');
if (op.porta === 5173 && !op.reais) falhar('A porta 5173 mostra os dados reais. Use o demo (5174) ou confirme com --reais.');

function falhar(msg) {
  console.error(msg);
  process.exit(1);
}

const base = `http://localhost:${op.porta}`;
const pausa = (ms) => new Promise((ok) => setTimeout(ok, ms));

function acharNavegador() {
  const pf = process.env['ProgramFiles'] ?? 'C:/Program Files';
  const pf86 = process.env['ProgramFiles(x86)'] ?? 'C:/Program Files (x86)';
  const candidatos = [
    process.env.NAVEGADOR,
    `${pf86}/Microsoft/Edge/Application/msedge.exe`,
    `${pf}/Microsoft/Edge/Application/msedge.exe`,
    `${pf}/Google/Chrome/Application/chrome.exe`,
    `${pf86}/Google/Chrome/Application/chrome.exe`,
    `${process.env.LOCALAPPDATA ?? ''}/Google/Chrome/Application/chrome.exe`,
    '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
    '/Applications/Microsoft Edge.app/Contents/MacOS/Microsoft Edge',
    '/usr/bin/google-chrome', '/usr/bin/chromium', '/usr/bin/chromium-browser', '/usr/bin/microsoft-edge',
  ];
  return candidatos.find((c) => c && existsSync(c)) ?? falhar('Não achei Edge nem Chrome. Aponte o executável na variável NAVEGADOR.');
}

try {
  await fetch(base, { signal: AbortSignal.timeout(3000) });
} catch {
  falhar(`Nada responde em ${base}. Suba o demo: npm --prefix web run dev:demo`);
}

const perfil = mkdtempSync(path.join(tmpdir(), 'tela-'));
const navegador = spawn(acharNavegador(), [
  '--headless=new', '--remote-debugging-port=0', `--user-data-dir=${perfil}`, '--no-first-run', '--no-default-browser-check',
  '--disable-extensions', '--hide-scrollbars', `--window-size=${op.largura},${op.altura}`, 'about:blank',
], { stdio: 'ignore' });

let codigo = 0;
try {
  // O navegador escolhe a porta de depuração e a escreve neste arquivo.
  const arqPorta = path.join(perfil, 'DevToolsActivePort');
  for (let i = 0; i < 100 && !existsSync(arqPorta); i++) await pausa(100);
  if (!existsSync(arqPorta)) throw new Error('O navegador não abriu a porta de depuração.');
  const portaDev = readFileSync(arqPorta, 'utf8').split('\n')[0].trim();
  let alvo;
  for (let i = 0; i < 50 && !alvo; i++) {
    alvo = (await (await fetch(`http://127.0.0.1:${portaDev}/json/list`)).json()).find((t) => t.type === 'page');
    if (!alvo) await pausa(100);
  }
  if (!alvo) throw new Error('O navegador não abriu nenhuma página.');

  const ws = new WebSocket(alvo.webSocketDebuggerUrl);
  await new Promise((ok, erro) => { ws.onopen = ok; ws.onerror = () => erro(new Error('Falha ao conectar no navegador.')); });
  let seq = 0;
  const pendentes = new Map();
  const ouvintes = new Map();
  ws.onmessage = ({ data }) => {
    const m = JSON.parse(data);
    if (m.id) {
      const p = pendentes.get(m.id);
      pendentes.delete(m.id);
      if (m.error) p?.erro(new Error(m.error.message)); else p?.ok(m.result);
    } else ouvintes.get(m.method)?.splice(0).forEach((f) => f(m.params));
  };
  const cdp = (method, params = {}) => new Promise((ok, erro) => { pendentes.set(++seq, { ok, erro }); ws.send(JSON.stringify({ id: seq, method, params })); });
  const evento = (nome, limite = 30000) => new Promise((ok, erro) => {
    const t = setTimeout(() => erro(new Error(`Tempo esgotado esperando ${nome}.`)), limite);
    ouvintes.set(nome, [...(ouvintes.get(nome) ?? []), (p) => { clearTimeout(t); ok(p); }]);
  });
  const avaliar = async (expressao) => {
    const r = await cdp('Runtime.evaluate', { expression: expressao, awaitPromise: true, returnByValue: true });
    if (r.exceptionDetails) throw new Error(r.exceptionDetails.exception?.description ?? r.exceptionDetails.text);
    return r.result.value;
  };
  const carregar = async (acao) => { const pronto = evento('Page.loadEventFired'); await acao(); await pronto; };
  /** Página montada e sem nada carregando (cotações, histórico de preços). */
  const assentar = async (limite = 45000) => {
    const inicio = Date.now();
    while (Date.now() - inicio < limite) {
      if (await avaliar(`!!document.querySelector('.pagina, .login, .erro') && !document.querySelector('.carregando, .carregando-bloco, .spinner')`)) break;
      await pausa(250);
    }
    await avaliar('document.fonts.ready.then(() => true)');
    await pausa(400); // os gráficos medem a largura e redesenham
  };
  const caixa = (seletor) => avaliar(`(() => { const e = document.querySelector(${JSON.stringify(seletor)}); if (!e) return null; e.scrollIntoView({ block: 'center' }); const r = e.getBoundingClientRect(); return { x: r.x, y: r.y, w: r.width, h: r.height, sx: scrollX, sy: scrollY }; })()`);

  await cdp('Page.enable');
  await cdp('Runtime.enable');
  await cdp('Emulation.setDeviceMetricsOverride', { width: op.largura, height: op.altura, deviceScaleFactor: 1, mobile: false });
  await carregar(() => cdp('Page.navigate', { url: `${base}/` }));

  if (rota !== 'login') {
    await avaliar(`(async () => {
      const r = await fetch('/api/auth/login', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ email: 'demo@exemplo.com', senha: '123456' }) });
      if (!r.ok) throw new Error('Login falhou: ' + (await r.text()));
      localStorage.setItem('financas.sessao', JSON.stringify(await r.json()));
      localStorage.setItem('financas.tema', ${JSON.stringify(JSON.stringify(op.tema))});
      localStorage.setItem('financas.privado', ${JSON.stringify(JSON.stringify(op.privado))});
      location.hash = ${JSON.stringify(`#/${rota}`)};
    })()`);
    await carregar(() => cdp('Page.reload'));
  }
  await assentar();

  for (const { tipo, arg } of acoes) {
    if (tipo === 'esperar') await pausa(arg);
    else if (tipo === 'js') console.log(String(JSON.stringify(await avaliar(arg)) ?? 'undefined').slice(0, 6000));
    else {
      const c = await caixa(arg);
      if (!c) throw new Error(`Seletor não encontrado: ${arg}`);
      const ponto = { x: c.x + c.w / 2, y: c.y + c.h / 2 };
      await cdp('Input.dispatchMouseEvent', { type: 'mouseMoved', ...ponto });
      if (tipo === 'clicar') {
        await cdp('Input.dispatchMouseEvent', { type: 'mousePressed', button: 'left', clickCount: 1, ...ponto });
        await cdp('Input.dispatchMouseEvent', { type: 'mouseReleased', button: 'left', clickCount: 1, ...ponto });
      }
      await pausa(250);
    }
  }

  if (op.print) {
    let recorte;
    if (op.so) {
      const c = await caixa(op.so);
      if (!c) throw new Error(`Seletor não encontrado: ${op.so}`);
      recorte = { x: c.x + c.sx, y: c.y + c.sy, width: c.w, height: c.h };
    } else if (op.inteira) {
      recorte = { x: 0, y: 0, width: op.largura, height: await avaliar('Math.max(document.documentElement.scrollHeight, document.body.scrollHeight)') };
    } else {
      const s = await avaliar('({ x: scrollX, y: scrollY })');
      recorte = { x: s.x, y: s.y, width: op.largura, height: op.altura };
    }
    // Em recorte ou página inteira, o que é "grudado" (barra do topo, cabeçalho de tabela) sairia no meio da imagem,
    // na altura da rolagem atual. `relative` devolve cada um ao lugar de origem sem mexer no layout.
    if (op.so || op.inteira) await avaliar(`document.querySelectorAll('*').forEach((e) => { if (getComputedStyle(e).position === 'sticky') e.style.position = 'relative'; })`);
    const { data } = await cdp('Page.captureScreenshot', { format: 'png', captureBeyondViewport: true, clip: { ...recorte, scale: op.escala } });
    const nome = `${rota.replace(/[^\w-]+/g, '-')}${op.tema === 'claro' ? '-claro' : ''}${op.privado ? '-privado' : ''}.png`;
    const saida = path.resolve(op.saida ?? path.join(tmpdir(), 'financas-telas', nome));
    mkdirSync(path.dirname(saida), { recursive: true });
    writeFileSync(saida, Buffer.from(data, 'base64'));
    console.log(`print: ${saida} (${Math.round(recorte.width * op.escala)}×${Math.round(recorte.height * op.escala)})`);
  }
  ws.close();
} catch (e) {
  console.error(`tela: ${e.message}`);
  codigo = 1;
} finally {
  navegador.kill();
  await pausa(300);
  try { rmSync(perfil, { recursive: true, force: true, maxRetries: 10, retryDelay: 200 }); } catch { /* o sistema limpa a pasta temporária depois */ }
}
process.exit(codigo);
