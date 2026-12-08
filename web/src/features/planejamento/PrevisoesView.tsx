import { useMemo } from 'react';
import { resumirCarteira } from '../../domain/investimentos';
import { formatarCompacto, formatarReais, hoje, nomeMes, nomeMesLongo } from '../../domain/money';
import { mesesComProjecao, porAno, prever } from '../../domain/projecao';
import { somarMeses } from '../../domain/recorrencias';
import { saldoEmConta } from '../../domain/saldo';
import type { Carteira } from '../../domain/schema';
import { BarChart } from '../../ui/BarChart';
import { Kpi, Painel } from '../../ui/Card';
import { Icone } from '../../ui/icons';
import { usePreferencia } from '../../ui/preferencias';
import { Valor } from '../../ui/Valor';
import { useMercado } from '../carteira/useMercado';
import { AbasPlanejamento, linkMes } from './AbasPlanejamento';
import { BotaoCarteira, LegendaCaixa, seriesDoGrafico, useComCarteira } from './graficoCaixa';

const HORIZONTES = [[12, '12 meses'], [24, '2 anos'], [36, '3 anos'], [60, '5 anos']] as const;

/**
 * Previsão dos próximos meses e anos. Usa a mesma base do Mês a mês (lançamentos + contas fixas
 * projetadas), então o caixa de cada mês é idêntico nas duas telas. Soma a carteira de investimentos:
 * valor de hoje + aportes previstos (lançamentos de Investimento), sem projetar rendimento.
 */
export function PrevisoesView({ carteira }: { carteira: Carteira }) {
  const [horizonteTxt, setHorizonte] = usePreferencia<string>('previsoes.horizonte', '24');
  const horizonte = HORIZONTES.some(([n]) => String(n) === horizonteTxt) ? Number(horizonteTxt) : 24;
  const dataHoje = hoje();
  const mesAtual = dataHoje.slice(0, 7);
  const ate = somarMeses(mesAtual, horizonte - 1);

  const mercado = useMercado(carteira);
  const [comCarteira, setComCarteira] = useComCarteira();
  const carteiraHoje = useMemo(() => resumirCarteira(carteira, dataHoje, mercado.mercado).atual, [carteira, dataHoje, mercado.mercado]);
  const base = useMemo(() => mesesComProjecao(carteira, mesAtual), [carteira, mesAtual]);
  const meses = useMemo(() => prever(carteira, base, mesAtual, ate, dataHoje, carteiraHoje), [carteira, base, mesAtual, ate, dataHoje, carteiraHoje]);
  const anos = porAno(meses);

  const ultimo = meses.at(-1);
  const menor = meses.reduce((a, m) => (m.fechamento < a.fechamento ? m : a), meses[0]);
  const inicioSoFixas = meses.find((m) => m.soContasFixas);
  const aDefinir = meses.reduce((s, m) => s + m.aDefinir, 0);
  const irPara = (mes: string) => (location.hash = linkMes(mes));

  return (
    <div className="pagina">
      <header className="pagina-topo">
        <div>
          <h1>Previsões</h1>
          <p className="mudo">Caixa, carteira e patrimônio previstos mês a mês. O caixa é o mesmo do Mês a mês.</p>
        </div>
        <div className="segmentado" role="group" aria-label="Horizonte">
          {HORIZONTES.map(([n, nome]) => (
            <button key={n} className={horizonte === n ? 'ativo' : ''} aria-pressed={horizonte === n} onClick={() => setHorizonte(String(n))}>{nome}</button>
          ))}
        </div>
      </header>
      <AbasPlanejamento atual="previsoes" />

      <div className="kpis">
        <Kpi icone="cofre" titulo="Caixa hoje" ajuda="Saldo em conta: saldo inicial + tudo o que já foi realizado.">
          <Valor v={saldoEmConta(carteira)} />
        </Kpi>
        <Kpi icone="carteira" titulo="Carteira hoje" ajuda="Valor atual dos investimentos (cotações do dia quando disponíveis), o mesmo da aba Carteira."
          rodape={mercado.carregando ? <span className="mudo">atualizando cotações…</span> : undefined}>
          <Valor v={carteiraHoje} />
        </Kpi>
        <Kpi icone="moedas" titulo={`Patrimônio em ${ultimo ? nomeMes(ultimo.mes) : '—'}`} ajuda="Caixa + carteira no fim do último mês do período."
          rodape={ultimo && (
            <div className="kpi-colunas">
              <div className="kpi-par"><span>Caixa</span><Valor v={ultimo.fechamento} /></div>
              <div className="kpi-par"><span>Carteira</span><Valor v={ultimo.carteira} /></div>
            </div>
          )}>
          {ultimo ? <Valor v={ultimo.patrimonio} /> : <span className="mudo">—</span>}
        </Kpi>
        <Kpi icone="desce" titulo="Menor caixa previsto" ajuda="O mês mais apertado do período: bom para antecipar falta de caixa."
          rodape={menor && <span className="mudo">no fim de {nomeMesLongo(menor.mes)}</span>}>
          {menor ? <Valor v={menor.fechamento} cor /> : <span className="mudo">—</span>}
        </Kpi>
      </div>

      {inicioSoFixas && (
        <div className="alerta" role="status">
          <Icone nome="alerta" />
          <span>
            A partir de <strong>{nomeMesLongo(inicioSoFixas.mes)}</strong> não há lançamentos cadastrados: entram só as contas fixas.
            Para prever esses meses, cadastre as receitas (ex.: salário) em <a href="#/planejamento/contas-fixas">Contas fixas</a> ou lance-as no Mês a mês.
          </span>
        </div>
      )}

      <Painel id="prev-grafico" titulo={comCarteira ? 'Patrimônio previsto' : 'Saldo em conta previsto'} resumo={<span className="mudo">{comCarteira ? 'saldo em conta + carteira' : 'saldo em conta'}</span>}
        acoes={<><LegendaCaixa comCarteira={comCarteira} /><BotaoCarteira ativo={comCarteira} onAlternar={() => setComCarteira(!comCarteira)} /></>}>
        <BarChart
          series={seriesDoGrafico(comCarteira)}
          rotuloTotal="Patrimônio"
          barras={meses.map((m) => ({
            rotulo: nomeMes(m.mes), titulo: nomeMesLongo(m.mes), valores: (comCarteira ? { caixa: m.fechamento, carteira: m.carteira } : { caixa: m.fechamento }) as Record<string, number>,
            projetado: m.mes > mesAtual, ativo: m.mes === mesAtual,
          }))}
          eixo={formatarCompacto}
          valor={formatarReais}
          onSelecionar={(k) => irPara(meses[k].mes)}
        />
        <p className="nota">
          Fim de cada mês. Carteira = valor de hoje + aportes previstos nos lançamentos de Investimento − resgates; não inclui rendimento futuro.
          {aDefinir > 0 && ` ${aDefinir} lançamento(s) "a definir" no período não entram no saldo.`} Clique em um mês para abrir os lançamentos.
        </p>
      </Painel>

      <Painel id="prev-tabela" titulo={<>Mês a mês <span className="contagem">{meses.length}</span></>}>
        <div className="scroll cabecalho-fixo">
          <table className="tabela">
            <thead>
              <tr>
                <th>Mês</th><th className="dir">Entradas</th><th className="dir">Saídas</th><th className="dir">Resultado</th>
                <th className="dir" title="Aportes (−) e resgates (+) de investimento: o dinheiro sai da conta e vai para a carteira, não é despesa">Aportes</th>
                <th className="dir">Caixa no fim</th><th className="dir">Carteira</th><th className="dir">Patrimônio</th><th>Observações</th>
              </tr>
            </thead>
            <tbody>
              {anos.map((a) => [
                <tr key={a.ano} className="cabeca-dia linha-ano">
                  <td><strong>{a.ano}</strong> <span className="mudo">· {a.meses.length} {a.meses.length === 1 ? 'mês' : 'meses'}</span></td>
                  <td className="dir"><Valor v={a.entradas} cor sinal /></td>
                  <td className="dir"><Valor v={a.saidas} cor /></td>
                  <td className="dir"><Valor v={a.entradas + a.saidas} cor sinal /></td>
                  <td className="dir">{a.aportes ? <Valor v={a.aportes} sinal /> : <span className="mudo">—</span>}</td>
                  <td className="dir"><Valor v={a.fechamento} className="forte" /></td>
                  <td className="dir"><Valor v={a.carteira} /></td>
                  <td className="dir"><Valor v={a.patrimonio} className="forte" /></td>
                  <td className="mudo">fim de {nomeMes(a.meses.at(-1)!.mes)}</td>
                </tr>,
                ...a.meses.map((m) => (
                  <tr key={m.mes} className={`linha-clicavel ${m.mes === mesAtual ? 'hoje' : ''}`} onClick={() => irPara(m.mes)}>
                    <td className="data"><a href={linkMes(m.mes)} onClick={(e) => e.stopPropagation()}>{nomeMesLongo(m.mes)}</a></td>
                    <td className="dir">{m.entradas ? <Valor v={m.entradas} cor sinal /> : <span className="mudo">—</span>}</td>
                    <td className="dir">{m.saidas ? <Valor v={m.saidas} cor /> : <span className="mudo">—</span>}</td>
                    <td className="dir"><Valor v={m.entradas + m.saidas} cor sinal /></td>
                    <td className="dir">{m.aportes ? <Valor v={m.aportes} sinal /> : <span className="mudo">—</span>}</td>
                    <td className="dir"><Valor v={m.fechamento} className="forte" /></td>
                    <td className="dir"><Valor v={m.carteira} /></td>
                    <td className="dir"><Valor v={m.patrimonio} /></td>
                    <td>
                      <span className="resumo-dia">
                        {m.mes === mesAtual && <span className="chip hoje-chip">Atual</span>}
                        {m.aDefinir > 0 && <span className="chip">{m.aDefinir} a definir</span>}
                        {m.projetados > 0 && <span className="chip projecao">{m.projetados} projeção(ões)</span>}
                        {m.soContasFixas && <span className="chip">só contas fixas</span>}
                      </span>
                    </td>
                  </tr>
                )),
              ])}
            </tbody>
          </table>
        </div>
      </Painel>
    </div>
  );
}
