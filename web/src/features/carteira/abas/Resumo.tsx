import { useState } from 'react';
import { formatarCompacto, formatarPct, formatarReais, nomeMes } from '../../../domain/money';
import { mesesAntes } from '../../../domain/rentabilidade';
import { nomeProvento, nomeTipo, type TipoInvestimento } from '../../../domain/schema';
import { Kpi, Painel, Variacao } from '../../../ui/Card';
import { Donut } from '../../../ui/Donut';
import { Icone } from '../../../ui/icons';
import { Sparkline } from '../../../ui/LineChart';
import { Valor } from '../../../ui/Valor';
import { corTipo, dataBr, versus, type CtxCarteira } from '../comum';
import { EvolucaoPatrimonio, GraficoRentabilidade, SeletorPeriodo, SeletorTipo, tiposPresentes, type Periodo } from '../graficos';
import { GruposAtivos } from './Posicoes';

/** Amostra mensal do índice desde `desde` (para sparklines). */
function amostra(dias: string[], idx: number[], desde: string | null): number[] {
  const out: number[] = [];
  let base: number | null = null;
  dias.forEach((d, i) => {
    if (desde && d <= desde) return;
    if (base === null) base = i > 0 ? idx[i - 1] : 1;
    if (i === dias.length - 1 || d.slice(0, 7) !== dias[i + 1].slice(0, 7) || d.endsWith('15')) out.push(idx[i] / base - 1);
  });
  return out;
}

export function Resumo(ctx: CtxCarteira) {
  const { carteira, resumo, desempenho: d, ref } = ctx;
  const [periodo, setPeriodo] = useState<Periodo>('12m');
  const [tipo, setTipo] = useState<TipoInvestimento | ''>('');
  const tipos = tiposPresentes(resumo.alocacao.map((a) => a.tipo));
  const nomeAtivo = new Map(carteira.investimentos.map((i) => [i.id, i.nome]));
  const aReceber = carteira.proventos.filter((p) => p.data > ref).sort((a, b) => a.data.localeCompare(b.data));
  const recentes = carteira.proventos.filter((p) => p.data <= ref).sort((a, b) => b.data.localeCompare(a.data));
  const listaPv = aReceber.length ? aReceber.slice(0, 6) : recentes.slice(0, 6);
  const cdiTotal = d?.referencias.CDI ? d.referencias.CDI.at(-1)! - 1 : undefined;

  return (
    <>
      <div className="kpis">
        <Kpi icone="carteira" titulo="Patrimônio total" ajuda="Ações, FIIs, ETFs e cripto pela cotação atual; pós-fixados corrigidos pelo CDI; demais pelo valor informado ou aplicado."
          rodape={<div className="kpi-par"><span>Valor investido</span><Valor v={resumo.aplicado} /></div>}>
          <Valor v={resumo.atual} />
          {resumo.rentabilidade !== null && <Variacao x={resumo.rentabilidade} />}
        </Kpi>
        <Kpi icone="moedas" titulo="Lucro total" ajuda="Ganho de capital (valor atual − aplicado) + proventos recebidos."
          rodape={
            <div className="kpi-colunas">
              <div className="kpi-par"><span>Ganho de capital</span><Valor v={resumo.lucro} cor /></div>
              <div className="kpi-par"><span>Proventos recebidos</span><Valor v={resumo.proventos} /></div>
            </div>
          }>
          <Valor v={resumo.lucroTotal} cor />
        </Kpi>
        <Kpi icone="cofre" titulo="Proventos recebidos (12M)" ajuda="Dividendos, JCP e rendimentos pagos nos últimos 12 meses (valor líquido)."
          rodape={<div className="kpi-colunas">
            <div className="kpi-par"><span>Total</span><Valor v={resumo.proventos} /></div>
            <div className="kpi-par"><span>Média mensal</span><Valor v={Math.round(resumo.proventos12m / 12)} /></div>
          </div>}>
          <Valor v={resumo.proventos12m} />
        </Kpi>
        <Kpi icone="grafico" titulo="Rentabilidade" ajuda="Rentabilidade no tempo (TWR) com proventos, como no Investidor10. Aportes e resgates não distorcem o retorno.">
          {d ? (
            <div className="kpi-sparks">
              {([['Últimos 12 meses', d.carteira.m12, mesesAntes(ref, 12)], ['Total', d.carteira.total, null]] as const).map(([rotulo, r, desde]) => (
                <div key={rotulo}>
                  <span className="kpi-mini-rotulo">{rotulo}</span>
                  <Sparkline valores={amostra(d.rastro.dias, d.indice, desde)} cor={r >= 0 ? 'var(--pos)' : 'var(--neg)'} largura={110} altura={30} />
                  <Variacao x={r} />
                </div>
              ))}
            </div>
          ) : <span className="mudo carregando-inline"><span className="spinner pequeno" />Calculando…</span>}
        </Kpi>
      </div>

      <div className="grade-2">
        <Painel id="resumo-evolucao" titulo="Evolução do patrimônio" className="largo"
          acoes={<><SeletorPeriodo valor={periodo} onMudar={setPeriodo} /><SeletorTipo valor={tipo} tipos={tipos} onMudar={setTipo} /></>}>
          <div className="painel-corpo">
            {d ? <EvolucaoPatrimonio d={d} periodo={periodo} tipo={tipo} altura={300} preencher /> : <Carregando />}
          </div>
        </Painel>
        <Painel id="resumo-alocacao" titulo="Ativos na carteira">
          <div className="painel-corpo">
            {resumo.alocacao.length === 0 ? <p className="vazio">Nenhum investimento cadastrado.</p> : (
              <Donut
                fatias={resumo.alocacao.map((a) => ({ chave: a.tipo, nome: nomeTipo[a.tipo], valor: a.valor, cor: corTipo[a.tipo] }))}
                rotuloCentro="Total" centro={formatarCompacto(resumo.atual)} valor={formatarReais}
              />
            )}
          </div>
        </Painel>
      </div>

      <div className="grade-2">
        <Painel id="resumo-rentabilidade" titulo="Rentabilidade × índices" className="largo"
          resumo={d && <span className="mudo">Total <strong className={d.carteira.total >= 0 ? 'pos' : 'neg'}>{formatarPct(d.carteira.total, true)}</strong></span>}
          acoes={<a className="botao-link" href="#/carteira/rentabilidade">Ver detalhes<Icone nome="dir" tamanho={15} /></a>}>
          <div className="painel-corpo">
            {d ? (
              <>
                <GraficoRentabilidade d={d} periodo="inicio" altura={260} compacto preencher />
                {cdiTotal !== undefined && <p className="nota sem-recuo">Desde o início: carteira {formatarPct(d.carteira.total, true)} · CDI {formatarPct(cdiTotal, true)} · {versus(d.carteira.total, cdiTotal)}</p>}
              </>
            ) : <Carregando />}
          </div>
        </Painel>
        <Painel id="resumo-proventos" titulo={aReceber.length ? 'Próximos proventos' : 'Últimos proventos'}
          acoes={<a className="botao-link" href="#/carteira/proventos">Todos<Icone nome="dir" tamanho={15} /></a>}>
          {listaPv.length === 0 ? (
            <div className="painel-corpo"><p className="vazio">Nenhum provento registrado.<br /><button className="link" onClick={ctx.importar}>Sincronizar com o Investidor10</button></p></div>
          ) : (
            <ul className="lista-proventos">
              {listaPv.map((p) => (
                <li key={p.id}>
                  <span className="lp-data"><strong>{p.data.slice(8)}</strong>{nomeMes(p.data.slice(0, 7))}</span>
                  <span className="lp-ativo"><strong>{nomeAtivo.get(p.investimentoId) ?? '—'}</strong><span className="mudo">{nomeProvento[p.tipo]}{p.dataCom && ` · data com ${dataBr(p.dataCom)}`}</span></span>
                  <Valor v={p.valorCentavos} className="forte" />
                </li>
              ))}
              {aReceber.length > 0 && (
                <li className="lp-total"><span>A receber ({aReceber.length})</span><Valor v={aReceber.reduce((s, p) => s + p.valorCentavos, 0)} className="forte" /></li>
              )}
            </ul>
          )}
        </Painel>
      </div>

      <h2 className="secao">Ativos <span className="contagem">{resumo.posicoes.filter((p) => !p.encerrado).length}</span></h2>
      <GruposAtivos {...ctx} />
    </>
  );
}

export const Carregando = () => <div className="carregando-bloco"><span className="spinner" />Calculando com o histórico de preços…</div>;
