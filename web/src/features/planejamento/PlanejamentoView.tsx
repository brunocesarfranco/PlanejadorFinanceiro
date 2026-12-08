import { useEffect, useMemo, useState } from 'react';
import { repo } from '../../data/repository';
import { agruparDiasVazios, diasDoMes, saidasPorCategoria, saldoEmConta, type Linha } from '../../domain/saldo';
import { categorias, nomeCategoria, type Carteira, type Categoria, type Lancamento, type NovoLancamento } from '../../domain/schema';
import { diaMes, diaSemana, formatarCompacto, formatarReais, hoje, nomeMes, nomeMesLongo } from '../../domain/money';
import { BarChart, TabelaBarras } from '../../ui/BarChart';
import { Painel } from '../../ui/Card';
import { Icone } from '../../ui/icons';
import { Modal } from '../../ui/Modal';
import { usePreferencia } from '../../ui/preferencias';
import { ehInvestimento, ehProjetado, mesesComProjecao, prever } from '../../domain/projecao';
import { resumirCarteira } from '../../domain/investimentos';
import { useMercado } from '../carteira/useMercado';
import { BotaoCarteira, LegendaCaixa, seriesDoGrafico, useComCarteira } from './graficoCaixa';
import { Valor } from '../../ui/Valor';
import { AbasPlanejamento } from './AbasPlanejamento';
import { AjusteSaldoForm } from './AjusteSaldoForm';
import { LancamentoForm } from './LancamentoForm';

const JANELA_GRAFICO = 24;
/** Colunas da tabela de lançamentos: status, data, descrição, valor, saldo, ações. */
const COLUNAS = 6;

type Props = { carteira: Carteira; mesInicial?: string; executar(acao: () => Promise<unknown>, otimista?: (c: Carteira) => Carteira): Promise<boolean> };
type FiltroStatus = 'todos' | 'previsto' | 'realizado';
type Visao = 'dia' | 'resumo' | 'lista';

const semId = (l: Lancamento): NovoLancamento => {
  const resto: Partial<Lancamento> = { ...l };
  delete resto.id;
  return resto as NovoLancamento;
};


export function PlanejamentoView({ carteira, executar, mesInicial }: Props) {
  const mesHoje = hoje().slice(0, 7);
  /** Mesma base das Previsões: lançamentos + contas fixas projetadas até 5 anos à frente. */
  const meses = useMemo(() => mesesComProjecao(carteira, mesHoje), [carteira, mesHoje]);
  // Carteira de investimentos no fim de cada mês (valor de hoje + aportes previstos), para o gráfico.
  const [comCarteira, setComCarteira] = useComCarteira();
  const mercado = useMercado(carteira);
  const carteiraPorMes = useMemo(() => {
    const ref = hoje();
    const atual = resumirCarteira(carteira, ref, mercado.mercado).atual;
    return new Map(prever(carteira, meses, meses[0].mes, meses.at(-1)!.mes, ref, atual).map((m) => [m.mes, m.carteira]));
  }, [carteira, meses, mercado.mercado]);
  const [mesSel, setMesSel] = useState(mesInicial ?? mesHoje);
  useEffect(() => { if (mesInicial) setMesSel(mesInicial); }, [mesInicial]);
  const [editando, setEditando] = useState<Lancamento | 'novo' | null>(null);
  const [ajustando, setAjustando] = useState(false);
  const [busca, setBusca] = useState('');
  const [cat, setCat] = useState<Categoria | ''>('');
  const [status, setStatus] = useState<FiltroStatus>('todos');
  const [verTabela, setVerTabela] = useState(false);
  const [escala, setEscala] = useState<'mensal' | 'diario'>('mensal');
  const comCarteiraNoGrafico = comCarteira && escala === 'mensal';
  const [visao, setVisao] = useState<Visao>('dia');
  /** Dias expandidos na visão "Por dia" (AAAA-MM-DD); por padrão só o dia de hoje (data do sistema) vem aberto. */
  const [diasAbertos, setDiasAbertos] = useState<Set<string>>(() => new Set([hoje()]));
  const alternarDia = (data: string) =>
    setDiasAbertos((s) => { const n = new Set(s); if (n.has(data)) n.delete(data); else n.add(data); return n; });

  const achado = meses.findIndex((m) => m.mes >= mesSel);
  const i = achado < 0 ? meses.length - 1 : achado;
  const mes = meses[i];
  const resultado = mes.entradas + mes.saidas;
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
  const ehMesAtualBase = mes.mes === mesHoje;
  const dias = diasDoMes(mes);
  const visiveis = new Set(linhas.map((x) => x.l.id));
  const todosOsDias = dias.map((d) => ({ ...d, visiveis: d.linhas.filter((x) => visiveis.has(x.l.id)) }));
  const diasComLanc = todosOsDias.filter((d) => d.visiveis.length > 0);
  const todosAbertos = diasComLanc.length > 0 && diasComLanc.every((d) => diasAbertos.has(d.data));
  /** Sem filtro, as visões por dia mostram o mês inteiro (dias vazios inclusive); filtrando, só os dias que batem. */
  const diasTabela = filtrando ? diasComLanc : todosOsDias;
  /** Dias vazios seguidos viram uma linha só; hoje fica sempre visível. */
  const blocos = agruparDiasVazios(diasTabela, (d) => d.visiveis.length > 0, ehMesAtualBase ? dataHoje : undefined);
  const dataDoBloco = (b: (typeof blocos)[number]) => (b.tipo === 'dia' ? b.dia.data : b.de);
  const rotuloVazio = (b: { de: string; ate: string }) =>
    b.de === b.ate ? `${diaMes(b.de)} ${diaSemana(b.de)} · sem lançamento previsto` : `${diaMes(b.de)} a ${diaMes(b.ate)} · sem lançamento previsto`;

  // --- Hoje: saldo do dia e o que ainda está pendente ---
  const ehMesAtual = mes.mes === mesHoje;
  const saldoConta = saldoEmConta(carteira);
  const pendentesValor = (ls: Lancamento[]) => ls.reduce((t, l) => t + (l.valorCentavos ?? 0), 0);
  const pendentes = carteira.lancamentos.filter((l) => l.status === 'previsto' && l.data <= dataHoje && l.valorCentavos !== null);
  const [ah, mh, dh] = dataHoje.split('-').map(Number);
  const hojeExtenso = new Date(ah, mh - 1, dh).toLocaleDateString('pt-BR', { weekday: 'long', day: 'numeric', month: 'long' }).replace(/^./, (x) => x.toUpperCase());
  /** Data do primeiro grupo depois de hoje: o marcador "Hoje" entra antes dele (ou no fim). */
  const marcoHoje = (
    <tr key="marco-hoje" id="marco-hoje" className="marco-hoje">
      <td colSpan={COLUNAS}>
        <span><Icone nome="relogio" tamanho={14} />Hoje, {diaMes(dataHoje)} · saldo em conta <Valor v={saldoConta} className="forte" /></span>
        <span className="mudo">acima: dias passados · abaixo: próximos dias</span>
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

  /** Gráfico mensal: janela de 24 meses em torno do mês escolhido (o período vai a 5 anos). */
  const iniJanela = Math.max(0, Math.min(i - 6, meses.length - JANELA_GRAFICO));
  const mesesGrafico = meses.slice(iniJanela, iniJanela + JANELA_GRAFICO);
  const barras = escala === 'mensal'
    ? mesesGrafico.map((m) => ({
        rotulo: nomeMes(m.mes), titulo: nomeMesLongo(m.mes),
        valores: comCarteiraNoGrafico ? { caixa: m.fechamento, carteira: carteiraPorMes.get(m.mes) ?? 0 } : { caixa: m.fechamento },
        projetado: m.mes > mesHoje, ativo: m === mes,
      }))
    : dias.map((d) => ({
        rotulo: d.data.slice(8), titulo: `${diaSemana(d.data)}, ${diaMes(d.data)}`, valores: { caixa: d.saldo },
        projetado: d.data > dataHoje, ativo: d.data === dataHoje,
      }));
  const selecionarBarra = (k: number) => {
    if (escala === 'mensal') return setMesSel(mesesGrafico[k].mes);
    setVisao((v) => (v === 'lista' ? 'dia' : v));
    setDiasAbertos((s) => new Set(s).add(dias[k].data));
    requestAnimationFrame(() => document.getElementById(`dia-${dias[k].data}`)?.scrollIntoView({ behavior: 'smooth', block: 'center' }));
  };

  const novoPadrao: NovoLancamento = {
    data: mes.mes === mesHoje ? hoje() : `${mes.mes}-01`,
    fonte: '', descricao: '', valorCentavos: null, categoria: 'outros', status: 'previsto',
  };

  /**
   * Edição e exclusão aparecem na hora (otimista); criação espera o id vindo da API.
   * Lançamento projetado (conta fixa além do gerado) não existe na API: editar = criar o lançamento real.
   */
  const salvar = async (dados: NovoLancamento, id?: string) =>
    id && !id.startsWith('proj:')
      ? executar(() => repo.atualizar(id, dados), (c) => ({ ...c, lancamentos: c.lancamentos.map((x) => (x.id === id ? { ...dados, id } : x)) }))
      : executar(() => repo.criar(dados));
  const remover = (l: Lancamento) =>
    executar(() => repo.remover(l.id), (c) => ({ ...c, lancamentos: c.lancamentos.filter((x) => x.id !== l.id) }));

  // --- Saldo em conta sempre visível: flutua quando a faixa "Hoje" sai da tela ---
  const [saldoFixo, setSaldoFixo] = usePreferencia<boolean>('planejamento.saldoFixo', true);
  /** Callback ref: a faixa some quando o painel de lançamentos é recolhido. */
  const [faixa, setFaixa] = useState<HTMLDivElement | null>(null);
  const [faixaVisivel, setFaixaVisivel] = useState(true);
  useEffect(() => {
    if (!faixa) return setFaixaVisivel(false);
    const obs = new IntersectionObserver(([e]) => setFaixaVisivel(e.isIntersecting || e.boundingClientRect.top > 0));
    obs.observe(faixa);
    return () => obs.disconnect();
  }, [faixa]);
  const voltarParaFaixa = () =>
    faixa ? faixa.scrollIntoView({ behavior: 'smooth', block: 'center' }) : window.scrollTo({ top: 0, behavior: 'smooth' });
  const salvarForm = async (dados: NovoLancamento) => {
    if (await salvar(dados, editando && editando !== 'novo' ? editando.id : undefined)) {
      setEditando(null);
      if (dados.data.slice(0, 7) !== mes.mes) setMesSel(dados.data.slice(0, 7));
    }
  };

  /** Linha de lançamento. `mostrarSaldo`: saldo corrido depois dele (só na Lista; no extrato por dia vale o saldo do fim do dia). */
  const linhaLanc = ({ l, saldo }: Linha, comData: boolean, mostrarSaldo: boolean) => {
    const feito = l.status === 'realizado';
    const sub = [nomeCategoria[l.categoria], l.descricao].filter(Boolean).join(' · ');
    return (
      <tr key={l.id} className={`${feito ? 'feito' : ''} ${comData ? '' : 'item-dia'}`}>
        <td className="col-check">
          <button
            className={`check ${l.status}`} aria-pressed={feito}
            aria-label={`${l.fonte}: ${feito ? 'realizado' : 'previsto'}. Clique para marcar como ${feito ? 'previsto' : 'realizado'}`}
            title={feito ? 'Realizado (clique para voltar a previsto)' : 'Previsto (clique para marcar como realizado)'}
            onClick={() => salvar({ ...semId(l), status: feito ? 'previsto' : 'realizado' }, l.id)}
          >{feito && <Icone nome="check" tamanho={12} />}</button>
        </td>
        <td className="data">{comData && diaMes(l.data)}</td>
        <td>
          <div className="fonte">
            {l.fonte}
            {l.recorrenciaId && <span className="marca-fixa" title="Conta fixa: data e valor vêm de Contas fixas"><Icone nome="repetir" tamanho={12} /></span>}
            {ehProjetado(l) && <span className="chip projecao" title="Projeção da conta fixa: ainda não é um lançamento. Editar ou mudar o status cria o lançamento.">projeção</span>}
          </div>
          {(sub || l.obs) && <div className="desc">{sub}{l.obs && <span title={l.obs}> · obs.</span>}</div>}
        </td>
        <td className="dir">
          {l.valorCentavos === null ? <span className="chip">a definir</span>
            : ehInvestimento(l) ? <span className="transferencia" title={l.valorCentavos < 0 ? 'Aporte: sai da conta e vai para a carteira (não é despesa)' : 'Resgate: volta da carteira para a conta'}>
                <Valor v={l.valorCentavos} sinal /><small>{l.valorCentavos < 0 ? '→ carteira' : '← carteira'}</small>
              </span>
            : <Valor v={l.valorCentavos} cor sinal />}
        </td>
        <td className="dir col-saldo">{mostrarSaldo && <Valor v={saldo} className="mudo" />}</td>
        <td className="acoes">
          <button className="icone" onClick={() => setEditando(l)} aria-label={`Editar ${l.fonte}`} title="Editar"><Icone nome="editar" tamanho={16} /></button>
          {!ehProjetado(l) && <button className="icone perigo" onClick={() => confirm(`Excluir "${l.fonte}"?`) && remover(l)} aria-label={`Excluir ${l.fonte}`} title="Excluir"><Icone nome="lixo" tamanho={16} /></button>}
        </td>
      </tr>
    );
  };

  /** Navegação entre meses: no topo da página e no painel de lançamentos (compacto). */
  const seletorMes = (compacto = false) => (
    <div className={`seletor-mes ${compacto ? 'compacto' : ''}`} role="group" aria-label="Mês">
      <button className="icone" aria-label="Mês anterior" title="Mês anterior" disabled={i <= 0} onClick={() => setMesSel(meses[i - 1].mes)}><Icone nome="esq" /></button>
      <strong>{compacto ? nomeMes(mes.mes) : nomeMesLongo(mes.mes)}</strong>
      <button className="icone" aria-label="Próximo mês" title="Próximo mês" disabled={i >= meses.length - 1} onClick={() => setMesSel(meses[i + 1].mes)}><Icone nome="dir" /></button>
      {mes.mes !== mesHoje && <button className="fantasma" onClick={() => setMesSel(mesHoje)}>Hoje</button>}
    </div>
  );

  return (
    <div className="pagina">
      <header className="pagina-topo">
        <div>
          <h1>Planejamento Financeiro</h1>
          <p className="mudo">Fluxo de caixa mensal, realizado e projetado.</p>
        </div>
        {seletorMes()}
        <button className="primario" onClick={() => setEditando('novo')}><Icone nome="mais" />Novo lançamento</button>
      </header>
      <AbasPlanejamento atual="mes" />

      <section className="card resumo-mes" aria-label={`Resumo de ${nomeMesLongo(mes.mes)}`}>
        <div className="resumo-conta">
          <div className="rc"><span className="rotulo">Abertura</span><Valor v={mes.abertura} /></div>
          <span className="op" aria-hidden="true">+</span>
          <div className="rc"><span className="rotulo">Entradas</span><Valor v={mes.entradas} className="pos" /></div>
          <span className="op" aria-hidden="true">−</span>
          <div className="rc"><span className="rotulo">Saídas</span><Valor v={Math.abs(mes.saidas)} className="neg" /></div>
          {mes.aportes !== 0 && (
            <>
              <span className="op" aria-hidden="true">{mes.aportes < 0 ? '−' : '+'}</span>
              <div className="rc" title={mes.aportes < 0 ? 'Aportes: saem da conta e vão para a carteira (não são despesa)' : 'Resgates: voltam da carteira para a conta'}>
                <span className="rotulo">{mes.aportes < 0 ? 'Aportes' : 'Resgates'}</span><Valor v={Math.abs(mes.aportes)} className="carteira" />
              </div>
            </>
          )}
          <span className="op" aria-hidden="true">=</span>
          <div className="rc final"><span className="rotulo">Saldo final de {nomeMes(mes.mes)}</span><Valor v={mes.fechamento} className="forte" /></div>
        </div>
        <p className="resumo-nota">
          Resultado do mês <Valor v={resultado} cor sinal /> · {mes.linhas.length} lançamento(s)
          {mes.aDefinir > 0 && <> · <strong>{mes.aDefinir} a definir</strong> (fora do saldo)</>}
        </p>
      </section>

      <div className="grade-2">
        <Painel
          id="plan-evolucao"
          titulo="Evolução do saldo"
          className="largo"
          resumo={<span className="mudo">Fechamento de {nomeMes(mes.mes)} <Valor v={mes.fechamento} className="forte" /></span>}
          acoes={
            <>
              {comCarteiraNoGrafico ? <LegendaCaixa comCarteira /> : <span className="legenda-inline"><i className="amostra" /> Realizado/atual <i className="amostra projetado" /> Projetado</span>}
              {escala === 'mensal' && <BotaoCarteira ativo={comCarteira} onAlternar={() => setComCarteira(!comCarteira)} />}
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
            ? <TabelaBarras series={seriesDoGrafico(comCarteiraNoGrafico)} barras={barras} valor={formatarReais} />
            : <BarChart series={seriesDoGrafico(comCarteiraNoGrafico)} barras={barras} eixo={formatarCompacto} valor={formatarReais} onSelecionar={selecionarBarra} rotuloTotal="Patrimônio" preencher />}
          <p className="nota">
            {escala === 'mensal' ? `Saldo em conta no fim de cada mês${comCarteiraNoGrafico ? ' + carteira de investimentos (valor de hoje + aportes previstos)' : ''}. Clique em um mês para abrir seus lançamentos.` : `Saldo no fim de cada dia de ${nomeMesLongo(mes.mes)}. Clique em um dia para vê-lo na tabela.`}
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
            {seletorMes(true)}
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
        <div className="faixa-hoje" role="status" ref={setFaixa}>
          <div className="faixa-hoje-dia">
            <span className="rotulo">Hoje</span>
            <strong>{hojeExtenso}</strong>
            {!ehMesAtual && <button className="link" onClick={irParaHoje}>Ir para hoje</button>}
          </div>
          <dl>
            <div className="destaque" title="Saldo atual da conta corrente: saldo inicial + tudo o que já foi marcado como realizado.">
              <dt>Saldo em conta <button className="link pequeno" onClick={() => setAjustando(true)} title="Informar o saldo real do banco">Ajustar</button></dt>
              <dd><Valor v={saldoConta} /></dd>
            </div>
            <div title="Lançamentos previstos com data até hoje que ainda não foram marcados como realizados.">
              <dt>Pendente até hoje</dt>
              <dd>{pendentes.length ? <><Valor v={pendentesValor(pendentes)} cor sinal /> <span className="mudo">({pendentes.length})</span></> : <span className="mudo">nada</span>}</dd>
            </div>
          </dl>
          <label className="alternar" title="Mostra o saldo em conta num cartão flutuante enquanto você rola a página">
            <input type="checkbox" checked={saldoFixo} onChange={(e) => setSaldoFixo(e.target.checked)} />
            Fixar saldo ao rolar
          </label>
        </div>
        <div className="barra-tabela">
          <div className="segmentado pequeno" role="group" aria-label="Visualização">
            {([['dia', 'Por dia'], ['resumo', 'Resumo'], ['lista', 'Lista']] as const).map(([v, nome]) => (
              <button key={v} className={visao === v ? 'ativo' : ''} aria-pressed={visao === v} onClick={() => setVisao(v)}>{nome}</button>
            ))}
          </div>
          {visao === 'dia' && diasComLanc.length > 0 && (
            <div className="barra-tabela-acoes">
              <button className="fantasma" onClick={() => setDiasAbertos(todosAbertos ? new Set() : new Set(diasComLanc.map((d) => d.data)))}>
                <Icone nome="baixo" tamanho={15} className={`seta ${todosAbertos ? 'aberta' : ''}`} />{todosAbertos ? 'Recolher tudo' : 'Expandir tudo'}
              </button>
              {diasComLanc.some((d) => d.data < dataHoje) && (
                <button className="fantasma" onClick={() => setDiasAbertos(new Set(diasComLanc.filter((d) => d.data >= dataHoje).map((d) => d.data)))} title="Expande só hoje e os próximos dias; recolhe os anteriores">
                  <Icone nome="relogio" tamanho={15} />Recolher passados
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
                  <th className="dir" title="Aportes (−) e resgates (+) de investimento: o dinheiro vai para a carteira, não é despesa">Aportes</th>
                  <th className="dir">Saldo no fim do dia</th>
                </tr>
              </thead>
              <tbody>
                <tr className="abertura"><td colSpan={COLUNAS - 1}>Saldo de abertura</td><td className="dir"><Valor v={mes.abertura} /></td></tr>
                {comMarco(blocos.map((b) => ({ data: dataDoBloco(b), el: b.tipo === 'vazio' ? (
                  <tr key={`v${b.de}`} className="dia-vazio"><td colSpan={COLUNAS - 1}>{rotuloVazio(b)}</td><td className="dir"><Valor v={b.saldo} className="mudo" /></td></tr>
                ) : (
                  <tr key={b.dia.data} className={b.dia.data === dataHoje ? 'hoje' : ''}>
                    <td className="data"><strong>{diaMes(b.dia.data)}</strong> {diaSemana(b.dia.data)}{b.dia.data === dataHoje && <span className="chip hoje-chip">Hoje</span>}</td>
                    <td className="dir num">{b.dia.visiveis.length}</td>
                    <td className="dir">{b.dia.entradas ? <Valor v={b.dia.entradas} cor sinal /> : <span className="mudo">—</span>}</td>
                    <td className="dir">{b.dia.saidas ? <Valor v={b.dia.saidas} cor /> : <span className="mudo">—</span>}</td>
                    <td className="dir">{b.dia.aportes ? <Valor v={b.dia.aportes} sinal /> : <span className="mudo">—</span>}</td>
                    <td className="dir"><Valor v={b.dia.saldo} className="forte" /></td>
                  </tr>
                ) })))}
                {filtrando && diasComLanc.length === 0 && <tr><td colSpan={COLUNAS} className="vazio">Nenhum lançamento corresponde aos filtros.</td></tr>}
                {!filtrando && <tr className="fechamento"><td colSpan={COLUNAS - 1}>Saldo final de {nomeMesLongo(mes.mes)}</td><td className="dir"><Valor v={mes.fechamento} className="forte" /></td></tr>}
              </tbody>
            </table>
          ) : (
            <table className="tabela">
              <thead>
                <tr>
                  <th className="col-check"><span className="sr">Status</span></th><th>Data</th><th>Descrição</th><th className="dir">Valor</th>
                  <th className="dir col-saldo">{visao === 'lista' ? 'Saldo após' : 'Saldo no fim do dia'}</th><th className="acoes"><span className="sr">Ações</span></th>
                </tr>
              </thead>
              <tbody>
                <tr className="abertura"><td colSpan={COLUNAS - 2}>Saldo de abertura</td><td className="dir col-saldo"><Valor v={mes.abertura} /></td><td /></tr>
                {visao === 'lista'
                  ? comMarco(linhas.map((x) => ({ data: x.l.data, el: linhaLanc(x, true, true) })))
                  : comMarco(blocos.map((b) => {
                    if (b.tipo === 'vazio') return { data: b.de, el: (
                      <tr key={`v${b.de}`} className="dia-vazio">
                        <td colSpan={COLUNAS - 2}>{rotuloVazio(b)}</td>
                        <td className="dir col-saldo"><Valor v={b.saldo} className="mudo" /></td><td />
                      </tr>
                    ) };
                    const d = b.dia;
                    const aberto = diasAbertos.has(d.data);
                    return { data: d.data, el: [
                      <tr key={d.data} id={`dia-${d.data}`} className={`cabeca-dia ${d.data === dataHoje ? 'hoje' : ''} ${aberto ? '' : 'fechado'}`} onClick={() => alternarDia(d.data)}>
                        <td colSpan={3}>
                          <span className="dia-titulo">
                            <button className="icone dia-toggle" aria-expanded={aberto} aria-label={`${aberto ? 'Recolher' : 'Expandir'} ${diaMes(d.data)}`} onClick={(e) => { e.stopPropagation(); alternarDia(d.data); }}>
                              <Icone nome="baixo" tamanho={15} className={`seta ${aberto ? 'aberta' : ''}`} />
                            </button>
                            <strong>{diaMes(d.data)}</strong> {diaSemana(d.data)}
                            {d.data === dataHoje && <span className="chip hoje-chip">Hoje</span>}
                            {!aberto && (
                              <span className="resumo-dia">
                                <span className="chip">{d.visiveis.length} lançamento(s)</span>
                                {d.entradas !== 0 && <span>Entradas <Valor v={d.entradas} cor sinal /></span>}
                                {d.saidas !== 0 && <span>Saídas <Valor v={d.saidas} cor /></span>}
                                {d.aportes !== 0 && <span>{d.aportes < 0 ? 'Aporte' : 'Resgate'} <Valor v={d.aportes} sinal /></span>}
                              </span>
                            )}
                          </span>
                        </td>
                        <td className="dir resultado-dia" title="Resultado do dia: entradas + saídas">{d.entradas + d.saidas !== 0 ? <Valor v={d.entradas + d.saidas} cor sinal /> : <span className="mudo">—</span>}</td>
                        <td className="dir col-saldo" title="Saldo em conta no fim do dia"><Valor v={d.saldo} className="forte" /></td>
                        <td />
                      </tr>,
                      ...(aberto ? d.visiveis.map((x) => linhaLanc(x, false, false)) : []),
                    ] };
                  }))}
                {linhas.length === 0 && (filtrando || visao === 'lista') && (
                  <tr><td colSpan={COLUNAS} className="vazio">{filtrando ? 'Nenhum lançamento corresponde aos filtros.' : 'Nenhum lançamento neste mês.'}</td></tr>
                )}
                {!filtrando && <tr className="fechamento"><td colSpan={COLUNAS - 2}>Saldo final de {nomeMesLongo(mes.mes)}</td><td className="dir col-saldo"><Valor v={mes.fechamento} className="forte" /></td><td /></tr>}
              </tbody>
            </table>
          )}
        </div>
        {visao === 'dia' && <p className="nota">O saldo em negrito é o saldo em conta no fim de cada dia (resultado do dia = entradas + saídas). Dias sem lançamento ficam agrupados.</p>}
      </Painel>

      {ajustando && (
        <Modal titulo="Ajustar saldo em conta" subtitulo="Confira com o extrato do banco" onFechar={() => setAjustando(false)}>
          <AjusteSaldoForm saldoConta={saldoConta} onCancelar={() => setAjustando(false)}
            onSalvar={async (l) => { if (await salvar(l)) setAjustando(false); }} />
        </Modal>
      )}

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

      {saldoFixo && !faixaVisivel && (
        <aside className="saldo-flutuante" aria-label="Saldo em conta">
          <button className="saldo-flutuante-corpo" onClick={voltarParaFaixa} title="Voltar para a faixa de hoje">
            <span className="mudo">Saldo em conta</span>
            <Valor v={saldoConta} className="forte" />
            {pendentes.length > 0 && <span className="mudo pequeno">pendente <Valor v={pendentesValor(pendentes)} cor sinal /></span>}
          </button>
          <button className="icone" onClick={() => setSaldoFixo(false)} aria-label="Não fixar o saldo" title="Não fixar"><Icone nome="fechar" tamanho={14} /></button>
        </aside>
      )}
    </div>
  );
}
