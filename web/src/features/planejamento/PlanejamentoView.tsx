import { useMemo, useState } from 'react';
import { repo } from '../../data/repository';
import { calcularMeses, diasDoMes, saidasPorCategoria, saldoEm, type Linha } from '../../domain/saldo';
import { categorias, nomeCategoria, type Carteira, type Categoria, type Lancamento, type NovoLancamento } from '../../domain/schema';
import { diaMes, diaSemana, formatarCompacto, formatarReais, hoje, nomeMes, nomeMesLongo } from '../../domain/money';
import { BarChart, TabelaBarras, type Serie } from '../../ui/BarChart';
import { Kpi, Painel } from '../../ui/Card';
import { Icone } from '../../ui/icons';
import { Modal } from '../../ui/Modal';
import { Valor } from '../../ui/Valor';
import { LancamentoForm } from './LancamentoForm';

type Props = { carteira: Carteira; executar(acao: () => Promise<unknown>): Promise<boolean> };
type FiltroStatus = 'todos' | 'previsto' | 'realizado';
type Visao = 'dia' | 'resumo' | 'lista';

const semId = (l: Lancamento): NovoLancamento => {
  const resto: Partial<Lancamento> = { ...l };
  delete resto.id;
  return resto as NovoLancamento;
};

const serieSaldo: Serie[] = [{ chave: 'saldo', nome: 'Saldo no fim do mês', cor: 'var(--s1)' }];

export function PlanejamentoView({ carteira, executar }: Props) {
  const meses = useMemo(() => calcularMeses(carteira), [carteira]);
  const mesHoje = hoje().slice(0, 7);
  const [mesSel, setMesSel] = useState(mesHoje);
  const [editando, setEditando] = useState<Lancamento | 'novo' | null>(null);
  const [busca, setBusca] = useState('');
  const [cat, setCat] = useState<Categoria | ''>('');
  const [status, setStatus] = useState<FiltroStatus>('todos');
  const [verTabela, setVerTabela] = useState(false);
  const [escala, setEscala] = useState<'mensal' | 'diario'>('mensal');
  const [visao, setVisao] = useState<Visao>('dia');
  /** Dias recolhidos na visão "Por dia" (AAAA-MM-DD). */
  const [diasFechados, setDiasFechados] = useState<Set<string>>(new Set());
  const alternarDia = (data: string) =>
    setDiasFechados((s) => { const n = new Set(s); if (n.has(data)) n.delete(data); else n.add(data); return n; });

  const achado = meses.findIndex((m) => m.mes >= mesSel);
  const i = achado < 0 ? meses.length - 1 : achado;
  const mes = meses[i];
  const resultado = mes.entradas + mes.saidas;
  const nEntradas = mes.linhas.filter(({ l }) => (l.valorCentavos ?? 0) > 0).length;
  const nSaidas = mes.linhas.filter(({ l }) => (l.valorCentavos ?? 0) < 0).length;
  const porCategoria = saidasPorCategoria(mes);
  const maxCat = porCategoria[0]?.valor ?? 0;
  const totalCat = porCategoria.reduce((s, c) => s + c.valor, 0);

  const termo = busca.trim().toLowerCase();
  const linhas = mes.linhas.filter(({ l }) =>
    (!cat || l.categoria === cat) &&
    (status === 'todos' || l.status === status) &&
    (!termo || `${l.fonte} ${l.descricao} ${l.obs ?? ''}`.toLowerCase().includes(termo)));
  const filtrando = linhas.length !== mes.linhas.length;

  const dataHoje = hoje();
  const dias = diasDoMes(mes);
  const visiveis = new Set(linhas.map((x) => x.l.id));
  const diasComLanc = dias
    .map((d) => ({ ...d, visiveis: d.linhas.filter((x) => visiveis.has(x.l.id)) }))
    .filter((d) => d.visiveis.length > 0);

  // --- Hoje: saldo do dia e o que ainda está pendente ---
  const ehMesAtual = mes.mes === mesHoje;
  const saldoHoje = saldoEm(carteira, dataHoje);
  const saldoRealizado = saldoEm(carteira, dataHoje, true);
  const pendentes = carteira.lancamentos.filter((l) => l.status === 'previsto' && l.data <= dataHoje && l.valorCentavos !== null);
  const fimMesAtual = meses.find((m) => m.mes === mesHoje)?.fechamento ?? saldoHoje;
  const [ah, mh, dh] = dataHoje.split('-').map(Number);
  const hojeExtenso = new Date(ah, mh - 1, dh).toLocaleDateString('pt-BR', { weekday: 'long', day: 'numeric', month: 'long' }).replace(/^./, (x) => x.toUpperCase());
  /** Data do primeiro grupo depois de hoje: o marcador "Hoje" entra antes dele (ou no fim). */
  const marcoHoje = (
    <tr key="marco-hoje" id="marco-hoje" className="marco-hoje">
      <td colSpan={7}>
        <span><Icone nome="relogio" tamanho={14} />Hoje, {diaMes(dataHoje)} · saldo até agora <Valor v={saldoHoje} className="forte" /></span>
        <span className="mudo">acima: realizado e vencido · abaixo: próximos dias</span>
      </td>
    </tr>
  );
  const irParaHoje = () => {
    setMesSel(mesHoje);
    requestAnimationFrame(() => document.getElementById('marco-hoje')?.scrollIntoView({ behavior: 'smooth', block: 'center' }));
  };

  const comMarco = (itens: { data: string; el: React.ReactNode }[]) => {
    if (!ehMesAtual) return itens.map((x) => x.el);
    const k = itens.findIndex((x) => x.data > dataHoje);
    const els = itens.map((x) => x.el);
    els.splice(k < 0 ? els.length : k, 0, marcoHoje);
    return els;
  };

  const barras = escala === 'mensal'
    ? meses.map((m) => ({
        rotulo: nomeMes(m.mes), titulo: nomeMesLongo(m.mes), valores: { saldo: m.fechamento },
        projetado: m.mes > mesHoje, ativo: m === mes,
      }))
    : dias.map((d) => ({
        rotulo: d.data.slice(8), titulo: `${diaSemana(d.data)}, ${diaMes(d.data)}`, valores: { saldo: d.saldo },
        projetado: d.data > dataHoje, ativo: d.data === dataHoje,
      }));
  const selecionarBarra = (k: number) => {
    if (escala === 'mensal') return setMesSel(meses[k].mes);
    setVisao((v) => (v === 'lista' ? 'dia' : v));
    setDiasFechados((s) => { const n = new Set(s); n.delete(dias[k].data); return n; });
    requestAnimationFrame(() => document.getElementById(`dia-${dias[k].data}`)?.scrollIntoView({ behavior: 'smooth', block: 'center' }));
  };

  const novoPadrao: NovoLancamento = {
    data: mes.mes === mesHoje ? hoje() : `${mes.mes}-01`,
    fonte: '', descricao: '', valorCentavos: null, categoria: 'outros', status: 'previsto',
  };

  const salvar = async (dados: NovoLancamento, id?: string) => executar(() => (id ? repo.atualizar(id, dados) : repo.criar(dados)));
  const salvarForm = async (dados: NovoLancamento) => {
    if (await salvar(dados, editando && editando !== 'novo' ? editando.id : undefined)) {
      setEditando(null);
      if (dados.data.slice(0, 7) !== mes.mes) setMesSel(dados.data.slice(0, 7));
    }
  };

  const linhaLanc = ({ l, saldo }: Linha, comData: boolean) => (
    <tr key={l.id} className={`${l.status === 'realizado' ? 'feito' : ''} ${comData ? '' : 'item-dia'}`}>
      <td className="data">{comData && diaMes(l.data)}</td>
      <td>
        <div className="fonte">{l.fonte}</div>
        {(l.descricao || l.obs) && <div className="desc">{l.descricao}{l.obs && <span title={l.obs}> · obs.</span>}</div>}
      </td>
      <td className="col-cat"><span className={`chip cat-${l.categoria}`}>{nomeCategoria[l.categoria]}</span></td>
      <td>
        <button
          className={`status ${l.status}`}
          title="Clique para alternar"
          onClick={() => salvar({ ...semId(l), status: l.status === 'realizado' ? 'previsto' : 'realizado' }, l.id)}
        >
          {l.status === 'realizado' ? <><Icone nome="check" tamanho={13} />Realizado</> : <><Icone nome="relogio" tamanho={13} />Previsto</>}
        </button>
      </td>
      <td className="dir">{l.valorCentavos === null ? <span className="chip">a definir</span> : <Valor v={l.valorCentavos} cor sinal />}</td>
      <td className="dir col-saldo"><Valor v={saldo} className="mudo" /></td>
      <td className="acoes">
        <button className="icone" onClick={() => setEditando(l)} aria-label={`Editar ${l.fonte}`} title="Editar"><Icone nome="editar" tamanho={16} /></button>
        <button className="icone perigo" onClick={() => confirm(`Excluir "${l.fonte}"?`) && executar(() => repo.remover(l.id))} aria-label={`Excluir ${l.fonte}`} title="Excluir"><Icone nome="lixo" tamanho={16} /></button>
      </td>
    </tr>
  );

  return (
    <div className="pagina">
      <header className="pagina-topo">
        <div>
          <h1>Planejamento Financeiro</h1>
          <p className="mudo">Fluxo de caixa mensal, realizado e projetado.</p>
        </div>
        <div className="seletor-mes" role="group" aria-label="Mês">
          <button className="icone" aria-label="Mês anterior" disabled={i <= 0} onClick={() => setMesSel(meses[i - 1].mes)}><Icone nome="esq" /></button>
          <strong>{nomeMesLongo(mes.mes)}</strong>
          <button className="icone" aria-label="Próximo mês" disabled={i >= meses.length - 1} onClick={() => setMesSel(meses[i + 1].mes)}><Icone nome="dir" /></button>
          {mes.mes !== mesHoje && <button className="fantasma" onClick={() => setMesSel(mesHoje)}>Hoje</button>}
        </div>
        <button className="primario" onClick={() => setEditando('novo')}><Icone nome="mais" />Novo lançamento</button>
      </header>

      <div className="kpis">
        <Kpi icone="cofre" titulo="Saldo de abertura" ajuda="Saldo em caixa no início do mês.">
          <Valor v={mes.abertura} />
        </Kpi>
        <Kpi icone="sobe" titulo="Entradas" rodape={<span className="mudo">{nEntradas} lançamento(s)</span>}>
          <Valor v={mes.entradas} cor sinal />
        </Kpi>
        <Kpi icone="desce" titulo="Saídas" rodape={<span className="mudo">{nSaidas} lançamento(s){mes.aDefinir > 0 && ` · ${mes.aDefinir} a definir`}</span>}>
          <Valor v={mes.saidas} cor />
        </Kpi>
        <Kpi icone="moedas" titulo="Saldo de fechamento" ajuda="Abertura + entradas + saídas do mês, incluindo previstos."
          rodape={<>Resultado do mês <Valor v={resultado} cor sinal /></>}>
          <Valor v={mes.fechamento} />
        </Kpi>
      </div>

      <div className="grade-2">
        <Painel
          id="plan-evolucao"
          titulo="Evolução do saldo"
          className="largo"
          resumo={<span className="mudo">Fechamento de {nomeMes(mes.mes)} <Valor v={mes.fechamento} className="forte" /></span>}
          acoes={
            <>
              <span className="legenda-inline"><i className="amostra" /> Realizado/atual <i className="amostra projetado" /> Projetado</span>
              <div className="segmentado pequeno" role="group" aria-label="Escala">
                <button className={escala === 'mensal' ? 'ativo' : ''} aria-pressed={escala === 'mensal'} onClick={() => setEscala('mensal')}>Mensal</button>
                <button className={escala === 'diario' ? 'ativo' : ''} aria-pressed={escala === 'diario'} onClick={() => setEscala('diario')}>Diário</button>
              </div>
              <button className="fantasma" onClick={() => setVerTabela(!verTabela)} aria-pressed={verTabela}>
                <Icone nome={verTabela ? 'grafico' : 'tabela'} />{verTabela ? 'Gráfico' : 'Tabela'}
              </button>
            </>
          }
        >
          {verTabela
            ? <TabelaBarras series={serieSaldo} barras={barras} valor={formatarReais} />
            : <BarChart series={serieSaldo} barras={barras} eixo={formatarCompacto} valor={formatarReais} onSelecionar={selecionarBarra} />}
          <p className="nota">
            {escala === 'mensal' ? 'Saldo no fim de cada mês. Clique em um mês para abrir seus lançamentos.' : `Saldo no fim de cada dia de ${nomeMesLongo(mes.mes)}. Clique em um dia para vê-lo na tabela.`}
          </p>
        </Painel>

        <Painel id="plan-categorias" titulo="Saídas por categoria" resumo={<span className="mudo">Total <Valor v={-totalCat} cor /></span>}>
          {porCategoria.length === 0 ? (
            <p className="vazio">Sem saídas neste mês.</p>
          ) : (
            <ul className="ranking">
              {porCategoria.map((c) => (
                <li key={c.categoria}>
                  <button className={`ranking-item ${cat === c.categoria ? 'ativo' : ''}`} onClick={() => setCat(cat === c.categoria ? '' : c.categoria)} title="Filtrar lançamentos">
                    <span className="ranking-nome">{nomeCategoria[c.categoria]}</span>
                    <span className="num valor">{formatarReais(c.valor)}</span>
                    <span className="ranking-pct num">{((c.valor / totalCat) * 100).toFixed(0)}%</span>
                    <span className="trilho"><span style={{ width: `${(c.valor / maxCat) * 100}%` }} /></span>
                  </button>
                </li>
              ))}
            </ul>
          )}
          <p className="nota">Não inclui aportes em investimentos.</p>
        </Painel>
      </div>

      <Painel
        id="plan-lancamentos"
        resumo={<span className="mudo">{mes.linhas.length} lançamento(s) em {nomeMes(mes.mes)}</span>}
        titulo={<>Lançamentos <span className="contagem">{filtrando ? `${linhas.length} de ${mes.linhas.length}` : mes.linhas.length}</span></>}
        acoes={
          <div className="filtros">
            <label className="busca">
              <Icone nome="filtro" tamanho={15} />
              <input type="search" placeholder="Buscar fonte ou descrição" value={busca} onChange={(e) => setBusca(e.target.value)} aria-label="Buscar" />
            </label>
            <select value={cat} onChange={(e) => setCat(e.target.value as Categoria | '')} aria-label="Categoria">
              <option value="">Todas as categorias</option>
              {categorias.map((c) => <option key={c} value={c}>{nomeCategoria[c]}</option>)}
            </select>
            <div className="segmentado pequeno" role="group" aria-label="Status">
              {(['todos', 'previsto', 'realizado'] as const).map((s) => (
                <button key={s} className={status === s ? 'ativo' : ''} aria-pressed={status === s} onClick={() => setStatus(s)}>
                  {s === 'todos' ? 'Todos' : s === 'previsto' ? 'Previstos' : 'Realizados'}
                </button>
              ))}
            </div>
          </div>
        }
      >
        <div className="faixa-hoje" role="status">
          <div className="faixa-hoje-dia">
            <span className="rotulo">Hoje</span>
            <strong>{hojeExtenso}</strong>
            {!ehMesAtual && <button className="link" onClick={irParaHoje}>Ir para hoje</button>}
          </div>
          <dl>
            <div title="Saldo inicial + todos os lançamentos até hoje, inclusive os previstos.">
              <dt>Saldo hoje</dt><dd><Valor v={saldoHoje} /></dd>
            </div>
            <div title="Considera só o que já foi marcado como realizado.">
              <dt>Já realizado</dt><dd><Valor v={saldoRealizado} /></dd>
            </div>
            <div title="Lançamentos previstos com data até hoje que ainda não foram marcados como realizados.">
              <dt>Pendente até hoje</dt>
              <dd>{pendentes.length ? <><Valor v={pendentes.reduce((t, l) => t + l.valorCentavos!, 0)} cor sinal /> <span className="mudo">({pendentes.length})</span></> : <span className="mudo">nada</span>}</dd>
            </div>
            <div title="Saldo projetado no último dia do mês atual.">
              <dt>Fim de {nomeMes(mesHoje)}</dt><dd><Valor v={fimMesAtual} /></dd>
            </div>
          </dl>
        </div>
        <div className="barra-tabela">
          <div className="segmentado pequeno" role="group" aria-label="Visualização">
            {([['dia', 'Por dia'], ['resumo', 'Resumo diário'], ['lista', 'Lista']] as const).map(([v, nome]) => (
              <button key={v} className={visao === v ? 'ativo' : ''} aria-pressed={visao === v} onClick={() => setVisao(v)}>{nome}</button>
            ))}
          </div>
          {visao === 'dia' && diasComLanc.length > 0 && (
            <div className="barra-tabela-acoes">
              <button className="fantasma" onClick={() => setDiasFechados(new Set())} disabled={!diasComLanc.some((d) => diasFechados.has(d.data))}>
                <Icone nome="baixo" tamanho={15} />Expandir todos
              </button>
              <button className="fantasma" onClick={() => setDiasFechados(new Set(diasComLanc.map((d) => d.data)))} disabled={diasComLanc.every((d) => diasFechados.has(d.data))}>
                <Icone nome="baixo" tamanho={15} className="seta aberta" />Recolher todos
              </button>
              {diasComLanc.some((d) => d.data < dataHoje) && (
                <button className="fantasma" onClick={() => setDiasFechados(new Set(diasComLanc.filter((d) => d.data < dataHoje).map((d) => d.data)))} title="Recolhe os dias anteriores a hoje e expande os demais">
                  <Icone nome="relogio" tamanho={15} />Recolher dias passados
                </button>
              )}
            </div>
          )}
        </div>
        <div className="scroll">
          {visao === 'resumo' ? (
            <table className="tabela">
              <thead>
                <tr>
                  <th>Dia</th><th className="dir">Lançamentos</th><th className="dir">Entradas</th><th className="dir">Saídas</th>
                  <th className="dir">Resultado do dia</th><th className="dir">Saldo no fim do dia</th>
                </tr>
              </thead>
              <tbody>
                <tr className="abertura">
                  <td colSpan={5}>Saldo de abertura</td><td className="dir"><Valor v={mes.abertura} /></td>
                </tr>
                {comMarco(diasComLanc.map((d) => ({ data: d.data, el: (
                  <tr key={d.data} className={d.data === dataHoje ? 'hoje' : ''}>
                    <td className="data"><strong>{diaMes(d.data)}</strong> {diaSemana(d.data)}{d.data === dataHoje && <span className="chip hoje-chip">Hoje</span>}</td>
                    <td className="dir num">{d.visiveis.length}</td>
                    <td className="dir">{d.entradas ? <Valor v={d.entradas} cor sinal /> : <span className="mudo">—</span>}</td>
                    <td className="dir">{d.saidas ? <Valor v={d.saidas} cor /> : <span className="mudo">—</span>}</td>
                    <td className="dir"><Valor v={d.entradas + d.saidas} cor sinal /></td>
                    <td className="dir"><Valor v={d.saldo} className="forte" /></td>
                  </tr>
                ) })))}
                {diasComLanc.length === 0 && <tr><td colSpan={6} className="vazio">{filtrando ? 'Nenhum lançamento corresponde aos filtros.' : 'Nenhum lançamento neste mês.'}</td></tr>}
              </tbody>
            </table>
          ) : (
            <table className="tabela">
              <thead>
                <tr>
                  <th>Data</th><th>Descrição</th><th className="col-cat">Categoria</th><th>Status</th>
                  <th className="dir">Valor</th><th className="dir col-saldo">Saldo</th><th className="acoes"><span className="sr">Ações</span></th>
                </tr>
              </thead>
              <tbody>
                <tr className="abertura">
                  <td className="data">{diaMes(`${mes.mes}-01`)}</td><td colSpan={4}>Saldo de abertura</td>
                  <td className="dir col-saldo"><Valor v={mes.abertura} /></td><td />
                </tr>
                {visao === 'lista'
                  ? comMarco(linhas.map((x) => ({ data: x.l.data, el: linhaLanc(x, true) })))
                  : comMarco(diasComLanc.map((d) => {
                    const aberto = !diasFechados.has(d.data);
                    const linhas = [
                      <tr key={d.data} id={`dia-${d.data}`} className={`cabeca-dia ${d.data === dataHoje ? 'hoje' : ''} ${aberto ? '' : 'fechado'}`} onClick={() => alternarDia(d.data)}>
                        <td className="data">
                          <button className="icone dia-toggle" aria-expanded={aberto} aria-label={`${aberto ? 'Recolher' : 'Expandir'} ${diaMes(d.data)}`} onClick={(e) => { e.stopPropagation(); alternarDia(d.data); }}>
                            <Icone nome="baixo" tamanho={15} className={`seta ${aberto ? 'aberta' : ''}`} />
                          </button>
                          <strong>{diaMes(d.data)}</strong> {diaSemana(d.data)}
                        </td>
                        <td colSpan={3}>
                          <span className="resumo-dia">
                            {!aberto && <span className="chip">{d.visiveis.length} lançamento(s)</span>}
                            {d.data === dataHoje && <span className="chip hoje-chip">Hoje</span>}
                            {d.entradas !== 0 && <span>Entradas <Valor v={d.entradas} cor sinal /></span>}
                            {d.saidas !== 0 && <span>Saídas <Valor v={d.saidas} cor /></span>}
                          </span>
                        </td>
                        <td className="dir"><Valor v={d.entradas + d.saidas} cor sinal /></td>
                        <td className="dir col-saldo"><Valor v={d.saldo} className="forte" /></td>
                        <td />
                      </tr>,
                      ...(aberto ? d.visiveis.map((x) => linhaLanc(x, false)) : []),
                    ];
                    return { data: d.data, el: linhas };
                  }))}
                {linhas.length === 0 && (
                  <tr><td colSpan={7} className="vazio">{filtrando ? 'Nenhum lançamento corresponde aos filtros.' : 'Nenhum lançamento neste mês.'}</td></tr>
                )}
              </tbody>
            </table>
          )}
        </div>
        {visao === 'dia' && <p className="nota">Cada dia mostra o resultado (entradas + saídas) e o saldo em caixa ao fim do dia, incluindo previstos.</p>}
      </Painel>

      {editando && (
        <Modal
          titulo={editando === 'novo' ? 'Novo lançamento' : 'Editar lançamento'}
          subtitulo={editando === 'novo' ? nomeMesLongo(mes.mes) : editando.fonte}
          onFechar={() => setEditando(null)}
        >
          <LancamentoForm
            key={editando === 'novo' ? 'novo' : editando.id}
            inicial={editando === 'novo' ? novoPadrao : semId(editando)}
            investimentos={carteira.investimentos}
            onSalvar={salvarForm}
            onCancelar={() => setEditando(null)}
          />
        </Modal>
      )}
    </div>
  );
}
