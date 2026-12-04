import type { Cotacao, Cotacoes, SerieCdi } from '../src/domain/schema';

/**
 * Dados de mercado de fontes públicas, sem chave:
 * - B3 (ações, FIIs, ETFs): Yahoo Finance (endpoint de gráfico, não oficial).
 * - Cripto: CoinGecko.
 * - CDI diário: Banco Central (SGS, série 12).
 * Cache em memória para não martelar as fontes.
 */

const MIN = 60_000;
const cache = new Map<string, { ate: number; valor: unknown }>();

async function emCache<T>(chave: string, ttl: number, forcar: boolean, fn: () => Promise<T>): Promise<T> {
  const c = cache.get(chave);
  if (!forcar && c && c.ate > Date.now()) return c.valor as T;
  const valor = await fn();
  cache.set(chave, { ate: Date.now() + ttl, valor });
  return valor;
}

async function json(url: string): Promise<unknown> {
  const r = await fetch(url, { headers: { 'User-Agent': 'Mozilla/5.0', Accept: 'application/json' }, signal: AbortSignal.timeout(10_000) });
  if (!r.ok) throw new Error(`${r.status} ${r.statusText}`);
  return r.json();
}

export const codigoValido = (c: string) => /^[A-Z0-9]{2,12}$/.test(c);

type YahooChart = {
  chart: {
    result: { meta: { regularMarketPrice?: number; chartPreviousClose?: number; regularMarketTime?: number } }[] | null;
    error: { description?: string } | null;
  };
};

async function cotacaoB3(codigo: string): Promise<Cotacao> {
  const d = (await json(`https://query1.finance.yahoo.com/v8/finance/chart/${codigo}.SA?range=1d&interval=1d`)) as YahooChart;
  const meta = d.chart.result?.[0]?.meta;
  if (!meta?.regularMarketPrice) throw new Error(d.chart.error?.description ?? 'Sem cotação');
  const ant = meta.chartPreviousClose;
  return {
    preco: meta.regularMarketPrice,
    variacaoDia: ant ? meta.regularMarketPrice / ant - 1 : null,
    atualizadoEm: new Date((meta.regularMarketTime ?? Date.now() / 1000) * 1000).toISOString(),
    fonte: 'Yahoo Finance',
  };
}

/** Código -> id da CoinGecko. */
const idsCripto: Record<string, string> = {
  BTC: 'bitcoin', ETH: 'ethereum', SOL: 'solana', BNB: 'binancecoin', XRP: 'ripple', ADA: 'cardano',
  DOGE: 'dogecoin', LTC: 'litecoin', DOT: 'polkadot', AVAX: 'avalanche-2', LINK: 'chainlink', USDT: 'tether', USDC: 'usd-coin',
};

async function cotacoesCripto(codigos: string[], saida: Cotacoes) {
  const ids = codigos.map((c) => idsCripto[c]).filter(Boolean);
  for (const c of codigos) if (!idsCripto[c]) saida.erros[c] = 'Cripto não suportada';
  if (!ids.length) return;
  const d = (await json(
    `https://api.coingecko.com/api/v3/simple/price?ids=${ids.join(',')}&vs_currencies=brl&include_24hr_change=true&include_last_updated_at=true`,
  )) as Record<string, { brl?: number; brl_24h_change?: number; last_updated_at?: number }>;
  for (const c of codigos) {
    const x = d[idsCripto[c]];
    if (!idsCripto[c]) continue;
    if (!x?.brl) { saida.erros[c] = 'Sem cotação'; continue; }
    saida.cotacoes[c] = {
      preco: x.brl,
      variacaoDia: x.brl_24h_change === undefined ? null : x.brl_24h_change / 100,
      atualizadoEm: new Date((x.last_updated_at ?? Date.now() / 1000) * 1000).toISOString(),
      fonte: 'CoinGecko',
    };
  }
}

export async function buscarCotacoes(b3: string[], cripto: string[], forcar: boolean): Promise<Cotacoes> {
  const saida: Cotacoes = { cotacoes: {}, erros: {} };
  await Promise.all([
    ...b3.map(async (c) => {
      try {
        saida.cotacoes[c] = await emCache(`b3:${c}`, 15 * MIN, forcar, () => cotacaoB3(c));
      } catch (e) {
        saida.erros[c] = (e as Error).message;
      }
    }),
    cripto.length
      ? emCache(`cripto:${cripto.sort().join(',')}`, 5 * MIN, forcar, async () => {
          const s: Cotacoes = { cotacoes: {}, erros: {} };
          await cotacoesCripto(cripto, s);
          return s;
        }).then((s) => { Object.assign(saida.cotacoes, s.cotacoes); Object.assign(saida.erros, s.erros); })
          .catch((e: Error) => { for (const c of cripto) saida.erros[c] = e.message; })
      : Promise.resolve(),
  ]);
  return saida;
}

const br = (iso: string) => iso.split('-').reverse().join('/');

/** CDI diário desde `desde` (AAAA-MM-DD) até hoje. */
export function buscarCdi(desde: string, forcar: boolean): Promise<SerieCdi> {
  return emCache(`cdi:${desde}`, 6 * 60 * MIN, forcar, async () => {
    const d = new Date();
    const hoje = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
    const linhas = (await json(
      `https://api.bcb.gov.br/dados/serie/bcdata.sgs.12/dados?formato=json&dataInicial=${br(desde)}&dataFinal=${br(hoje)}`,
    )) as { data: string; valor: string }[];
    return linhas.map((l) => ({ data: l.data.split('/').reverse().join('-'), taxa: Number(l.valor) }));
  });
}

// --- Histórico (rentabilidade no tempo) ---

type YahooSerie = {
  chart: {
    result: { meta: { gmtoffset?: number }; timestamp?: number[]; indicators: { quote: { close: (number | null)[] }[] } }[] | null;
    error: { description?: string } | null;
  };
};

/** Fechamentos diários [data, preço] de um símbolo do Yahoo desde `desde`. */
async function serieYahoo(simbolo: string, desde: string): Promise<[string, number][]> {
  const p1 = Math.floor(new Date(`${desde}T00:00:00Z`).getTime() / 1000) - 7 * 86400;
  const p2 = Math.floor(Date.now() / 1000) + 86400;
  const d = (await json(`https://query1.finance.yahoo.com/v8/finance/chart/${encodeURIComponent(simbolo)}?period1=${p1}&period2=${p2}&interval=1d`)) as YahooSerie;
  const r = d.chart.result?.[0];
  if (!r?.timestamp?.length) throw new Error(d.chart.error?.description ?? 'Sem histórico');
  const off = r.meta.gmtoffset ?? 0;
  const close = r.indicators.quote[0]?.close ?? [];
  const saida: [string, number][] = [];
  r.timestamp.forEach((t, i) => {
    const v = close[i];
    if (v === null || v === undefined || !Number.isFinite(v)) return;
    const dia = new Date((t + off) * 1000).toISOString().slice(0, 10);
    if (saida.at(-1)?.[0] === dia) saida[saida.length - 1] = [dia, v];
    else saida.push([dia, v]);
  });
  return saida;
}

/** Índices de mercado suportados -> símbolo no Yahoo. */
const indicesYahoo: Record<string, string> = { IBOV: '^BVSP', IVVB11: 'IVVB11.SA', SMLL: 'SMAL11.SA' };

/** Cripto em reais: par em dólar × câmbio do dia (o Yahoo não tem os pares em BRL). */
async function serieCripto(codigo: string, desde: string): Promise<[string, number][]> {
  const [usd, cambio] = await Promise.all([serieYahoo(`${codigo}-USD`, desde), emCache(`h:USDBRL:${desde}`, 6 * 60 * MIN, false, () => serieYahoo('BRL=X', desde))]);
  const fx = new Map(cambio);
  let ultimo = cambio[0]?.[1];
  const saida: [string, number][] = [];
  for (const [d, v] of usd) {
    ultimo = fx.get(d) ?? ultimo;
    if (ultimo) saida.push([d, v * ultimo]);
  }
  return saida;
}

export type Historico = { precos: Record<string, [string, number][]>; erros: Record<string, string>; ipca: { mes: string; taxa: number }[] };

/** Fechamentos diários de ativos da B3, cripto e índices, mais o IPCA mensal (BCB SGS 433). */
export async function buscarHistorico(b3: string[], cripto: string[], indices: string[], desde: string, forcar: boolean): Promise<Historico> {
  const saida: Historico = { precos: {}, erros: {}, ipca: [] };
  const ttl = 6 * 60 * MIN;
  const tarefa = async (codigo: string, fn: () => Promise<[string, number][]>) => {
    try { saida.precos[codigo] = await emCache(`h:${codigo}:${desde}`, ttl, forcar, fn); }
    catch (e) { saida.erros[codigo] = (e as Error).message; }
  };
  await Promise.all([
    ...b3.map((c) => tarefa(c, () => serieYahoo(`${c}.SA`, desde))),
    ...cripto.map((c) => tarefa(c, () => serieCripto(c, desde))),
    ...indices.filter((i) => indicesYahoo[i]).map((i) => tarefa(i, () => serieYahoo(indicesYahoo[i], desde))),
    indices.includes('IPCA')
      ? emCache(`h:IPCA:${desde}`, ttl, forcar, async () => {
          const linhas = (await json(`https://api.bcb.gov.br/dados/serie/bcdata.sgs.433/dados?formato=json&dataInicial=${br(desde)}`)) as { data: string; valor: string }[];
          return linhas.map((l) => ({ mes: `${l.data.slice(6)}-${l.data.slice(3, 5)}`, taxa: Number(l.valor) }));
        }).then((x) => void (saida.ipca = x)).catch((e: Error) => void (saida.erros.IPCA = e.message))
      : Promise.resolve(),
  ]);
  return saida;
}
