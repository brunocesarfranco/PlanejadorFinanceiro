import { useMemo, useState } from 'react';
import { repo } from '../../data/repository';
import { resumirCarteira, type Posicao } from '../../domain/investimentos';
import { calcularDesempenho } from '../../domain/rentabilidade';
import { formatarQuantidade, formatarReais, hoje } from '../../domain/money';
import { calcularMeses } from '../../domain/saldo';
import { nomeProvento, nomeTipo, type Carteira, type Importacao, type Investimento, type NovaOperacao, type NovoInvestimento, type NovoProvento, type Operacao, type Provento } from '../../domain/schema';
import { Variacao } from '../../ui/Card';
import { Icone } from '../../ui/icons';
import { Modal } from '../../ui/Modal';
import { Valor } from '../../ui/Valor';
import { Analise } from './abas/Analise';
import { Operacoes } from './abas/Operacoes';
import { Patrimonio } from './abas/Patrimonio';
import { Posicoes } from './abas/Posicoes';
import { Proventos } from './abas/Proventos';
import { Rentabilidade } from './abas/Rentabilidade';
import { Resumo } from './abas/Resumo';
import { abas, dataBr, type Aba, type CtxCarteira } from './comum';
import { ImportarModal } from './ImportarModal';
import { InvestimentoForm } from './InvestimentoForm';
import { OperacaoForm } from './OperacaoForm';
import { ProventoForm } from './ProventoForm';
import { useMercado } from './useMercado';

type Props = { carteira: Carteira; aba: Aba; executar(acao: () => Promise<unknown>): Promise<boolean> };

const semId = (i: Investimento): NovoInvestimento => {
  const r: Partial<Investimento> = { ...i };
  delete r.id;
  return r as NovoInvestimento;
};

const componentes: Record<Aba, (c: CtxCarteira) => React.ReactNode> = {
  resumo: Resumo, posicoes: Posicoes, proventos: Proventos, patrimonio: Patrimonio, rentabilidade: Rentabilidade, analise: Analise, operacoes: Operacoes,
};

export function CarteiraView({ carteira, aba, executar }: Props) {
  const ref = hoje();
  const meses = useMemo(() => calcularMeses(carteira), [carteira]);
  const mercado = useMercado(carteira);
  const resumo = useMemo(() => resumirCarteira(carteira, ref, mercado.mercado), [carteira, ref, mercado.mercado]);
  const desempenho = useMemo(
    () => (mercado.carregando || mercado.carregandoHistorico ? null
      : calcularDesempenho(carteira, ref, mercado.historico ?? undefined, mercado.mercado, new Map(resumo.posicoes.map((p) => [p.inv.id, p.atual])))),
    [carteira, ref, mercado.carregando, mercado.carregandoHistorico, mercado.historico, mercado.mercado, resumo],
  );

  const [editando, setEditando] = useState<Investimento | 'novo' | null>(null);
  /** Operação em edição: nova (opcionalmente já com o ativo) ou existente. */
  const [operando, setOperando] = useState<{ op?: Operacao; investimentoId?: string } | null>(null);
  const [provento, setProvento] = useState<{ p?: Provento; investimentoId?: string } | null>(null);
  const [historico, setHistorico] = useState<string | null>(null);
  const [importando, setImportando] = useState(false);
  const posHistorico = historico ? resumo.posicoes.find((p) => p.inv.id === historico) : undefined;
  const pvsHistorico = historico ? carteira.proventos.filter((p) => p.investimentoId === historico).sort((a, b) => b.data.localeCompare(a.data)) : [];

  const salvarAtivo = async (d: NovoInvestimento) => {
    const ok = await executar(() => (editando && editando !== 'novo' ? repo.atualizarInvestimento(editando.id, d) : repo.criarInvestimento(d)));
    if (ok) setEditando(null);
  };
  const salvarOperacao = async (dados: NovaOperacao, novoAtivo?: NovoInvestimento) => {
    const ok = await executar(async () => {
      const investimentoId = novoAtivo ? (await repo.criarInvestimento(novoAtivo)).id : dados.investimentoId;
      const op = { ...dados, investimentoId };
      return operando?.op ? repo.atualizarOperacao(operando.op.id, op) : repo.criarOperacao(op);
    });
    if (ok) setOperando(null);
  };
  const salvarProvento = async (d: NovoProvento) => {
    const ok = await executar(() => (provento?.p ? repo.atualizarProvento(provento.p.id, d) : repo.criarProvento(d)));
    if (ok) setProvento(null);
  };
  const importar = (d: Importacao) => executar(() => repo.importar(d));

  const ctx: CtxCarteira = {
    carteira, resumo, mercado, meses, ref, executar, desempenho,
    novaOperacao: (investimentoId) => setOperando({ investimentoId }),
    editarOperacao: (op) => setOperando({ op }),
    removerOperacao: (o) =>
      void (confirm(`Excluir a ${o.tipo} de ${formatarReais(o.valorCentavos)} em ${dataBr(o.data)}?`) && executar(() => repo.removerOperacao(o.id))),
    editarAtivo: (i) => setEditando(i),
    removerAtivo: (p: Posicao) =>
      void (confirm(`Excluir o ativo "${p.inv.nome}"${p.operacoes.length ? ` e suas ${p.operacoes.length} operação(ões)` : ''}?`) &&
        executar(() => repo.removerInvestimento(p.inv.id))),
    verHistorico: setHistorico,
    novoProvento: (investimentoId) => setProvento({ investimentoId }),
    editarProvento: (p) => setProvento({ p }),
    removerProvento: (p) =>
      void (confirm(`Excluir o provento de ${formatarReais(p.valorCentavos)} em ${dataBr(p.data)}?`) && executar(() => repo.removerProvento(p.id))),
    importar: () => setImportando(true),
  };
  const Conteudo = componentes[aba];

  return (
    <div className="pagina">
      <header className="pagina-topo">
        <div>
          <h1>Carteira</h1>
          <p className="mudo mercado-status">
            {mercado.carregando ? <><span className="spinner pequeno" />Atualizando cotações…</>
              : mercado.atualizadoEm ? <>Cotações de {mercado.atualizadoEm.toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' })} · Yahoo Finance, CoinGecko e CDI do Banco Central</>
              : null}
            <button className="link" onClick={mercado.atualizar} disabled={mercado.carregando}>Atualizar</button>
          </p>
        </div>
        <div className="acoes-topo">
          <button onClick={() => setImportando(true)}><Icone nome="tabela" />Importar</button>
          <button onClick={() => setEditando('novo')}><Icone nome="mais" />Novo ativo</button>
          <button className="primario" onClick={() => setOperando({})}><Icone nome="mais" />Nova operação</button>
        </div>
      </header>

      <nav className="abas" aria-label="Seções da carteira">
        {abas.map((a) => (
          <a key={a.id} href={`#/carteira/${a.id}`} className={a.id === aba ? 'ativa' : ''} aria-current={a.id === aba ? 'page' : undefined}><Icone nome={a.icone} tamanho={16} />{a.nome}</a>
        ))}
      </nav>

      {(mercado.erro || Object.keys(mercado.semCotacao).length > 0) && (
        <div className="alerta" role="status">
          <Icone nome="alerta" />
          <span>
            {mercado.erro ?? `Sem cotação para: ${Object.entries(mercado.semCotacao).map(([c, m]) => `${c} (${m})`).join(', ')}. Esses ativos usam o valor aplicado ou o valor informado à mão.`}
          </span>
        </div>
      )}

      <Conteudo {...ctx} />

      {posHistorico && !operando && !provento && (
        <Modal largo titulo={posHistorico.inv.nome} subtitulo={`${nomeTipo[posHistorico.inv.tipo]} · ${posHistorico.operacoes.length} operação(ões) · ${pvsHistorico.length} provento(s)`} onFechar={() => setHistorico(null)}>
          <div className="modal-corpo">
            <dl className="resumo-ativo">
              {posHistorico.quantidade !== null && <div><dt>Quantidade</dt><dd className="num">{formatarQuantidade(posHistorico.quantidade)}</dd></div>}
              {posHistorico.precoMedio !== null && <div><dt>Preço médio</dt><dd><Valor v={Math.round(posHistorico.precoMedio)} /></dd></div>}
              <div><dt>Valor aplicado</dt><dd><Valor v={posHistorico.aplicado} /></dd></div>
              {posHistorico.precoAtual !== null && <div><dt>Preço atual</dt><dd><Valor v={Math.round(posHistorico.precoAtual)} /></dd></div>}
              <div><dt>Saldo</dt><dd><Valor v={posHistorico.atual} /></dd></div>
              {posHistorico.proventos > 0 && <div><dt>Proventos</dt><dd><Valor v={posHistorico.proventos} /></dd></div>}
              {posHistorico.rentabilidadeTotal !== null && <div><dt>Rentabilidade</dt><dd><Variacao x={posHistorico.rentabilidadeTotal} /></dd></div>}
              <div className="acoes-ativo">
                <button onClick={() => setProvento({ investimentoId: posHistorico.inv.id })}><Icone nome="mais" />Provento</button>
                <button className="primario" onClick={() => setOperando({ investimentoId: posHistorico.inv.id })}><Icone nome="mais" />Operação</button>
              </div>
            </dl>
            <h3 className="sub">Operações</h3>
            <div className="scroll">
              <table className="tabela compacta">
                <thead>
                  <tr><th>Data</th><th>Operação</th><th className="dir">Quantidade</th><th className="dir">Preço unitário</th><th className="dir">Taxas</th><th className="dir">Total</th><th className="acoes"><span className="sr">Ações</span></th></tr>
                </thead>
                <tbody>
                  {posHistorico.operacoes.map((o) => (
                    <tr key={o.id}>
                      <td className="data">{dataBr(o.data)}</td>
                      <td><span className={`chip ${o.tipo}`}>{o.tipo === 'compra' ? 'Compra' : 'Venda'}</span></td>
                      <td className="dir num">{o.quantidade ? formatarQuantidade(o.quantidade) : '—'}</td>
                      <td className="dir">{o.quantidade ? <Valor v={Math.round(o.valorCentavos / o.quantidade)} /> : <span className="mudo">—</span>}</td>
                      <td className="dir">{o.taxasCentavos ? <Valor v={o.taxasCentavos} /> : <span className="mudo">—</span>}</td>
                      <td className="dir"><Valor v={o.tipo === 'compra' ? o.valorCentavos : -o.valorCentavos} cor sinal /></td>
                      <td className="acoes">
                        <button className="icone" onClick={() => setOperando({ op: o })} aria-label="Editar operação" title="Editar"><Icone nome="editar" tamanho={16} /></button>
                        <button className="icone perigo" onClick={() => ctx.removerOperacao(o)} aria-label="Excluir operação" title="Excluir"><Icone nome="lixo" tamanho={16} /></button>
                      </td>
                    </tr>
                  ))}
                  {posHistorico.operacoes.length === 0 && <tr><td colSpan={7} className="vazio">Nenhuma operação registrada.</td></tr>}
                </tbody>
              </table>
            </div>
            {pvsHistorico.length > 0 && (
              <>
                <h3 className="sub">Proventos</h3>
                <div className="scroll">
                  <table className="tabela compacta">
                    <thead><tr><th>Pagamento</th><th>Data com</th><th>Tipo</th><th className="dir">Quantidade</th><th className="dir">Valor</th><th className="acoes"><span className="sr">Ações</span></th></tr></thead>
                    <tbody>
                      {pvsHistorico.map((p) => (
                        <tr key={p.id} className={p.data > ref ? 'futuro' : ''}>
                          <td className="data">{dataBr(p.data)}</td>
                          <td className="data">{p.dataCom ? dataBr(p.dataCom) : '—'}</td>
                          <td><span className="chip">{nomeProvento[p.tipo]}</span></td>
                          <td className="dir num">{p.quantidade ? formatarQuantidade(p.quantidade) : '—'}</td>
                          <td className="dir"><Valor v={p.valorCentavos} /></td>
                          <td className="acoes">
                            <button className="icone" onClick={() => setProvento({ p })} aria-label="Editar provento" title="Editar"><Icone nome="editar" tamanho={16} /></button>
                            <button className="icone perigo" onClick={() => ctx.removerProvento(p)} aria-label="Excluir provento" title="Excluir"><Icone nome="lixo" tamanho={16} /></button>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </>
            )}
          </div>
        </Modal>
      )}

      {operando && (
        <Modal titulo={operando.op ? 'Editar operação' : 'Nova operação'} subtitulo="Compra ou venda de um ativo" onFechar={() => setOperando(null)}>
          <OperacaoForm
            investimentos={carteira.investimentos}
            inicial={operando.op ?? { investimentoId: operando.investimentoId }}
            onSalvar={salvarOperacao}
            onCancelar={() => setOperando(null)}
          />
        </Modal>
      )}

      {provento && (
        <Modal titulo={provento.p ? 'Editar provento' : 'Novo provento'} subtitulo="Dividendo, JCP ou rendimento recebido" onFechar={() => setProvento(null)}>
          <ProventoForm
            investimentos={carteira.investimentos}
            inicial={provento.p ?? { investimentoId: provento.investimentoId }}
            onSalvar={salvarProvento}
            onCancelar={() => setProvento(null)}
          />
        </Modal>
      )}

      {editando && (
        <Modal titulo={editando === 'novo' ? 'Novo investimento' : 'Editar investimento'} subtitulo={editando === 'novo' ? undefined : editando.nome} onFechar={() => setEditando(null)}>
          <InvestimentoForm inicial={editando === 'novo' ? undefined : semId(editando)} onSalvar={salvarAtivo} onCancelar={() => setEditando(null)} />
        </Modal>
      )}

      {importando && <ImportarModal carteira={carteira} onImportar={importar} onFechar={() => setImportando(false)} />}
    </div>
  );
}
