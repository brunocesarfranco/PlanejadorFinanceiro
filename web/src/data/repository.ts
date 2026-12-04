import {
  carteiraSchema,
  cdiSchema,
  cotacoesSchema,
  historicoSchema,
  proventosLidosSchema,
  investimentoSchema,
  operacaoSchema,
  metasSchema,
  proventoSchema,
  lancamentoSchema,
  recorrenciaSchema,
  sessaoSchema,
  type Carteira,
  type Cotacoes,
  type Historico,
  type ProventoLido,
  type SerieCdi,
  type Credenciais,
  type Investimento,
  type Importacao,
  type Metas,
  type NovaOperacao,
  type NovoProvento,
  type Provento,
  type Operacao,
  type Lancamento,
  type NovoInvestimento,
  type NovoLancamento,
  type NovaRecorrencia,
  type Recorrencia,
  type Sessao,
} from '../domain/schema';

/** Fronteira de dados do app. Hoje: dev-api do Vite. Depois: API .NET com o mesmo contrato. */
export interface FinanceRepository {
  carregar(): Promise<Carteira>;
  criar(novo: NovoLancamento): Promise<Lancamento>;
  atualizar(id: string, dados: NovoLancamento): Promise<Lancamento>;
  remover(id: string): Promise<void>;
  criarRecorrencia(nova: NovaRecorrencia): Promise<Recorrencia>;
  atualizarRecorrencia(id: string, dados: NovaRecorrencia): Promise<Recorrencia>;
  /** `manterLancamentos`: só desliga os lançamentos da conta, sem apagar os previstos. */
  removerRecorrencia(id: string, manterLancamentos?: boolean): Promise<void>;
  /** Completa os meses que faltam até o horizonte (12 meses) de todas as contas fixas. */
  gerarRecorrencias(): Promise<{ criados: number }>;
  criarInvestimento(novo: NovoInvestimento): Promise<Investimento>;
  atualizarInvestimento(id: string, dados: NovoInvestimento): Promise<Investimento>;
  removerInvestimento(id: string): Promise<void>;
  criarOperacao(nova: NovaOperacao): Promise<Operacao>;
  atualizarOperacao(id: string, dados: NovaOperacao): Promise<Operacao>;
  removerOperacao(id: string): Promise<void>;
  criarProvento(novo: NovoProvento): Promise<Provento>;
  atualizarProvento(id: string, dados: NovoProvento): Promise<Provento>;
  removerProvento(id: string): Promise<void>;
  salvarMetas(metas: Metas): Promise<Metas>;
  importar(dados: Importacao): Promise<{ investimentos: number; operacoes: number; proventos: number }>;
  cotacoes(b3: string[], cripto: string[], atualizar?: boolean): Promise<Cotacoes>;
  cdi(desde: string, atualizar?: boolean): Promise<SerieCdi>;
  /** Fechamentos diários (ativos e índices como IBOV) e IPCA mensal desde `desde`. */
  historico(b: { b3: string[]; cripto: string[]; indices: string[] }, desde: string, atualizar?: boolean): Promise<Historico>;
  /** Proventos de uma carteira pública do Investidor10 (somente leitura). */
  proventosInvestidor10(link: string): Promise<ProventoLido[]>;
}

export interface AuthRepository {
  sessaoSalva(): Sessao | null;
  entrar(c: Credenciais, lembrar: boolean): Promise<Sessao>;
  sair(): Promise<void>;
  /** Chamado quando a API responde 401: a sessão salva já foi descartada. */
  aoExpirar(fn: () => void): void;
}

export class NaoAutorizado extends Error {}

const base = import.meta.env.VITE_API_URL ?? '/api';
const CHAVE = 'financas.sessao';
let sessao: Sessao | null = lerSessao();
let expirou: () => void = () => {};

function lerSessao(): Sessao | null {
  const bruto = localStorage.getItem(CHAVE) ?? sessionStorage.getItem(CHAVE);
  const r = bruto ? sessaoSchema.safeParse(JSON.parse(bruto)) : null;
  return r?.success ? r.data : null;
}

function limparSessao() {
  sessao = null;
  localStorage.removeItem(CHAVE);
  sessionStorage.removeItem(CHAVE);
}

async function http(caminho: string, init?: RequestInit): Promise<unknown> {
  const r = await fetch(base + caminho, {
    ...init,
    headers: {
      'Content-Type': 'application/json',
      ...(sessao ? { Authorization: `Bearer ${sessao.token}` } : {}),
      ...init?.headers,
    },
  });
  if (r.status === 401 && !caminho.startsWith('/auth/login')) {
    limparSessao();
    expirou();
    throw new NaoAutorizado((await r.text()) || 'Sessão expirada');
  }
  if (!r.ok) throw new Error((await r.text()) || `${r.status} ${r.statusText}`);
  return r.status === 204 ? undefined : r.json();
}

const json = (method: string, dados: unknown): RequestInit => ({ method, body: JSON.stringify(dados) });
const id = (x: string) => encodeURIComponent(x);

export const repo: FinanceRepository = {
  carregar: async () => carteiraSchema.parse(await http('/carteira')),
  criar: async (novo) => lancamentoSchema.parse(await http('/lancamentos', json('POST', novo))),
  atualizar: async (i, dados) => lancamentoSchema.parse(await http(`/lancamentos/${id(i)}`, json('PUT', dados))),
  remover: async (i) => void (await http(`/lancamentos/${id(i)}`, { method: 'DELETE' })),
  criarRecorrencia: async (nova) => recorrenciaSchema.parse(await http('/recorrencias', json('POST', nova))),
  atualizarRecorrencia: async (i, dados) => recorrenciaSchema.parse(await http(`/recorrencias/${id(i)}`, json('PUT', dados))),
  removerRecorrencia: async (i, manter) => void (await http(`/recorrencias/${id(i)}${manter ? '?manterLancamentos=1' : ''}`, { method: 'DELETE' })),
  gerarRecorrencias: async () => (await http('/recorrencias/gerar', { method: 'POST' })) as { criados: number },
  criarInvestimento: async (novo) => investimentoSchema.parse(await http('/investimentos', json('POST', novo))),
  atualizarInvestimento: async (i, dados) =>
    investimentoSchema.parse(await http(`/investimentos/${id(i)}`, json('PUT', dados))),
  removerInvestimento: async (i) => void (await http(`/investimentos/${id(i)}`, { method: 'DELETE' })),
  criarOperacao: async (nova) => operacaoSchema.parse(await http('/operacoes', json('POST', nova))),
  atualizarOperacao: async (i, dados) => operacaoSchema.parse(await http(`/operacoes/${id(i)}`, json('PUT', dados))),
  removerOperacao: async (i) => void (await http(`/operacoes/${id(i)}`, { method: 'DELETE' })),
  criarProvento: async (novo) => proventoSchema.parse(await http('/proventos', json('POST', novo))),
  atualizarProvento: async (i, dados) => proventoSchema.parse(await http(`/proventos/${id(i)}`, json('PUT', dados))),
  removerProvento: async (i) => void (await http(`/proventos/${id(i)}`, { method: 'DELETE' })),
  salvarMetas: async (metas) => metasSchema.parse(await http('/metas', json('PUT', metas))),
  importar: async (dados) => (await http('/importacao', json('POST', dados))) as { investimentos: number; operacoes: number; proventos: number },
  cotacoes: async (b3, cripto, atualizar) => {
    const q = new URLSearchParams({ b3: b3.join(','), cripto: cripto.join(',') });
    if (atualizar) q.set('atualizar', '1');
    return cotacoesSchema.parse(await http(`/mercado/cotacoes?${q}`));
  },
  cdi: async (desde, atualizar) => cdiSchema.parse(await http(`/mercado/cdi?desde=${desde}${atualizar ? '&atualizar=1' : ''}`)),
  historico: async ({ b3, cripto, indices }, desde, atualizar) => {
    const q = new URLSearchParams({ b3: b3.join(','), cripto: cripto.join(','), indices: indices.join(','), desde });
    if (atualizar) q.set('atualizar', '1');
    return historicoSchema.parse(await http(`/mercado/historico?${q}`));
  },
  proventosInvestidor10: async (link) =>
    proventosLidosSchema.parse(await http(`/integracoes/investidor10/proventos?${new URLSearchParams({ link })}`)),
};

export const auth: AuthRepository = {
  sessaoSalva: () => sessao,
  entrar: async (c, lembrar) => {
    const s = sessaoSchema.parse(await http('/auth/login', json('POST', c)));
    sessao = s;
    (lembrar ? localStorage : sessionStorage).setItem(CHAVE, JSON.stringify(s));
    return s;
  },
  sair: async () => {
    try {
      await http('/auth/logout', { method: 'POST' });
    } catch {
      // sair localmente mesmo se a API falhar
    } finally {
      limparSessao();
    }
  },
  aoExpirar: (fn) => void (expirou = fn),
};
