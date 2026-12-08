import { useState } from 'react';
import { repo } from '../../../data/repository';
import { compararMetas, distribuirAporte } from '../../../domain/investimentos';
import { formatarPct, formatarReais, lerValor } from '../../../domain/money';
import { nomeTipo, tiposInvestimento, type Metas, type TipoInvestimento } from '../../../domain/schema';
import { Kpi, Painel } from '../../../ui/Card';
import { Icone } from '../../../ui/icons';
import { Valor } from '../../../ui/Valor';
import { corTipo, type CtxCarteira } from '../comum';

export function Analise({ carteira, resumo, executar }: CtxCarteira) {
  const linhas = compararMetas(resumo, carteira.metas);
  const [editando, setEditando] = useState(false);
  const [rascunho, setRascunho] = useState<Record<string, string>>({});
  const [aporteTxt, setAporteTxt] = useState('1.000,00');
  const aporte = lerValor(aporteTxt);
  const sugestao = aporte && !Number.isNaN(aporte) ? distribuirAporte(linhas, resumo.atual, aporte) : {};

  const somaMetas = tiposInvestimento.reduce((s, t) => s + (Number((rascunho[t] ?? '').replace(',', '.')) || 0), 0);
  const abrirEdicao = () => {
    setRascunho(Object.fromEntries(tiposInvestimento.map((t) => [t, carteira.metas[t] === undefined ? '' : String(carteira.metas[t]).replace('.', ',')])));
    setEditando(true);
  };
  const salvar = async () => {
    const metas: Metas = {};
    for (const t of tiposInvestimento) {
      const v = Number((rascunho[t] ?? '').replace(',', '.'));
      if (rascunho[t]?.trim() && !Number.isNaN(v)) metas[t] = v;
    }
    if (await executar(() => repo.salvarMetas(metas))) setEditando(false);
  };

  const posicoes = resumo.posicoes.filter((p) => !p.encerrado).sort((a, b) => b.atual - a.atual);
  const top = posicoes.slice(0, 10);
  const maior = posicoes[0];
  const top5 = posicoes.slice(0, 5).reduce((s, p) => s + p.atual, 0);
  const instituicoes = [...posicoes.reduce((m, p) => m.set(p.inv.instituicao ?? 'Sem instituição', (m.get(p.inv.instituicao ?? 'Sem instituição') ?? 0) + p.atual), new Map<string, number>())]
    .sort((a, b) => b[1] - a[1]);
  const foraDaMeta = linhas.filter((l) => l.meta !== null && Math.abs(l.atual - l.meta) > 0.05);

  return (
    <>
      <div className="kpis">
        <Kpi icone="pizza" titulo="Maior posição" rodape={maior ? <span className="mudo">{formatarPct(maior.atual / resumo.atual)} da carteira</span> : undefined}>
          <span className="kpi-texto" title={maior?.inv.nome}>{maior?.inv.nome ?? '—'}</span>
        </Kpi>
        <Kpi icone="grafico" titulo="Concentração (top 5)" ajuda="Peso das 5 maiores posições no patrimônio.">
          <span className="num">{resumo.atual ? formatarPct(top5 / resumo.atual) : '—'}</span>
        </Kpi>
        <Kpi icone="alerta" titulo="Classes fora da meta" ajuda="Classes com diferença maior que 5 pontos percentuais em relação à meta."
          rodape={<span className="mudo">{foraDaMeta.map((l) => nomeTipo[l.tipo]).join(', ') || 'Tudo dentro da meta'}</span>}>
          <span className="num">{foraDaMeta.length}</span>
        </Kpi>
        <Kpi icone="relogio" titulo="Aportes previstos (12M)" ajuda="Lançamentos de investimento previstos no Planejamento para os próximos 12 meses.">
          <Valor v={resumo.aportesPrevistos12m} />
        </Kpi>
      </div>

      <Painel
        id="analise-metas"
        titulo="Alocação × metas"
        acoes={editando ? (
          <>
            <span className={`mudo num ${Math.round(somaMetas) !== 100 ? 'neg' : ''}`}>Soma: {somaMetas.toLocaleString('pt-BR')}%</span>
            <button className="fantasma" onClick={() => setEditando(false)}>Cancelar</button>
            <button className="primario" onClick={salvar}>Salvar metas</button>
          </>
        ) : <button className="fantasma" onClick={abrirEdicao}><Icone nome="editar" tamanho={15} />Editar metas</button>}
      >
        <div className="scroll">
          <table className="tabela">
            <thead><tr><th>Classe</th><th className="dir">Valor</th><th className="dir">Atual</th><th className="dir">Meta</th><th className="col-meta">Atual × meta</th><th className="dir">Diferença</th><th className="dir">Falta aportar</th></tr></thead>
            <tbody>
              {(editando ? tiposInvestimento.map((t) => linhas.find((l) => l.tipo === t) ?? { tipo: t as TipoInvestimento, valor: 0, atual: 0, meta: null, falta: 0, desvio: 0 }) : linhas).map((l) => (
                <tr key={l.tipo}>
                  <td><span className="ponto" style={{ background: corTipo[l.tipo] }} />{nomeTipo[l.tipo]}</td>
                  <td className="dir"><Valor v={l.valor} /></td>
                  <td className="dir num">{formatarPct(l.atual)}</td>
                  <td className="dir num">
                    {editando ? (
                      <input className="input-meta" inputMode="decimal" value={rascunho[l.tipo] ?? ''} onChange={(e) => setRascunho({ ...rascunho, [l.tipo]: e.target.value })} aria-label={`Meta de ${nomeTipo[l.tipo]} (%)`} placeholder="—" />
                    ) : l.meta === null ? '—' : formatarPct(l.meta)}
                  </td>
                  <td className="col-meta">
                    <span className="trilho-meta">
                      <span className="atual" style={{ width: `${Math.min(l.atual * 100, 100)}%`, background: corTipo[l.tipo] }} />
                      {l.meta !== null && <span className="marca" style={{ left: `${Math.min(l.meta * 100, 100)}%` }} title={`Meta ${formatarPct(l.meta)}`} />}
                    </span>
                  </td>
                  <td className="dir">{l.meta === null ? <span className="mudo">—</span> : <span className={`num ${Math.abs(l.atual - l.meta) > 0.05 ? (l.atual > l.meta ? 'neg' : 'pos') : 'mudo'}`}>{formatarPct(l.atual - l.meta, true).replace('%', ' p.p.')}</span>}</td>
                  <td className="dir">{l.falta > 0 ? <Valor v={l.falta} /> : <span className="mudo">—</span>}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <p className="nota">A marca vertical é a meta. "Falta aportar" mantém o total atual; use o simulador para dividir um aporte novo.</p>
      </Painel>

      <div className="grade-2">
        <Painel id="analise-simulador" titulo="Simulador de aporte" className="largo">
          <div className="simulador">
            <label className="campo">Quanto vai aportar (R$)
              <input inputMode="decimal" value={aporteTxt} onChange={(e) => setAporteTxt(e.target.value)} />
            </label>
            {Object.keys(sugestao).length === 0 ? <p className="mudo">Defina metas e um valor para ver a sugestão.</p> : (
              <ul className="ranking">
                {tiposInvestimento.filter((t) => sugestao[t]).map((t) => (
                  <li key={t} className="ranking-item estatico">
                    <span className="ranking-nome"><span className="ponto" style={{ background: corTipo[t] }} />{nomeTipo[t]}</span>
                    <span className="num valor">{formatarReais(sugestao[t]!)}</span>
                    <span className="ranking-pct num">{((sugestao[t]! / (aporte || 1)) * 100).toFixed(0)}%</span>
                  </li>
                ))}
              </ul>
            )}
          </div>
          <p className="nota">Prioriza as classes mais distantes da meta, considerando o patrimônio depois do aporte.</p>
        </Painel>

        <Painel id="analise-instituicoes" titulo="Por instituição">
          <ul className="ranking">
            {instituicoes.map(([nome, v]) => (
              <li key={nome} className="ranking-item estatico">
                <span className="ranking-nome">{nome}</span>
                <span className="num valor">{formatarReais(v)}</span>
                <span className="ranking-pct num">{((v / resumo.atual) * 100).toFixed(0)}%</span>
                <span className="trilho"><span style={{ width: `${(v / instituicoes[0][1]) * 100}%` }} /></span>
              </li>
            ))}
          </ul>
        </Painel>
      </div>

      <Painel id="analise-concentracao" titulo="Maiores posições">
        <ul className="ranking duas-colunas">
          {top.map((p) => (
            <li key={p.inv.id} className="ranking-item estatico">
              <span className="ranking-nome"><span className="ponto" style={{ background: corTipo[p.inv.tipo] }} />{p.inv.nome}</span>
              <span className="num valor">{formatarReais(p.atual)}</span>
              <span className="ranking-pct num">{formatarPct(p.atual / resumo.atual)}</span>
              <span className="trilho"><span style={{ width: `${(p.atual / top[0].atual) * 100}%`, background: corTipo[p.inv.tipo] }} /></span>
            </li>
          ))}
        </ul>
      </Painel>
    </>
  );
}
