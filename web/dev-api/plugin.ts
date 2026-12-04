import type { Plugin } from 'vite';
import type { IncomingMessage, ServerResponse } from 'node:http';
import { readFile, writeFile, rename } from 'node:fs/promises';
import { randomUUID } from 'node:crypto';
import { ZodError } from 'zod';
import {
  carteiraSchema,
  credenciaisSchema,
  importacaoSchema,
  metasSchema,
  novaOperacaoSchema,
  novoProventoSchema,
  novoInvestimentoSchema,
  novoLancamentoSchema,
  novaRecorrenciaSchema,
  type Carteira,
  type Usuario,
} from '../src/domain/schema';
import { hoje } from '../src/domain/money';
import { aplicarRecorrencia, gerarRecorrencias, removerRecorrencia } from '../src/domain/recorrencias';
import { buscarProventos as proventosInvestidor10 } from './investidor10';
import { buscarCdi, buscarCotacoes, buscarHistorico, codigoValido } from './mercado';

/**
 * API de desenvolvimento: mesmo contrato da futura API .NET, gravando em um arquivo JSON.
 * Auth aqui é só de fachada (qualquer e-mail + senha de 6+ caracteres), com sessões em memória:
 * reiniciar o Vite desloga. A API .NET fará a autenticação de verdade com o mesmo contrato.
 */
export function devApi(arquivo: string): Plugin {
  let fila: Promise<unknown> = Promise.resolve();
  const sessoes = new Map<string, Usuario>();

  /** Sem arquivo (clone novo), começa com carteira vazia; a primeira gravação cria o arquivo. */
  const ler = async (): Promise<Carteira> => {
    try {
      return carteiraSchema.parse(JSON.parse(await readFile(arquivo, 'utf8')));
    } catch (e) {
      if ((e as NodeJS.ErrnoException).code !== 'ENOENT') throw e;
      return carteiraSchema.parse({ versao: 1, saldoInicial: { data: hoje(), valorCentavos: 0 }, investimentos: [], lancamentos: [] });
    }
  };
  const gravar = async (c: Carteira) => {
    const tmp = `${arquivo}.tmp`;
    await writeFile(tmp, JSON.stringify(c, null, 2) + '\n', 'utf8');
    await rename(tmp, arquivo);
  };
  /** Serializa leitura-modificação-escrita para não perder gravações concorrentes. */
  const alterar = <T>(fn: (c: Carteira) => T) => {
    const p = fila.then(async () => {
      const c = await ler();
      const r = fn(c);
      await gravar(c);
      return r;
    });
    fila = p.catch(() => undefined);
    return p;
  };

  const corpo = (req: IncomingMessage) =>
    new Promise<unknown>((ok, falha) => {
      let s = '';
      req.on('data', (d) => (s += d));
      req.on('end', () => {
        try { ok(s ? JSON.parse(s) : undefined); } catch (e) { falha(e); }
      });
    });

  const enviar = (res: ServerResponse, status: number, dados?: unknown) => {
    res.statusCode = status;
    if (dados === undefined) return res.end();
    res.setHeader('Content-Type', typeof dados === 'string' ? 'text/plain; charset=utf-8' : 'application/json');
    res.end(typeof dados === 'string' ? dados : JSON.stringify(dados));
  };

  const DATA = /^\d{4}-\d{2}-\d{2}$/;
  const token = (req: IncomingMessage) => req.headers.authorization?.match(/^Bearer (.+)$/)?.[1];

  const nomeDoEmail = (email: string) =>
    email.split('@')[0].split(/[._-]+/).filter(Boolean).map((p) => p[0].toUpperCase() + p.slice(1)).join(' ');

  return {
    name: 'financas-dev-api',
    configureServer(server) {
      server.middlewares.use('/api', async (req, res) => {
        const url = (req.url ?? '/').split('?')[0];
        const params = new URLSearchParams((req.url ?? '').split('?')[1] ?? '');
        try {
          // --- Auth ---
          if (req.method === 'POST' && url === '/auth/login') {
            const { email } = credenciaisSchema.parse(await corpo(req));
            const sessao = { token: randomUUID(), usuario: { nome: nomeDoEmail(email), email } };
            sessoes.set(sessao.token, sessao.usuario);
            return enviar(res, 200, sessao);
          }
          const t = token(req);
          const usuario = t ? sessoes.get(t) : undefined;
          if (!usuario) return enviar(res, 401, 'Sessão expirada. Entre novamente.');
          if (req.method === 'GET' && url === '/auth/me') return enviar(res, 200, usuario);
          if (req.method === 'POST' && url === '/auth/logout') {
            sessoes.delete(t!);
            return enviar(res, 204);
          }

          // --- Mercado (cotações e CDI de fontes públicas) ---
          if (req.method === 'GET' && url === '/mercado/cotacoes') {
            const lista = (k: string) => (params.get(k) ?? '').toUpperCase().split(',').filter(Boolean);
            const b3 = lista('b3'), cripto = lista('cripto');
            const invalido = [...b3, ...cripto].find((c) => !codigoValido(c));
            if (invalido) return enviar(res, 400, `Código inválido: ${invalido}`);
            return enviar(res, 200, await buscarCotacoes(b3, cripto, params.has('atualizar')));
          }
          if (req.method === 'GET' && url === '/mercado/cdi') {
            const desde = params.get('desde') ?? '';
            if (!DATA.test(desde)) return enviar(res, 400, 'Parâmetro desde=AAAA-MM-DD obrigatório');
            return enviar(res, 200, await buscarCdi(desde, params.has('atualizar')));
          }
          if (req.method === 'GET' && url === '/mercado/historico') {
            const lista = (k: string) => (params.get(k) ?? '').toUpperCase().split(',').filter(Boolean);
            const b3 = lista('b3'), cripto = lista('cripto'), indices = lista('indices');
            const invalido = [...b3, ...cripto, ...indices].find((c) => !codigoValido(c));
            if (invalido) return enviar(res, 400, `Código inválido: ${invalido}`);
            const desde = params.get('desde') ?? '';
            if (!DATA.test(desde)) return enviar(res, 400, 'Parâmetro desde=AAAA-MM-DD obrigatório');
            return enviar(res, 200, await buscarHistorico(b3, cripto, indices, desde, params.has('atualizar')));
          }

          // --- Integrações (somente leitura) ---
          if (req.method === 'GET' && url === '/integracoes/investidor10/proventos') {
            return enviar(res, 200, await proventosInvestidor10(params.get('link') ?? ''));
          }

          // --- Carteira ---
          if (req.method === 'GET' && url === '/carteira') return enviar(res, 200, await ler());

          // --- Lançamentos ---
          const idLanc = url.match(/^\/lancamentos\/([^/]+)$/)?.[1];
          if (req.method === 'POST' && url === '/lancamentos') {
            const novo = { ...novoLancamentoSchema.parse(await corpo(req)), id: randomUUID() };
            await alterar((c) => c.lancamentos.push(novo));
            return enviar(res, 201, novo);
          }
          if (idLanc && req.method === 'PUT') {
            const dados = novoLancamentoSchema.parse(await corpo(req));
            const atual = await alterar((c) => {
              const i = c.lancamentos.findIndex((l) => l.id === decodeURIComponent(idLanc));
              if (i < 0) return null;
              return (c.lancamentos[i] = { ...dados, id: c.lancamentos[i].id });
            });
            return atual ? enviar(res, 200, atual) : enviar(res, 404, 'Lançamento não encontrado');
          }
          if (idLanc && req.method === 'DELETE') {
            await alterar((c) => (c.lancamentos = c.lancamentos.filter((l) => l.id !== decodeURIComponent(idLanc))));
            return enviar(res, 204);
          }

          // --- Contas fixas (recorrências) ---
          // Ao salvar, a API já gera/ajusta os lançamentos previstos do mês atual em diante.
          const mesAtual = hoje().slice(0, 7);
          if (req.method === 'POST' && url === '/recorrencias/gerar') {
            return enviar(res, 200, await alterar((c) => gerarRecorrencias(c, mesAtual, randomUUID)));
          }
          const idRec = url.match(/^\/recorrencias\/([^/]+)$/)?.[1];
          if (req.method === 'POST' && url === '/recorrencias') {
            const nova = { ...novaRecorrenciaSchema.parse(await corpo(req)), id: randomUUID() };
            await alterar((c) => {
              c.recorrencias.push(nova);
              aplicarRecorrencia(c, nova, mesAtual, randomUUID);
            });
            return enviar(res, 201, nova);
          }
          if (idRec && req.method === 'PUT') {
            const dados = novaRecorrenciaSchema.parse(await corpo(req));
            const atual = await alterar((c) => {
              const i = c.recorrencias.findIndex((r) => r.id === decodeURIComponent(idRec));
              if (i < 0) return null;
              const r = (c.recorrencias[i] = { ...dados, id: c.recorrencias[i].id });
              aplicarRecorrencia(c, r, mesAtual, randomUUID);
              return r;
            });
            return atual ? enviar(res, 200, atual) : enviar(res, 404, 'Conta fixa não encontrada');
          }
          if (idRec && req.method === 'DELETE') {
            await alterar((c) => removerRecorrencia(c, decodeURIComponent(idRec), mesAtual, params.get('manterLancamentos') === '1'));
            return enviar(res, 204);
          }

          // --- Investimentos ---
          const idInv = url.match(/^\/investimentos\/([^/]+)$/)?.[1];
          if (req.method === 'POST' && url === '/investimentos') {
            const novo = { ...novoInvestimentoSchema.parse(await corpo(req)), id: randomUUID() };
            await alterar((c) => c.investimentos.push(novo));
            return enviar(res, 201, novo);
          }
          if (idInv && req.method === 'PUT') {
            const dados = novoInvestimentoSchema.parse(await corpo(req));
            const atual = await alterar((c) => {
              const i = c.investimentos.findIndex((x) => x.id === decodeURIComponent(idInv));
              if (i < 0) return null;
              return (c.investimentos[i] = { ...dados, id: c.investimentos[i].id });
            });
            return atual ? enviar(res, 200, atual) : enviar(res, 404, 'Investimento não encontrado');
          }
          if (idInv && req.method === 'DELETE') {
            const id = decodeURIComponent(idInv);
            // As operações do ativo vão junto; lançamentos do Planejamento bloqueiam a exclusão.
            const emUso = await alterar((c) => {
              const n = c.lancamentos.filter((l) => l.investimentoId === id).length;
              if (n === 0) {
                c.investimentos = c.investimentos.filter((x) => x.id !== id);
                c.operacoes = c.operacoes.filter((o) => o.investimentoId !== id);
                c.proventos = c.proventos.filter((p) => p.investimentoId !== id);
              }
              return n;
            });
            return emUso
              ? enviar(res, 409, `Há ${emUso} lançamento(s) ligados a este investimento. Desvincule-os antes de excluir.`)
              : enviar(res, 204);
          }

          // --- Operações (compra/venda de ativos) ---
          const idOp = url.match(/^\/operacoes\/([^/]+)$/)?.[1];
          const validarAtivo = (c: Carteira, investimentoId: string) => {
            if (!c.investimentos.some((x) => x.id === investimentoId)) throw new ZodError([
              { code: 'custom', path: ['investimentoId'], message: 'Ativo não encontrado' },
            ]);
          };
          if (req.method === 'POST' && url === '/operacoes') {
            const nova = { ...novaOperacaoSchema.parse(await corpo(req)), id: randomUUID() };
            await alterar((c) => { validarAtivo(c, nova.investimentoId); c.operacoes.push(nova); });
            return enviar(res, 201, nova);
          }
          if (idOp && req.method === 'PUT') {
            const dados = novaOperacaoSchema.parse(await corpo(req));
            const atual = await alterar((c) => {
              validarAtivo(c, dados.investimentoId);
              const i = c.operacoes.findIndex((o) => o.id === decodeURIComponent(idOp));
              if (i < 0) return null;
              return (c.operacoes[i] = { ...dados, id: c.operacoes[i].id });
            });
            return atual ? enviar(res, 200, atual) : enviar(res, 404, 'Operação não encontrada');
          }
          if (idOp && req.method === 'DELETE') {
            await alterar((c) => (c.operacoes = c.operacoes.filter((o) => o.id !== decodeURIComponent(idOp))));
            return enviar(res, 204);
          }

          // --- Proventos ---
          const idPv = url.match(/^\/proventos\/([^/]+)$/)?.[1];
          if (req.method === 'POST' && url === '/proventos') {
            const novo = { ...novoProventoSchema.parse(await corpo(req)), id: randomUUID() };
            await alterar((c) => { validarAtivo(c, novo.investimentoId); c.proventos.push(novo); });
            return enviar(res, 201, novo);
          }
          if (idPv && req.method === 'PUT') {
            const dados = novoProventoSchema.parse(await corpo(req));
            const atual = await alterar((c) => {
              validarAtivo(c, dados.investimentoId);
              const i = c.proventos.findIndex((p) => p.id === decodeURIComponent(idPv));
              if (i < 0) return null;
              return (c.proventos[i] = { ...dados, id: c.proventos[i].id });
            });
            return atual ? enviar(res, 200, atual) : enviar(res, 404, 'Provento não encontrado');
          }
          if (idPv && req.method === 'DELETE') {
            await alterar((c) => (c.proventos = c.proventos.filter((p) => p.id !== decodeURIComponent(idPv))));
            return enviar(res, 204);
          }

          // --- Metas de alocação ---
          if (req.method === 'PUT' && url === '/metas') {
            const metas = metasSchema.parse(await corpo(req));
            await alterar((c) => (c.metas = metas));
            return enviar(res, 200, metas);
          }

          // --- Importação em lote (tudo ou nada) ---
          if (req.method === 'POST' && url === '/importacao') {
            const imp = importacaoSchema.parse(await corpo(req));
            const total = await alterar((c) => {
              const ids = new Map<string, string>();
              for (const { chave, ...inv } of imp.investimentos) {
                const novo = { ...inv, id: randomUUID() };
                c.investimentos.push(novo);
                ids.set(chave, novo.id);
              }
              const resolver = (id: string) => {
                const r = ids.get(id) ?? id;
                validarAtivo(c, r);
                return r;
              };
              for (const o of imp.operacoes) c.operacoes.push({ ...o, investimentoId: resolver(o.investimentoId), id: randomUUID() });
              for (const p of imp.proventos) c.proventos.push({ ...p, investimentoId: resolver(p.investimentoId), id: randomUUID() });
              return { investimentos: imp.investimentos.length, operacoes: imp.operacoes.length, proventos: imp.proventos.length };
            });
            return enviar(res, 201, total);
          }

          enviar(res, 404, 'Rota não encontrada');
        } catch (e) {
          if (e instanceof ZodError) return enviar(res, 400, e.issues.map((i) => `${i.path.join('.')}: ${i.message}`).join('\n'));
          enviar(res, 500, String((e as Error).message ?? e));
        }
      });
    },
  };
}
