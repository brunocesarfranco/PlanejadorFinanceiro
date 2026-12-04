import { inferirTipo } from '../src/domain/importacao';
import type { ProventoLido, TipoProvento } from '../src/domain/schema';

/**
 * Leitura de uma carteira pública do Investidor10 (link "wallet/public/<id>?h=<hash>").
 * Usa a mesma API JSON que a página pública consome; não é uma API oficial e pode mudar.
 * Só lê: nada é enviado ao Investidor10 além do id e do hash do próprio link.
 */

const BASE = 'https://investidor10.com.br/wallet/api/proxy/wallet-app';

export function lerLink(link: string): { id: string; hash: string } {
  const u = new URL(link);
  if (u.hostname !== 'investidor10.com.br') throw new Error('O link deve ser de investidor10.com.br');
  const id = u.pathname.match(/\/wallet\/public\/(\d+)/)?.[1];
  const hash = u.searchParams.get('h');
  if (!id || !hash || !/^[a-f0-9]{16,64}$/i.test(hash)) throw new Error('Link público inválido. Use o link de compartilhamento da carteira (…/wallet/public/<id>?h=…).');
  return { id, hash };
}

type ItemProvento = {
  ticker: string;
  category: string;
  qty: number | string | null;
  type: string;
  date_with_original?: string;
  date_payment: string;
  net_total_original: number;
  total_original: number;
};

const iso = (br: string) => br.split('/').reverse().join('-');

function tipoProvento(tipo: string, categoria: string): TipoProvento {
  if (/jscp|jcp|juros/i.test(tipo)) return 'jcp';
  if (/rend\.? ?trib/i.test(tipo)) return 'outros';
  if (/amortiza/i.test(tipo)) return 'amortizacao';
  if (/rendimento/i.test(tipo) || /fii/i.test(categoria)) return 'rendimento';
  if (/dividend/i.test(tipo)) return 'dividendo';
  return 'outros';
}

/** Todos os proventos da carteira (pagos e a receber), com valor líquido. */
export async function buscarProventos(link: string): Promise<ProventoLido[]> {
  const { id, hash } = lerLink(link);
  const url = `${BASE}/earnings/list/${id}?start=0&length=-1&period_date=2000-01-01%2C2100-12-31&order_column=date_payment&order_dir=asc&hash=${hash}`;
  const r = await fetch(url, { headers: { 'User-Agent': 'Mozilla/5.0', Accept: 'application/json' }, signal: AbortSignal.timeout(20_000) });
  if (!r.ok) throw new Error(`Investidor10 respondeu ${r.status}. Confira se a carteira continua pública.`);
  const corpo = (await r.json()) as { table?: { data?: ItemProvento[] } };
  const itens = corpo.table?.data;
  if (!Array.isArray(itens)) throw new Error('Resposta inesperada do Investidor10.');
  return itens
    .filter((x) => x.ticker && x.date_payment && x.net_total_original > 0)
    .map((x) => {
      const liquido = Math.round(x.net_total_original * 100);
      const bruto = Math.round(x.total_original * 100);
      const qtd = Number(x.qty);
      return {
        nome: x.ticker.toUpperCase(),
        tipo: inferirTipo(x.category, x.ticker.toUpperCase()),
        tipoProvento: tipoProvento(x.type, x.category),
        data: iso(x.date_payment),
        ...(x.date_with_original && /^\d{4}-\d{2}-\d{2}$/.test(x.date_with_original) ? { dataCom: x.date_with_original } : {}),
        ...(qtd > 0 ? { quantidade: qtd } : {}),
        valorCentavos: Math.max(liquido, 1),
        ...(bruto > liquido ? { valorBrutoCentavos: bruto } : {}),
      };
    });
}
