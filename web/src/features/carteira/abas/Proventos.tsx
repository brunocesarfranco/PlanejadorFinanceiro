import { useMemo, useState } from 'react';
import { proventosRecentes } from '../../../domain/investimentos';
import { formatarCentavos, formatarCompacto, formatarPct, formatarQuantidade, formatarReais, nomeMes, nomeMesLongo } from '../../../domain/money';
import { mesesAntes } from '../../../domain/rentabilidade';
import { nomeProvento, nomeTipo, type Provento, type TipoInvestimento } from '../../../domain/schema';
import { BarChart, type Serie } from '../../../ui/BarChart';
import { Painel } from '../../../ui/Card';
import { Donut } from '../../../ui/Donut';
import { Icone } from '../../../ui/icons';
import { Valor } from '../../../ui/Valor';
import { dataBr, type CtxCarteira } from '../comum';
import { SeletorTipo, tiposPresentes } from '../graficos';

const MESES = ['Jan', 'Fev', 'Mar', 'Abr', 'Mai', 'Jun', 'Jul', 'Ago', 'Set', 'Out', 'Nov', 'Dez'];
/** Cores das fatias por ativo: ordem fixa da paleta; o excedente vira "Outros". */
const CORES = ['var(--s1)', 'var(--s2)', 'var(--s3)', 'var(--s4)', 'var(--s5)', 'var(--s6)'];
const POR_PAGINA = 20;

export function Proventos({ carteira, resumo, ref, novoProvento, editarProvento, removerProvento, importar }: CtxCarteira) {
  const inv = useMemo(() => new Map(carteira.investimentos.map((i) => [i.id, i])), [carteira.investimentos]);
  const [escala, setEscala] = useState<'mensal' | 'anual'>('mensal');
  const [janela, setJanela] = useState<'12m' | 'tudo'>('12m');
  const [tipoGrafico, setTipoGrafico] = useState<TipoInvestimento | ''>('');
  const [filtroHist, setFiltroHist] = useState<'recebidos' | 'receber' | 'todos'>('recebidos');
  const [ano, setAno] = useState(ref.slice(0, 4));
  const [tipoLista, setTipoLista] = useState<TipoInvestimento | ''>('');
  const [ativo, setAtivo] = useState('');
  const [pagina, setPagina] = useState(1);

  const pvs = carteira.proventos;
  if (pvs.length === 0)
    return (
      <section className="card vazio-grande">
        <Icone nome="cofre" tamanho={32} />
        <p>Nenhum provento registrado ainda.<br />Sincronize pelo link público do Investidor10, cole a tela de Proventos ou lance manualmente.</p>
        <div className="acoes-topo">
          <button onClick={importar}><Icone nome="tabela" />Sincronizar com o Investidor10</button>
          <button className="primario" onClick={() => novoProvento()}><Icone nome="mais" />Novo provento</button>
        </div>
      </section>
    );

  const tipoDe = (p: Provento) => inv.get(p.investimentoId)?.tipo ?? 'outros';
  const tipos = tiposPresentes([...new Set(pvs.map(tipoDe))]);
  const inicio12 = mesesAntes(ref, 12);
  const recebidos = pvs.filter((p) => p.data <= ref);
  const ult12 = recebidos.filter((p) => p.data > inicio12);
  const total12 = ult12.reduce((s, p) => s + p.valorCentavos, 0);
  const aReceber = pvs.filter((p) => p.data > ref);
  const totalReceber = aReceber.reduce((s, p) => s + p.valorCentavos, 0);
  const meses12 = Math.min(12, mesesDesde(recebidos.map((p) => p.data).sort()[0] ?? ref, ref));

  // Distribuição dos últimos 12 meses por ativo
  const porAtivo = new Map<string, number>();
  for (const p of ult12) porAtivo.set(p.investimentoId, (porAtivo.get(p.investimentoId) ?? 0) + p.valorCentavos);
  const ordenados = [...porAtivo].sort((a, b) => b[1] - a[1]);
  const fatias = ordenados.slice(0, 5).map(([id, v], i) => ({ chave: id, nome: inv.get(id)?.nome ?? '—', valor: v, cor: CORES[i] }));
  const resto = ordenados.slice(5).reduce((s, [, v]) => s + v, 0);
  if (resto > 0) fatias.push({ chave: 'outros', nome: `Outros (${ordenados.length - 5})`, valor: resto, cor: CORES[5] });

  // Evolução (barras empilhadas recebido + a receber)
  const doTipo = (p: Provento) => !tipoGrafico || tipoDe(p) === tipoGrafico;
  const chave = (d: string) => (escala === 'mensal' ? d.slice(0, 7) : d.slice(0, 4));
  const datas = pvs.map((p) => p.data).sort();
  const grupos: string[] = [];
  if (escala === 'mensal') {
    const ini = janela === '12m' ? inicio12.slice(0, 7) : datas[0].slice(0, 7);
    const fim = janela === '12m' ? ref.slice(0, 7) : datas.at(-1)!.slice(0, 7);
    for (let m = ini; m <= fim; m = proximo(m)) grupos.push(m);
    if (janela === '12m' && grupos.length > 13) grupos.splice(0, grupos.length - 13);
  } else for (let a = Number(datas[0].slice(0, 4)); a <= Number(datas.at(-1)!.slice(0, 4)); a++) grupos.push(String(a));
  const series: Serie[] = [
    { chave: 'recebido', nome: 'Recebidos', cor: 'var(--s1)' },
    { chave: 'receber', nome: 'A receber', cor: 'var(--s1-claro)' },
  ];
  const barras = grupos.map((g) => {
    const doGrupo = pvs.filter((p) => doTipo(p) && chave(p.data) === g);
    return {
      rotulo: escala === 'mensal' ? nomeMes(g) : g,
      titulo: escala === 'mensal' ? nomeMesLongo(g) : g,
      ativo: g === chave(ref),
      valores: {
        recebido: doGrupo.filter((p) => p.data <= ref).reduce((s, p) => s + p.valorCentavos, 0),
        receber: doGrupo.filter((p) => p.data > ref).reduce((s, p) => s + p.valorCentavos, 0),
      },
    };
  });

  // Histórico mensal (ano × mês)
  const filtroH = (p: Provento) => (filtroHist === 'todos' || (filtroHist === 'recebidos' ? p.data <= ref : p.data > ref));
  const anos = [...new Set(pvs.map((p) => p.data.slice(0, 4)))].sort().reverse();
  const historico = anos.map((a) => {
    const meses = MESES.map((_, i) => pvs.filter((p) => filtroH(p) && p.data.startsWith(`${a}-${String(i + 1).padStart(2, '0')}`)).reduce((s, p) => s + p.valorCentavos, 0));
    const total = meses.reduce((s, v) => s + v, 0);
    return { ano: a, meses, total, media: total / 12 };
  }).filter((l) => l.total > 0);
  const totalHist = historico.reduce((s, l) => s + l.total, 0);

  // Lista
  const lista = proventosRecentes(pvs).filter((p) => (ano === 'todos' || p.data.startsWith(ano)) && (!tipoLista || tipoDe(p) === tipoLista) && (!ativo || p.investimentoId === ativo));
  const totalLista = lista.reduce((s, p) => s + p.valorCentavos, 0);
  const visiveis = lista.slice(0, pagina * POR_PAGINA);
  const ativosComPv = [...new Set(pvs.map((p) => p.investimentoId))].map((id) => inv.get(id)).filter(Boolean).sort((a, b) => a!.nome.localeCompare(b!.nome));

  return (
    <>
      <div className="grade-lateral">
        <section className="card resumo-lateral">
          <h2>Resumo</h2>
          <div className="rl-bloco">
            <span className="rl-rotulo">Média mensal (últ. 12 meses)</span>
            <strong className="rl-valor"><Valor v={Math.round(total12 / Math.max(meses12, 1))} /></strong>
            {resumo.aplicado > 0 && <span className="mudo">Yield on cost 12M: <strong className="num">{formatarPct(total12 / resumo.aplicado)}</strong></span>}
          </div>
          <div className="rl-bloco">
            <span className="rl-rotulo">Total de 12 meses</span>
            <strong className="rl-valor"><Valor v={total12} /></strong>
          </div>
          <div className="rl-bloco">
            <span className="rl-rotulo">Total da carteira</span>
            <strong className="rl-valor"><Valor v={resumo.proventos} /></strong>
          </div>
          <div className="rl-bloco">
            <span className="rl-rotulo">A receber</span>
            <strong className="rl-valor"><Valor v={totalReceber} /></strong>
            <span className="mudo">{aReceber.length} pagamento(s) anunciados</span>
          </div>
          <div className="rl-bloco">
            <span className="rl-rotulo">Distribuição em 12 meses</span>
            {fatias.length ? <Donut fatias={fatias} rotuloCentro="12 meses" centro={formatarCompacto(total12)} valor={formatarReais} tamanho={180} /> : <p className="mudo">Nada recebido nos últimos 12 meses.</p>}
          </div>
        </section>

        <div className="pilha">
        <Painel id="prov-evolucao" titulo="Evolução de proventos"
          acoes={
            <>
              <div className="segmentado pequeno" role="group" aria-label="Escala">
                <button className={escala === 'mensal' ? 'ativo' : ''} aria-pressed={escala === 'mensal'} onClick={() => setEscala('mensal')}>Mensal</button>
                <button className={escala === 'anual' ? 'ativo' : ''} aria-pressed={escala === 'anual'} onClick={() => setEscala('anual')}>Anual</button>
              </div>
              {escala === 'mensal' && (
                <label className="seletor"><Icone nome="relogio" tamanho={15} />
                  <select value={janela} onChange={(e) => setJanela(e.target.value as '12m' | 'tudo')} aria-label="Período">
                    <option value="12m">Últimos 12 meses</option>
                    <option value="tudo">Todo o período</option>
                  </select>
                </label>
              )}
              <SeletorTipo valor={tipoGrafico} tipos={tipos} onMudar={setTipoGrafico} />
            </>
          }>
          <div className="painel-corpo">
            <div className="legenda-linha centro">{series.map((s) => <span key={s.chave}><i style={{ background: s.cor }} />{s.nome}</span>)}</div>
            <BarChart series={series} barras={barras} eixo={formatarCompacto} valor={formatarReais} altura={320} preencher />
          </div>
        </Painel>

      <Painel id="prov-historico" titulo="Histórico mensal"
        resumo={<span className="mudo">Total <Valor v={totalHist} /></span>}
        acoes={
          <>
            <span className="total-destaque">Total <Valor v={totalHist} /></span>
            <label className="seletor"><Icone nome="filtro" tamanho={15} />
              <select value={filtroHist} onChange={(e) => setFiltroHist(e.target.value as typeof filtroHist)} aria-label="Situação">
                <option value="recebidos">Recebidos</option>
                <option value="receber">A receber</option>
                <option value="todos">Todos</option>
              </select>
            </label>
          </>
        }>
        <div className="scroll">
          <table className="tabela tabela-mensal">
            <thead><tr><th>Ano</th>{MESES.map((m) => <th key={m} className="dir">{m}</th>)}<th className="dir">Média</th><th className="dir">Total</th></tr></thead>
            <tbody>
              {historico.map((l) => (
                <tr key={l.ano}>
                  <td className="fonte">{l.ano}</td>
                  {l.meses.map((v, i) => <td key={i} className={`dir num valor ${v ? '' : 'mudo'}`}>{v ? formatarCentavos(v) : '—'}</td>)}
                  <td className="dir num valor destaque-col">{formatarCentavos(Math.round(l.media))}</td>
                  <td className="dir num valor destaque-col forte">{formatarCentavos(l.total)}</td>
                </tr>
              ))}
              {historico.length === 0 && <tr><td colSpan={15} className="vazio">Nada neste filtro.</td></tr>}
            </tbody>
          </table>
        </div>
      </Painel>
        </div>
      </div>

      <Painel id="prov-lista" titulo={<>Meus proventos <span className="contagem">{lista.length}</span></>}
        resumo={<span className="mudo">Total <Valor v={totalLista} /></span>}
        acoes={
          <>
            <span className="total-destaque">Total <Valor v={totalLista} /></span>
            <label className="seletor"><Icone nome="relogio" tamanho={15} />
              <select value={ano} onChange={(e) => { setAno(e.target.value); setPagina(1); }} aria-label="Ano">
                {anos.map((a) => <option key={a} value={a}>{a}</option>)}
                <option value="todos">Todos os anos</option>
              </select>
            </label>
            <SeletorTipo valor={tipoLista} tipos={tipos} onMudar={(t) => { setTipoLista(t); setPagina(1); }} />
            <label className="seletor"><Icone nome="carteira" tamanho={15} />
              <select value={ativo} onChange={(e) => { setAtivo(e.target.value); setPagina(1); }} aria-label="Ativo">
                <option value="">Todos os ativos</option>
                {ativosComPv.map((i) => <option key={i!.id} value={i!.id}>{i!.nome}</option>)}
              </select>
            </label>
            <button className="primario" onClick={() => novoProvento(ativo || undefined)}><Icone nome="mais" />Novo</button>
          </>
        }>
        <div className="scroll">
          <table className="tabela">
            <thead>
              <tr>
                <th>Ativo</th><th className="col-opcional">Tipo de ativo</th><th>Status</th><th>Tipo</th>
                <th className="col-opcional">Data com</th><th>Pagamento</th><th className="dir col-opcional">Quantidade</th>
                <th className="dir col-opcional">Valor por cota</th><th className="dir col-opcional">Valor bruto</th><th className="dir">Líquido</th>
                <th className="acoes"><span className="sr">Ações</span></th>
              </tr>
            </thead>
            <tbody>
              {visiveis.map((p) => {
                const i = inv.get(p.investimentoId);
                const bruto = p.valorBrutoCentavos ?? p.valorCentavos;
                return (
                  <tr key={p.id}>
                    <td><span className="fonte">{i?.nome ?? '—'}</span></td>
                    <td className="col-opcional mudo">{i ? nomeTipo[i.tipo] : '—'}</td>
                    <td>{p.data > ref ? <span className="chip status-receber"><Icone nome="relogio" tamanho={13} />A receber</span> : <span className="chip compra"><Icone nome="check" tamanho={13} />Pago</span>}</td>
                    <td>{nomeProvento[p.tipo]}</td>
                    <td className="data col-opcional">{p.dataCom ? dataBr(p.dataCom) : '—'}</td>
                    <td className="data">{dataBr(p.data)}</td>
                    <td className="dir num col-opcional">{p.quantidade ? formatarQuantidade(p.quantidade) : '—'}</td>
                    <td className="dir num col-opcional valor">{p.quantidade ? `R$ ${(bruto / 100 / p.quantidade).toLocaleString('pt-BR', { minimumFractionDigits: 2, maximumFractionDigits: 4 })}` : '—'}</td>
                    <td className="dir col-opcional"><Valor v={bruto} /></td>
                    <td className="dir"><Valor v={p.valorCentavos} className="forte" /></td>
                    <td className="acoes">
                      <button className="icone" onClick={() => editarProvento(p)} aria-label="Editar provento" title="Editar"><Icone nome="editar" tamanho={16} /></button>
                      <button className="icone perigo" onClick={() => removerProvento(p)} aria-label="Excluir provento" title="Excluir"><Icone nome="lixo" tamanho={16} /></button>
                    </td>
                  </tr>
                );
              })}
              {lista.length === 0 && <tr><td colSpan={11} className="vazio">Nenhum provento neste filtro.</td></tr>}
            </tbody>
          </table>
        </div>
        {lista.length > visiveis.length && (
          <div className="grupo-rodape">
            <button className="fantasma" onClick={() => setPagina(pagina + 1)}>Mostrar mais ({lista.length - visiveis.length} restantes)</button>
          </div>
        )}
      </Painel>
    </>
  );
}

const proximo = (m: string) => {
  const [a, mm] = m.split('-').map(Number);
  return mm === 12 ? `${a + 1}-01` : `${a}-${String(mm + 1).padStart(2, '0')}`;
};
const mesesDesde = (d: string, ref: string) => (Number(ref.slice(0, 4)) - Number(d.slice(0, 4))) * 12 + Number(ref.slice(5, 7)) - Number(d.slice(5, 7)) + 1;
