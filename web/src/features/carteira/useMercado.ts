import { useCallback, useEffect, useState } from 'react';
import { repo } from '../../data/repository';
import { codigoDe, tiposCotados, type Mercado } from '../../domain/investimentos';
import type { Carteira, Historico } from '../../domain/schema';

export type EstadoMercado = {
  mercado: Mercado;
  /** Fechamentos diários e índices (IBOV, IVVB11, IPCA), para a rentabilidade no tempo. */
  historico: Historico | null;
  carregando: boolean;
  carregandoHistorico: boolean;
  erro: string | null;
  /** Código -> motivo, para ativos sem cotação. */
  semCotacao: Record<string, string>;
  atualizadoEm: Date | null;
  atualizar(): void;
};

/** Índices de referência buscados junto com o histórico. */
export const INDICES = ['IBOV', 'IVVB11', 'IPCA'];

/** Busca cotações, CDI e histórico para a carteira. Falha não bloqueia a tela. */
export function useMercado(c: Carteira): EstadoMercado {
  const b3 = [...new Set(c.investimentos.filter((i) => tiposCotados.includes(i.tipo) && i.tipo !== 'cripto').map(codigoDe))].sort();
  const cripto = [...new Set(c.investimentos.filter((i) => i.tipo === 'cripto').map(codigoDe))].sort();
  const primeira = [
    ...c.operacoes.map((o) => o.data),
    ...c.investimentos.filter((i) => i.saldoBaseCentavos > 0).map((i) => i.dataBase),
  ].sort()[0];
  const chave = `${b3.join(',')}|${cripto.join(',')}|${primeira ?? ''}`;

  const [estado, setEstado] = useState<Omit<EstadoMercado, 'atualizar'>>({
    mercado: {}, historico: null, carregando: true, carregandoHistorico: true, erro: null, semCotacao: {}, atualizadoEm: null,
  });

  const carregar = useCallback(async (forcar: boolean) => {
    setEstado((e) => ({ ...e, carregando: true, carregandoHistorico: true, erro: null }));
    // O histórico é mais pesado: chega depois, sem segurar cotações e CDI.
    const hist = primeira
      ? repo.historico({ b3, cripto, indices: INDICES }, primeira, forcar).catch(() => null)
      : Promise.resolve(null);
    void hist.then((historico) => setEstado((e) => ({ ...e, historico, carregandoHistorico: false })));
    const [cot, cdi] = await Promise.allSettled([
      b3.length || cripto.length ? repo.cotacoes(b3, cripto, forcar) : Promise.resolve({ cotacoes: {}, erros: {} }),
      primeira ? repo.cdi(primeira, forcar) : Promise.resolve(undefined),
    ]);
    const falhas = [cot, cdi].filter((r) => r.status === 'rejected').map((r) => String((r as PromiseRejectedResult).reason?.message ?? r));
    setEstado((e) => ({
      ...e,
      mercado: {
        cotacoes: cot.status === 'fulfilled' ? cot.value.cotacoes : undefined,
        cdi: cdi.status === 'fulfilled' ? cdi.value : undefined,
      },
      semCotacao: cot.status === 'fulfilled' ? cot.value.erros : {},
      carregando: false,
      erro: falhas.length ? `Não foi possível buscar dados de mercado: ${falhas.join('; ')}` : null,
      atualizadoEm: new Date(),
    }));
  }, [chave]);

  useEffect(() => void carregar(false), [carregar]);

  return { ...estado, atualizar: () => void carregar(true) };
}
