import { useState } from 'react';
import { formatarPct } from '../../../domain/money';
import { mesesAntes, retornoEntre, tabelaMensal, type Desempenho, type Retornos } from '../../../domain/rentabilidade';
import { nomeTipo, type TipoInvestimento } from '../../../domain/schema';
import { Painel } from '../../../ui/Card';
import { Icone } from '../../../ui/icons';
import { Valor } from '../../../ui/Valor';
import { corIndice, corTipo, versus, type CtxCarteira } from '../comum';
import { GraficoRentabilidade, SeletorPeriodo, SeletorTipo, tiposPresentes, type Periodo } from '../graficos';
import { Carregando } from './Resumo';

const MESES = ['Jan', 'Fev', 'Mar', 'Abr', 'Mai', 'Jun', 'Jul', 'Ago', 'Set', 'Out', 'Nov', 'Dez'];

/** Barra divergente: positivo à direita (verde), negativo à esquerda (vermelho), escala comum. */
function BarraDiv({ x, max }: { x: number; max: number }) {
  const w = max ? Math.min(Math.abs(x) / max, 1) * 50 : 0;
  return (
    <span className="barra-div" aria-hidden="true">
      <span className={x >= 0 ? 'pos' : 'neg'} style={x >= 0 ? { left: '50%', width: `${w}%` } : { right: '50%', width: `${w}%` }} />
    </span>
  );
}

const Pct = ({ x, forte }: { x: number | null | undefined; forte?: boolean }) =>
  x === null || x === undefined ? <span className="mudo">—</span> : <span className={`num ${x >= 0 ? 'pos' : 'neg'} ${forte ? 'forte' : ''}`}>{formatarPct(x, true)}</span>;

/** Cartão de um período com comparação aos índices (expansível). */
function CartaoPeriodo({ titulo, ajuda, r, d, desde, ref }: { titulo: string; ajuda?: string; r: number; d: Desempenho; desde: string | null; ref: string }) {
  const [aberto, setAberto] = useState(false);
  const refs = Object.entries(d.referencias).map(([k, vs]) => [k, retornoEntre(d.rastro, vs, desde, ref)] as const);
  const cdi = refs.find(([k]) => k === 'CDI')?.[1];
  return (
    <section className="card cartao-periodo">
      <h3>{titulo}{ajuda && <span className="ajuda" title={ajuda}><Icone nome="info" tamanho={14} /></span>}</h3>
      <span className="mudo pequeno">Rentabilidade</span>
      <strong className={`cp-valor ${r >= 0 ? 'pos' : 'neg'}`}>{formatarPct(r, true)}<Icone nome={r >= 0 ? 'sobe' : 'desce'} tamanho={18} /></strong>
      <button className="cp-toggle" onClick={() => setAberto(!aberto)} aria-expanded={aberto}>
        <span>{cdi !== undefined ? `${versus(r, cdi)} (CDI ${formatarPct(cdi, true)})` : 'Comparar com índices'}</span>
        <Icone nome="baixo" tamanho={16} className={`seta ${aberto ? 'aberta' : ''}`} />
      </button>
      {aberto && (
        <ul className="cp-indices">
          {refs.map(([k, v]) => (
            <li key={k}><i style={{ background: corIndice[k] }} />{k}<Pct x={v} /><span className="mudo">{r - v >= 0 ? '+' : ''}{((r - v) * 100).toLocaleString('pt-BR', { maximumFractionDigits: 2 })} p.p.</span></li>
          ))}
        </ul>
      )}
    </section>
  );
}

export function Rentabilidade({ resumo, desempenho: d, ref }: CtxCarteira) {
  const [periodo, setPeriodo] = useState<Periodo>('inicio');
  const [tipo, setTipo] = useState<TipoInvestimento | ''>('');
  const [comCdi, setComCdi] = useState(true);
  if (!d) return <section className="card"><Carregando /></section>;

  const tipos = tiposPresentes(resumo.alocacao.map((a) => a.tipo));
  const tabela = d.tabela;
  // Linha do CDI por ano, para comparar mês a mês.
  const tabelaCdi = d.referencias.CDI ? new Map(tabelaMensal(d.rastro, d.referencias.CDI).map((l) => [l.ano, l])) : null;

  const classes = resumo.alocacao.map((a) => {
    const ps = resumo.posicoes.filter((p) => p.inv.tipo === a.tipo);
    return {
      tipo: a.tipo, valor: a.valor,
      aplicado: ps.filter((p) => !p.encerrado).reduce((s, p) => s + p.aplicado, 0),
      ganho: ps.filter((p) => !p.encerrado).reduce((s, p) => s + p.lucro, 0),
      prov: ps.reduce((s, p) => s + p.proventos, 0),
      r: d.porTipo[a.tipo] ?? ({ total: 0, m12: 0, m1: 0 } as Retornos),
    };
  });
  const maxClasse = Math.max(...classes.map((c) => Math.abs(c.r.total)), 0.01);
  const ps = resumo.posicoes
    .filter((p) => !p.encerrado)
    .map((p) => ({ p, r: d.porAtivo.get(p.inv.id) ?? { total: 0, m12: 0, m1: 0 } }))
    .sort((a, b) => b.r.total - a.r.total);
  const max = Math.max(...ps.map((x) => Math.abs(x.r.total)), 0.01);

  return (
    <>
      <div className="grade-lateral">
        <div className="pilha">
          <CartaoPeriodo titulo="Rentabilidade total" r={d.carteira.total} d={d} desde={null} ref={ref}
            ajuda="Rentabilidade no tempo (TWR) desde a primeira movimentação, com proventos." />
          <CartaoPeriodo titulo="Últimos 12 meses" r={d.carteira.m12} d={d} desde={mesesAntes(ref, 12)} ref={ref} />
          <CartaoPeriodo titulo="Último mês" r={d.carteira.m1} d={d} desde={mesesAntes(ref, 1)} ref={ref} ajuda="Desde o mesmo dia do mês passado." />
        </div>
        <Painel id="rent-grafico" titulo="Rentabilidade comparada com índices"
          acoes={<><SeletorPeriodo valor={periodo} onMudar={setPeriodo} /><SeletorTipo valor={tipo} tipos={tipos} onMudar={setTipo} /></>}>
          <div className="painel-corpo">
            <GraficoRentabilidade d={d} periodo={periodo} tipo={tipo} altura={360} />
            <p className="nota sem-recuo">Clique nos índices da legenda para mostrar ou esconder. Rentabilidade acumulada no período, rebaseada no início.</p>
          </div>
        </Painel>
      </div>

      <Painel id="rent-mensal" titulo="Rentabilidade mês a mês"
        acoes={<label className="check"><input type="checkbox" checked={comCdi} onChange={(e) => setComCdi(e.target.checked)} />Comparar com CDI</label>}>
        <div className="scroll">
          <table className="tabela tabela-mensal">
            <thead><tr><th>Ano</th>{MESES.map((m) => <th key={m} className="dir">{m}</th>)}<th className="dir destaque-col">No ano</th><th className="dir destaque-col">Acumulado</th></tr></thead>
            <tbody>
              {tabela.flatMap((l) => {
                const c = tabelaCdi?.get(l.ano);
                return [
                  <tr key={l.ano}>
                    <td className="fonte">{l.ano}</td>
                    {l.meses.map((x, i) => <td key={i} className="dir"><Pct x={x} /></td>)}
                    <td className="dir destaque-col"><Pct x={l.ano_total} forte /></td>
                    <td className="dir destaque-col"><Pct x={l.acumulado} forte /></td>
                  </tr>,
                  comCdi && c ? (
                    <tr key={`${l.ano}-cdi`} className="linha-ref">
                      <td><span className="ponto" style={{ background: corIndice.CDI }} />CDI</td>
                      {c.meses.map((x, i) => <td key={i} className="dir num mudo">{x === null || l.meses[i] === null ? '—' : formatarPct(x)}</td>)}
                      <td className="dir num mudo destaque-col">{formatarPct(c.ano_total)}</td>
                      <td className="dir num mudo destaque-col">{formatarPct(c.acumulado)}</td>
                    </tr>
                  ) : null,
                ];
              })}
            </tbody>
          </table>
        </div>
      </Painel>

      <Painel id="rent-classes" titulo="Por classe">
        <div className="scroll">
          <table className="tabela">
            <thead><tr><th>Classe</th><th className="dir">Saldo</th><th className="dir col-opcional">Ganho de capital</th><th className="dir col-opcional">Proventos</th><th className="dir">Último mês</th><th className="dir">12 meses</th><th className="dir">Total</th><th className="col-barra" /></tr></thead>
            <tbody>
              {classes.map((c) => (
                <tr key={c.tipo}>
                  <td><span className="ponto" style={{ background: corTipo[c.tipo] }} />{nomeTipo[c.tipo]}</td>
                  <td className="dir"><Valor v={c.valor} /></td>
                  <td className="dir col-opcional"><Valor v={c.ganho} cor sinal /></td>
                  <td className="dir col-opcional"><Valor v={c.prov} /></td>
                  <td className="dir"><Pct x={c.r.m1} /></td>
                  <td className="dir"><Pct x={c.r.m12} /></td>
                  <td className="dir"><Pct x={c.r.total} forte /></td>
                  <td className="col-barra"><BarraDiv x={c.r.total} max={maxClasse} /></td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </Painel>

      <Painel id="rent-ativos" titulo={<>Por ativo <span className="contagem">{ps.length}</span></>}>
        <div className="scroll">
          <table className="tabela">
            <thead><tr><th>Ativo</th><th className="dir">Saldo</th><th className="dir col-opcional">Ganho de capital</th><th className="dir col-opcional">Proventos</th><th className="dir">Último mês</th><th className="dir">12 meses</th><th className="dir">Total</th><th className="col-barra" /></tr></thead>
            <tbody>
              {ps.map(({ p, r }) => (
                <tr key={p.inv.id}>
                  <td><span className="ponto" style={{ background: corTipo[p.inv.tipo] }} /><span className="fonte">{p.inv.nome}</span></td>
                  <td className="dir"><Valor v={p.atual} /></td>
                  <td className="dir col-opcional"><Valor v={p.lucro} cor sinal /></td>
                  <td className="dir col-opcional">{p.proventos ? <Valor v={p.proventos} /> : <span className="mudo">—</span>}</td>
                  <td className="dir"><Pct x={r.m1} /></td>
                  <td className="dir"><Pct x={r.m12} /></td>
                  <td className="dir"><Pct x={r.total} forte /></td>
                  <td className="col-barra"><BarraDiv x={r.total} max={max} /></td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <p className="nota">Rentabilidade no tempo (TWR) com proventos: cada dia rende sobre o valor do dia anterior, então aportes e resgates não distorcem o resultado. Preços diários do Yahoo Finance; pós-fixados corrigidos pelo CDI.</p>
      </Painel>
    </>
  );
}
