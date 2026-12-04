import { useState } from 'react';
import { formatarQuantidade } from '../../../domain/money';
import { nomeTipo } from '../../../domain/schema';
import { Kpi, Painel } from '../../../ui/Card';
import { Icone } from '../../../ui/icons';
import { Valor } from '../../../ui/Valor';
import { corTipo, dataBr, type CtxCarteira } from '../comum';

export function Operacoes({ carteira, novaOperacao, editarOperacao, removerOperacao, importar }: CtxCarteira) {
  const [ativo, setAtivo] = useState('');
  const [tipo, setTipo] = useState<'' | 'compra' | 'venda'>('');
  const [ano, setAno] = useState('');
  const invDe = new Map(carteira.investimentos.map((i) => [i.id, i]));
  const anos = [...new Set(carteira.operacoes.map((o) => o.data.slice(0, 4)))].sort().reverse();
  const lista = carteira.operacoes
    .filter((o) => (!ativo || o.investimentoId === ativo) && (!tipo || o.tipo === tipo) && (!ano || o.data.startsWith(ano)))
    .sort((a, b) => (a.data < b.data ? 1 : a.data > b.data ? -1 : 0));
  const compras = lista.filter((o) => o.tipo === 'compra').reduce((s, o) => s + o.valorCentavos + (o.taxasCentavos ?? 0), 0);
  const vendas = lista.filter((o) => o.tipo === 'venda').reduce((s, o) => s + o.valorCentavos, 0);
  const ativosOrd = [...carteira.investimentos].filter((i) => carteira.operacoes.some((o) => o.investimentoId === i.id)).sort((a, b) => a.nome.localeCompare(b.nome));

  return (
    <>
      <div className="kpis">
        <Kpi icone="sobe" titulo="Compras" rodape={<span className="mudo">{lista.filter((o) => o.tipo === 'compra').length} operação(ões)</span>}><Valor v={compras} /></Kpi>
        <Kpi icone="desce" titulo="Vendas / resgates" rodape={<span className="mudo">{lista.filter((o) => o.tipo === 'venda').length} operação(ões)</span>}><Valor v={vendas} /></Kpi>
        <Kpi icone="moedas" titulo="Saldo líquido" ajuda="Compras − vendas no filtro atual."><Valor v={compras - vendas} /></Kpi>
      </div>
      <Painel
        id="operacoes-lista"
        titulo={<>Operações <span className="contagem">{lista.length}</span></>}
        acoes={
          <div className="filtros">
            <select value={ativo} onChange={(e) => setAtivo(e.target.value)} aria-label="Ativo">
              <option value="">Todos os ativos</option>
              {ativosOrd.map((i) => <option key={i.id} value={i.id}>{i.nome}</option>)}
            </select>
            <select value={ano} onChange={(e) => setAno(e.target.value)} aria-label="Ano">
              <option value="">Todos os anos</option>
              {anos.map((a) => <option key={a}>{a}</option>)}
            </select>
            <div className="segmentado pequeno" role="group" aria-label="Tipo">
              {([['', 'Todas'], ['compra', 'Compras'], ['venda', 'Vendas']] as const).map(([v, n]) => (
                <button key={v} className={tipo === v ? 'ativo' : ''} aria-pressed={tipo === v} onClick={() => setTipo(v)}>{n}</button>
              ))}
            </div>
            <button className="fantasma" onClick={importar}><Icone nome="tabela" />Importar</button>
            <button className="primario" onClick={() => novaOperacao(ativo || undefined)}><Icone nome="mais" />Nova operação</button>
          </div>
        }
      >
        <div className="scroll">
          <table className="tabela">
            <thead><tr><th>Data</th><th>Ativo</th><th>Classe</th><th>Operação</th><th className="dir">Quantidade</th><th className="dir">Preço unitário</th><th className="dir">Taxas</th><th className="dir">Total</th><th className="acoes"><span className="sr">Ações</span></th></tr></thead>
            <tbody>
              {lista.map((o) => {
                const inv = invDe.get(o.investimentoId);
                return (
                  <tr key={o.id}>
                    <td className="data">{dataBr(o.data)}</td>
                    <td className="fonte">{inv?.nome ?? '?'}</td>
                    <td>{inv && <><span className="ponto" style={{ background: corTipo[inv.tipo] }} />{nomeTipo[inv.tipo]}</>}</td>
                    <td><span className={`chip ${o.tipo}`}>{o.tipo === 'compra' ? 'Compra' : 'Venda'}</span></td>
                    <td className="dir num">{o.quantidade ? formatarQuantidade(o.quantidade) : '—'}</td>
                    <td className="dir">{o.quantidade ? <Valor v={Math.round(o.valorCentavos / o.quantidade)} /> : <span className="mudo">—</span>}</td>
                    <td className="dir">{o.taxasCentavos ? <Valor v={o.taxasCentavos} /> : <span className="mudo">—</span>}</td>
                    <td className="dir"><Valor v={o.tipo === 'compra' ? o.valorCentavos : -o.valorCentavos} cor sinal /></td>
                    <td className="acoes">
                      <button className="icone" onClick={() => editarOperacao(o)} aria-label="Editar operação" title="Editar"><Icone nome="editar" tamanho={16} /></button>
                      <button className="icone perigo" onClick={() => removerOperacao(o)} aria-label="Excluir operação" title="Excluir"><Icone nome="lixo" tamanho={16} /></button>
                    </td>
                  </tr>
                );
              })}
              {lista.length === 0 && <tr><td colSpan={9} className="vazio">Nenhuma operação no filtro.</td></tr>}
            </tbody>
          </table>
        </div>
      </Painel>
    </>
  );
}
