import { useState } from 'react';
import type { Posicao } from '../../../domain/investimentos';
import { formatarPct, formatarQuantidade } from '../../../domain/money';
import { nomeTipo, type TipoInvestimento } from '../../../domain/schema';
import { Variacao } from '../../../ui/Card';
import { Icone } from '../../../ui/icons';
import { usePreferencia } from '../../../ui/preferencias';
import { DicaValor } from '../../../ui/DicaValor';
import { Valor } from '../../../ui/Valor';
import { corTipo, dataBr, type CtxCarteira } from '../comum';

const Pct = ({ x }: { x: number | null | undefined }) =>
  x === null || x === undefined ? <span className="mudo">—</span> : <span className={`num ${x >= 0 ? 'pos' : 'neg'}`}>{formatarPct(x, true)}</span>;

const pergunta = (x: number) => `Quanto uma variação de ${formatarPct(x, true)} representa?`;
const PERGUNTA_TOTAL = 'Lucro total (valorização + proventos)';

/** Blocos por classe de ativo (como "Ativos" do Investidor10). Usado no Resumo e em Posições. */
export function GruposAtivos(ctx: CtxCarteira) {
  const { resumo, carteira, desempenho, mercado, verHistorico, editarAtivo, removerAtivo } = ctx;
  const [fechadosLista, setFechados] = usePreferencia<string[]>('carteira.gruposFechados', []);
  const [verEncerrados, setVerEncerrados] = useState<Set<string>>(new Set());
  const fechados = new Set(fechadosLista);
  const alternar = (t: TipoInvestimento) => setFechados(fechados.has(t) ? fechadosLista.filter((x) => x !== t) : [...fechadosLista, t]);

  return (
    <div className="grupos">
      {resumo.alocacao.map((a) => {
        const todas = resumo.posicoes.filter((p) => p.inv.tipo === a.tipo).sort((x, y) => y.atual - x.atual);
        const abertas = todas.filter((p) => !p.encerrado);
        const encerradas = todas.filter((p) => p.encerrado);
        const ps = verEncerrados.has(a.tipo) ? [...abertas, ...encerradas] : abertas;
        const comQtd = abertas.some((p) => p.quantidade !== null);
        const aplicado = abertas.reduce((s, p) => s + p.aplicado, 0);
        const lucro = abertas.reduce((s, p) => s + p.lucro, 0);
        const lucroTotal = abertas.reduce((s, p) => s + p.lucroTotal, 0);
        const meta = carteira.metas[a.tipo];
        const ideal = meta !== undefined && abertas.length ? meta / 100 / abertas.length : null;
        const rentTipo = desempenho?.porTipo[a.tipo]?.total;
        const aberto = !fechados.has(a.tipo);
        const rent = (p: Posicao) => desempenho?.porAtivo.get(p.inv.id)?.total ?? p.rentabilidadeTotal;
        return (
          <section key={a.tipo} className="card grupo">
            <button className="grupo-topo" onClick={() => alternar(a.tipo)} aria-expanded={aberto}>
              <span className="grupo-marca" style={{ background: corTipo[a.tipo] }} />
              <h3>{nomeTipo[a.tipo]}</h3>
              <dl>
                <div><dt>Ativos</dt><dd className="num">{a.qtd}</dd></div>
                <div><dt>Valor total</dt><dd><Valor v={a.valor} /></dd></div>
                <div><dt title="Valor atual ÷ valor aplicado">Variação</dt><dd>{aplicado > 0 && abertas.some((p) => p.rentabilidade !== null) ? <DicaValor pergunta={pergunta(lucro / aplicado)} centavos={lucro}><Variacao x={lucro / aplicado} /></DicaValor> : <span className="mudo">—</span>}</dd></div>
                <div><dt title="Rentabilidade no tempo (TWR), com proventos">Rentabilidade</dt><dd>{rentTipo === undefined ? <span className="mudo">—</span> : <DicaValor pergunta={PERGUNTA_TOTAL} centavos={lucroTotal}><Variacao x={rentTipo} /></DicaValor>}</dd></div>
                <div><dt>% na carteira</dt><dd className="num">{formatarPct(a.pct, false).replace(',00', '')}{meta !== undefined && <span className="mudo"> / {meta}%</span>}</dd></div>
              </dl>
              <Icone nome="baixo" className={`seta ${aberto ? 'aberta' : ''}`} />
            </button>
            {aberto && (
              <>
                <div className="scroll">
                  <table className="tabela tabela-ativos">
                    <thead>
                      <tr>
                        <th>Ativo</th>
                        {comQtd ? (
                          <><th className="dir">Quant.</th><th className="dir">Preço médio</th><th className="dir">Preço atual</th><th className="dir">Variação</th></>
                        ) : <th className="dir">Aplicado</th>}
                        <th className="dir">Rentabilidade</th>
                        <th className="dir">Saldo</th>
                        <th className="dir col-opcional">Proventos</th>
                        <th className="dir">% Carteira</th>
                        {ideal !== null && <><th className="dir col-opcional" title="Meta da classe dividida igualmente entre os ativos">% Ideal</th><th className="centro col-opcional">Comprar?</th></>}
                        <th className="acoes"><span className="sr">Ações</span></th>
                      </tr>
                    </thead>
                    <tbody>
                      {ps.map((p) => {
                        const pct = resumo.atual > 0 ? p.atual / resumo.atual : 0;
                        const r = rent(p);
                        return (
                          <tr key={p.inv.id} className={p.encerrado ? 'encerrado' : ''}>
                            <td>
                              <div className="ativo-nome">
                                <span className="ativo-sigla" style={{ background: corTipo[p.inv.tipo] }}>{p.inv.nome.slice(0, 4)}</span>
                                <div>
                                  <div className="fonte">{p.inv.nome}</div>
                                  <div className="desc">
                                    {p.encerrado ? 'Encerrado' : p.inv.instituicao ?? `${p.operacoes.length} ${p.operacoes.length === 1 ? 'operação' : 'operações'}`}
                                    {p.fonte === 'cdi' && ` · ${p.inv.percentualCdi}% do CDI`}
                                    {p.fonte === 'manual' && p.inv.dataValorAtual && ` · valor de ${dataBr(p.inv.dataValorAtual)}`}
                                  </div>
                                </div>
                              </div>
                            </td>
                            {comQtd ? (
                              <>
                                <td className="dir num">{p.quantidade === null ? '—' : formatarQuantidade(p.quantidade)}</td>
                                <td className="dir">{p.precoMedio === null ? <span className="mudo">—</span> : <Valor v={Math.round(p.precoMedio)} />}</td>
                                <td className="dir">{p.precoAtual === null ? <span className="mudo" title={mercado.semCotacao[p.inv.nome.toUpperCase()] ?? 'Sem cotação'}>—</span> : <Valor v={Math.round(p.precoAtual)} />}</td>
                                <td className="dir">{p.variacao === null ? <Pct x={null} /> : <DicaValor pergunta={pergunta(p.variacao)} centavos={p.lucro}><Pct x={p.variacao} /></DicaValor>}</td>
                              </>
                            ) : <td className="dir"><Valor v={p.aplicado} /></td>}
                            <td className="dir">{r === null ? <span className="mudo">—</span> : <DicaValor pergunta={PERGUNTA_TOTAL} centavos={p.lucroTotal}><Variacao x={r} /></DicaValor>}</td>
                            <td className="dir"><Valor v={p.atual} className="forte" /></td>
                            <td className="dir col-opcional">{p.proventos ? <Valor v={p.proventos} /> : <span className="mudo">—</span>}</td>
                            <td className="dir num">{formatarPct(pct)}</td>
                            {ideal !== null && (
                              <>
                                <td className="dir num col-opcional">{formatarPct(ideal)}</td>
                                <td className="centro col-opcional">{p.encerrado ? null : pct < ideal
                                  ? <span className="chip compra"><Icone nome="check" tamanho={13} />Sim</span>
                                  : <span className="chip">Não</span>}</td>
                              </>
                            )}
                            <td className="acoes">
                              <button className="icone" onClick={() => verHistorico(p.inv.id)} aria-label={`Histórico de ${p.inv.nome}`} title="Operações e proventos"><Icone nome="tabela" tamanho={16} /></button>
                              <button className="icone" onClick={() => editarAtivo(p.inv)} aria-label={`Editar ${p.inv.nome}`} title="Editar"><Icone nome="editar" tamanho={16} /></button>
                              <button className="icone perigo" onClick={() => removerAtivo(p)} aria-label={`Excluir ${p.inv.nome}`} title="Excluir"><Icone nome="lixo" tamanho={16} /></button>
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
                {encerradas.length > 0 && (
                  <div className="grupo-rodape">
                    <button className="fantasma" onClick={() => setVerEncerrados((s) => { const n = new Set(s); if (n.has(a.tipo)) n.delete(a.tipo); else n.add(a.tipo); return n; })}>
                      {verEncerrados.has(a.tipo) ? 'Ocultar encerrados' : `Mostrar ${encerradas.length} encerrado(s)`}
                    </button>
                  </div>
                )}
              </>
            )}
          </section>
        );
      })}
    </div>
  );
}

export function Posicoes(ctx: CtxCarteira) {
  const { resumo, desempenho, novaOperacao } = ctx;
  const abertas = resumo.posicoes.filter((p) => !p.encerrado);
  if (abertas.length === 0)
    return (
      <section className="card vazio-grande">
        <Icone nome="carteira" tamanho={32} />
        <p>Registre sua primeira compra para acompanhar patrimônio e alocação.</p>
        <button className="primario" onClick={() => novaOperacao()}><Icone nome="mais" />Nova operação</button>
      </section>
    );

  const comRent = abertas
    .map((p) => ({ p, r: desempenho?.porAtivo.get(p.inv.id)?.total ?? p.rentabilidadeTotal }))
    .filter((x): x is { p: Posicao; r: number } => x.r !== null);
  const melhor = comRent.reduce<(typeof comRent)[number] | null>((m, x) => (!m || x.r > m.r ? x : m), null);
  const pior = comRent.reduce<(typeof comRent)[number] | null>((m, x) => (!m || x.r < m.r ? x : m), null);
  const positivos = comRent.filter((x) => x.r >= 0).length;

  return (
    <>
      <div className="destaques">
        <div className="card destaque">
          <span className="destaque-rotulo"><Icone nome="sobe" tamanho={16} />Melhor ativo</span>
          {melhor ? <><strong>{melhor.p.inv.nome}</strong><Variacao x={melhor.r} /></> : <span className="mudo">—</span>}
        </div>
        <div className="card destaque">
          <span className="destaque-rotulo"><Icone nome="desce" tamanho={16} />Pior ativo</span>
          {pior ? <><strong>{pior.p.inv.nome}</strong><Variacao x={pior.r} /></> : <span className="mudo">—</span>}
        </div>
        <div className="card destaque">
          <span className="destaque-rotulo"><Icone nome="grafico" tamanho={16} />Ativos no positivo</span>
          <strong className="num">{positivos} <span className="mudo">de {comRent.length}</span></strong>
          <span className="trilho-duplo" aria-hidden="true"><span style={{ width: `${(positivos / (comRent.length || 1)) * 100}%` }} /></span>
        </div>
        <div className="card destaque">
          <span className="destaque-rotulo"><Icone nome="pizza" tamanho={16} />Classes</span>
          <strong className="num">{resumo.alocacao.length} <span className="mudo">· {abertas.length} ativos</span></strong>
        </div>
      </div>
      <GruposAtivos {...ctx} />
    </>
  );
}
