import { useState } from 'react';
import type { Posicao } from '../../../domain/investimentos';
import { formatarPct, formatarQuantidade } from '../../../domain/money';
import { nomeTipo, type TipoInvestimento } from '../../../domain/schema';
import { Variacao } from '../../../ui/Card';
import { Modal } from '../../../ui/Modal';
import { Icone } from '../../../ui/icons';
import { lerOrdem, ordenar, proximaOrdem, textoOrdem, type Direcao, type Ordem, type ValorOrdem } from '../../../ui/ordem';
import { usePreferencia } from '../../../ui/preferencias';
import { DicaValor } from '../../../ui/DicaValor';
import { ThOrdenavel } from '../../../ui/ThOrdenavel';
import { Valor } from '../../../ui/Valor';
import { corTipo, dataBr, type CtxCarteira } from '../comum';

type LinhaRent = { p: Posicao; r: number };

const COLUNAS = ['ativo', 'quantidade', 'precoMedio', 'precoAtual', 'variacao', 'aplicado', 'rentabilidade', 'saldo', 'proventos', 'carteira', 'ideal'] as const;
type Coluna = (typeof COLUNAS)[number];
/** Maior saldo primeiro: a ordem de sempre, e a que vale no grupo que não tem a coluna escolhida. */
const ORDEM_PADRAO: Ordem<Coluna> = { coluna: 'saldo', direcao: 'desc' };
const porSaldo = (a: Posicao, b: Posicao) => b.atual - a.atual || a.inv.nome.localeCompare(b.inv.nome, 'pt-BR');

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
  // Uma ordem só para todos os grupos, lembrada entre visitas.
  const [ordemTxt, setOrdem] = usePreferencia<string>('carteira.ordemAtivos', textoOrdem(ORDEM_PADRAO));
  const escolhida = lerOrdem(ordemTxt, COLUNAS, ORDEM_PADRAO);
  const rent = (p: Posicao) => desempenho?.porAtivo.get(p.inv.id)?.total ?? p.rentabilidadeTotal;
  const valorDe: Record<Coluna, (p: Posicao) => ValorOrdem> = {
    ativo: (p) => p.inv.nome,
    quantidade: (p) => p.quantidade,
    precoMedio: (p) => p.precoMedio,
    precoAtual: (p) => p.precoAtual,
    variacao: (p) => p.variacao,
    aplicado: (p) => p.aplicado,
    rentabilidade: rent,
    saldo: (p) => p.atual,
    proventos: (p) => p.proventos,
    // O total da carteira e o % ideal são iguais para todas as linhas do grupo: as duas colunas seguem o saldo.
    carteira: (p) => p.atual,
    ideal: (p) => p.atual,
  };

  return (
    <div className="grupos">
      {resumo.alocacao.map((a) => {
        const doTipo = resumo.posicoes.filter((p) => p.inv.tipo === a.tipo);
        const emAberto = doTipo.filter((p) => !p.encerrado);
        const comQtd = emAberto.some((p) => p.quantidade !== null);
        const meta = carteira.metas[a.tipo];
        const ideal = meta !== undefined && emAberto.length ? meta / 100 / emAberto.length : null;
        // Renda fixa não tem quantidade nem preço, e sem meta não há % ideal: sem a coluna escolhida, vale a ordem padrão.
        const foraDoGrupo: Coluna[] = [...(comQtd ? ['aplicado'] as const : ['quantidade', 'precoMedio', 'precoAtual', 'variacao'] as const), ...(ideal === null ? ['ideal'] as const : [])];
        const ordem = foraDoGrupo.includes(escolhida.coluna) ? ORDEM_PADRAO : escolhida;
        const emOrdem = (ps: Posicao[]) => ordenar(ps, valorDe[ordem.coluna], ordem.direcao, porSaldo);
        const th = { ordem, onOrdenar: (coluna: Coluna, inicial: Direcao) => setOrdem(textoOrdem(proximaOrdem(ordem, coluna, inicial))) };
        const abertas = emOrdem(emAberto);
        const encerradas = emOrdem(doTipo.filter((p) => p.encerrado));
        const ps = verEncerrados.has(a.tipo) ? [...abertas, ...encerradas] : abertas;
        const aplicado = abertas.reduce((s, p) => s + p.aplicado, 0);
        const lucro = abertas.reduce((s, p) => s + p.lucro, 0);
        const lucroTotal = abertas.reduce((s, p) => s + p.lucroTotal, 0);
        const rentTipo = desempenho?.porTipo[a.tipo]?.total;
        const aberto = !fechados.has(a.tipo);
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
                        <ThOrdenavel {...th} coluna="ativo" inicial="asc">Ativo</ThOrdenavel>
                        {comQtd ? (
                          <>
                            <ThOrdenavel {...th} coluna="quantidade" className="dir">Quant.</ThOrdenavel>
                            <ThOrdenavel {...th} coluna="precoMedio" className="dir">Preço médio</ThOrdenavel>
                            <ThOrdenavel {...th} coluna="precoAtual" className="dir">Preço atual</ThOrdenavel>
                            <ThOrdenavel {...th} coluna="variacao" className="dir">Variação</ThOrdenavel>
                          </>
                        ) : <ThOrdenavel {...th} coluna="aplicado" className="dir">Aplicado</ThOrdenavel>}
                        <ThOrdenavel {...th} coluna="rentabilidade" className="dir">Rentabilidade</ThOrdenavel>
                        <ThOrdenavel {...th} coluna="saldo" className="dir">Saldo</ThOrdenavel>
                        <ThOrdenavel {...th} coluna="proventos" className="dir col-opcional">Proventos</ThOrdenavel>
                        <ThOrdenavel {...th} coluna="carteira" className="dir">% Carteira</ThOrdenavel>
                        {ideal !== null && (
                          <>
                            <ThOrdenavel {...th} coluna="ideal" inicial="asc" className="dir col-opcional" dica="Meta da classe dividida igualmente entre os ativos; a ordem é pela distância até ela">% Ideal</ThOrdenavel>
                            <th className="centro col-opcional">Comprar?</th>
                          </>
                        )}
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

function ModalPosicoesLucro({ lucro, prejuizo, inicial, onFechar }: { lucro: LinhaRent[]; prejuizo: LinhaRent[]; inicial: 'lucro' | 'prejuizo'; onFechar(): void }) {
  const [aba, setAba] = useState(inicial);
  const linhas = aba === 'lucro' ? lucro : prejuizo;
  return (
    <Modal largo titulo="Posições no lucro" subtitulo="Consideramos a rentabilidade (com proventos) para separar os ativos no lucro e no prejuízo." onFechar={onFechar}>
      <div className="segmentado" role="group" aria-label="Lucro ou prejuízo">
        <button className={aba === 'lucro' ? 'ativo' : ''} aria-pressed={aba === 'lucro'} onClick={() => setAba('lucro')}>{lucro.length} no lucro</button>
        <button className={aba === 'prejuizo' ? 'ativo' : ''} aria-pressed={aba === 'prejuizo'} onClick={() => setAba('prejuizo')}>{prejuizo.length} no prejuízo</button>
      </div>
      <div className="scroll">
        <table className="tabela">
          <thead><tr><th>Ativo</th><th className="dir">Valor</th><th className="dir">Variação</th><th className="dir">Rentabilidade</th></tr></thead>
          <tbody>
            {linhas.map(({ p, r }) => (
              <tr key={p.inv.id}>
                <td className="fonte">{p.inv.nome}</td>
                <td className="dir"><Valor v={p.atual} /></td>
                <td className="dir"><Pct x={p.variacao ?? p.rentabilidade} /></td>
                <td className="dir"><Pct x={r} /></td>
              </tr>
            ))}
            {linhas.length === 0 && <tr><td colSpan={4} className="mudo">Nenhum ativo.</td></tr>}
          </tbody>
        </table>
      </div>
    </Modal>
  );
}

function ModalOportunidades({ itens, onFechar }: { itens: { p: Posicao; pct: number; ideal: number }[]; onFechar(): void }) {
  return (
    <Modal largo titulo="Oportunidades de compra" subtitulo={`Você possui ${itens.length} ativo(s) marcados como comprar e com preço atual abaixo do seu preço médio.`} onFechar={onFechar}>
      <div className="scroll">
        <table className="tabela">
          <thead><tr><th>Ativo</th><th className="dir">Preço médio</th><th className="dir">Preço atual</th><th className="dir">% Carteira</th><th className="dir">% Ideal</th></tr></thead>
          <tbody>
            {itens.map(({ p, pct, ideal }) => (
              <tr key={p.inv.id}>
                <td className="fonte">{p.inv.nome}</td>
                <td className="dir"><Valor v={Math.round(p.precoMedio!)} /></td>
                <td className="dir"><Valor v={Math.round(p.precoAtual!)} /></td>
                <td className="dir num">{formatarPct(pct)}</td>
                <td className="dir num">{formatarPct(ideal)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </Modal>
  );
}

export function Posicoes(ctx: CtxCarteira) {
  const { resumo, carteira, desempenho, novaOperacao } = ctx;
  const [modal, setModal] = useState<null | 'lucro' | 'prejuizo' | 'compra'>(null);
  const abertas = resumo.posicoes.filter((p) => !p.encerrado);
  if (abertas.length === 0)
    return (
      <section className="card vazio-grande">
        <Icone nome="carteira" tamanho={32} />
        <p>Registre sua primeira compra para acompanhar patrimônio e alocação.</p>
        <button className="primario" onClick={() => novaOperacao()}><Icone nome="mais" />Nova operação</button>
      </section>
    );

  const comRent: LinhaRent[] = abertas
    .map((p) => ({ p, r: desempenho?.porAtivo.get(p.inv.id)?.total ?? p.rentabilidadeTotal }))
    .filter((x): x is LinhaRent => x.r !== null);
  const melhor = comRent.reduce<LinhaRent | null>((m, x) => (!m || x.r > m.r ? x : m), null);
  const pior = comRent.reduce<LinhaRent | null>((m, x) => (!m || x.r < m.r ? x : m), null);
  const lucro = comRent.filter((x) => x.r >= 0).sort((a, b) => b.r - a.r);
  const prejuizo = comRent.filter((x) => x.r < 0).sort((a, b) => a.r - b.r);
  const pctLucro = comRent.length ? Math.round((lucro.length / comRent.length) * 100) : 0;

  // Oportunidade: ativo abaixo do % ideal da classe (marcado "comprar") e cotado abaixo do preço médio.
  const oportunidades = abertas.flatMap((p) => {
    const meta = carteira.metas[p.inv.tipo];
    const qtdClasse = abertas.filter((x) => x.inv.tipo === p.inv.tipo).length;
    if (meta === undefined || !qtdClasse || p.precoAtual === null || p.precoMedio === null) return [];
    const ideal = meta / 100 / qtdClasse;
    const pct = resumo.atual > 0 ? p.atual / resumo.atual : 0;
    return pct < ideal && p.precoAtual < p.precoMedio ? [{ p, pct, ideal }] : [];
  });

  return (
    <>
      <div className="destaques">
        <div className="card destaque">
          <span className="destaque-rotulo"><Icone nome="cofre" tamanho={16} />Patrimônio total</span>
          <strong className="num">
            <Valor v={resumo.atual} />{' '}
            {resumo.rentabilidade !== null && <DicaValor pergunta={pergunta(resumo.rentabilidade)} centavos={resumo.lucro}><Variacao x={resumo.rentabilidade} /></DicaValor>}
          </strong>
          <span className="mudo">Valor investido <Valor v={resumo.aplicado} /></span>
        </div>
        <div className="card destaque">
          <span className="destaque-rotulo"><Icone nome="grafico" tamanho={16} />Destaques da carteira</span>
          <div className="destaque-par">
            <div><span className="mudo">Melhor posição</span>{melhor ? <><strong>{melhor.p.inv.nome}</strong><Variacao x={melhor.r} /></> : <span className="mudo">—</span>}</div>
            <div><span className="mudo">Pior posição</span>{pior ? <><strong>{pior.p.inv.nome}</strong><Variacao x={pior.r} /></> : <span className="mudo">—</span>}</div>
          </div>
        </div>
        <div className="card destaque">
          <span className="destaque-rotulo"><Icone nome="sobe" tamanho={16} />Posições no lucro</span>
          <strong className="num">{lucro.length} <span className="mudo">de {comRent.length}</span> <span className="chip compra">{pctLucro}%</span></strong>
          <span className="trilho-duplo" aria-hidden="true"><span style={{ width: `${(lucro.length / (comRent.length || 1)) * 100}%` }} /></span>
          <span className="destaque-botoes">
            <button className="fantasma pos" onClick={() => setModal('lucro')}>{lucro.length} no lucro</button>
            <button className="fantasma neg" onClick={() => setModal('prejuizo')}>{prejuizo.length} no prejuízo</button>
          </span>
        </div>
        <div className="card destaque">
          <span className="destaque-rotulo"><Icone nome="carrinho" tamanho={16} />Oportunidades de compra</span>
          <strong className="num">{oportunidades.length} {oportunidades.length === 1 ? 'ativo' : 'ativos'}</strong>
          <button className="fantasma" disabled={oportunidades.length === 0} onClick={() => setModal('compra')}>Ver ativos</button>
        </div>
      </div>
      <GruposAtivos {...ctx} />
      {(modal === 'lucro' || modal === 'prejuizo') && <ModalPosicoesLucro lucro={lucro} prejuizo={prejuizo} inicial={modal} onFechar={() => setModal(null)} />}
      {modal === 'compra' && <ModalOportunidades itens={oportunidades} onFechar={() => setModal(null)} />}
    </>
  );
}
