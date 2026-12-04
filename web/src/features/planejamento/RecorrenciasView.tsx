import { useState } from 'react';
import { repo } from '../../data/repository';
import { diaMes, hoje, nomeMes, nomeMesLongo } from '../../domain/money';
import { fimDoHorizonte, parcelasRestantes } from '../../domain/recorrencias';
import { nomeCategoria, type Carteira, type NovaRecorrencia, type Recorrencia } from '../../domain/schema';
import { Kpi, Painel } from '../../ui/Card';
import { Icone } from '../../ui/icons';
import { Modal } from '../../ui/Modal';
import { Valor } from '../../ui/Valor';
import { AbasPlanejamento } from './AbasPlanejamento';
import { RecorrenciaForm, type RascunhoRecorrencia } from './RecorrenciaForm';

type Props = { carteira: Carteira; executar(acao: () => Promise<unknown>): Promise<boolean> };

const semId = ({ id: _, ...r }: Recorrencia): NovaRecorrencia => r;

/** Contas fixas: vencimento e valor padrão de cada mês, que viram lançamentos previstos no Planejamento. */
export function RecorrenciasView({ carteira, executar }: Props) {
  const [editando, setEditando] = useState<Recorrencia | 'nova' | null>(null);
  const dataHoje = hoje();
  const mesAtual = dataHoje.slice(0, 7);
  const lista = [...carteira.recorrencias].sort((a, b) => a.dia - b.dia || a.fonte.localeCompare(b.fonte));
  const ativas = lista.filter((r) => !r.fim || r.fim >= mesAtual);

  const fixasSaida = ativas.filter((r) => r.valorCentavos < 0 && r.inicio <= mesAtual);
  const fixasEntrada = ativas.filter((r) => r.valorCentavos > 0 && r.inicio <= mesAtual);
  const soma = (rs: Recorrencia[]) => rs.reduce((s, r) => s + r.valorCentavos, 0);

  /** Próximo lançamento da conta a partir de hoje (o que o Planejamento vai mostrar). */
  const proximo = (r: Recorrencia) =>
    carteira.lancamentos
      .filter((l) => l.recorrenciaId === r.id && l.data >= dataHoje)
      .sort((a, b) => a.data.localeCompare(b.data))[0];

  const salvar = async (dados: NovaRecorrencia) => {
    const ok = await executar(() => (editando && editando !== 'nova' ? repo.atualizarRecorrencia(editando.id, dados) : repo.criarRecorrencia(dados)));
    if (ok) setEditando(null);
  };
  const remover = (r: Recorrencia) => {
    if (!confirm(`Excluir a conta fixa "${r.fonte}"?`)) return;
    const apagar = confirm(
      `Apagar também os lançamentos previstos de "${r.fonte}" de ${nomeMesLongo(mesAtual)} em diante?\n\n` +
      'OK = apagar os previstos.\nCancelar = manter os lançamentos como avulsos (só deixam de seguir a conta fixa).\n\nOs realizados sempre ficam.',
    );
    void executar(() => repo.removerRecorrencia(r.id, !apagar));
  };

  const nova: RascunhoRecorrencia = { fonte: '', descricao: '', categoria: 'moradia', valorCentavos: null, dia: 10, inicio: mesAtual };

  return (
    <div className="pagina">
      <header className="pagina-topo">
        <div>
          <h1>Contas fixas</h1>
          <p className="mudo">Vencimento e valor padrão de cada mês. Viram lançamentos previstos até {nomeMesLongo(fimDoHorizonte(mesAtual))}.</p>
        </div>
        <button onClick={() => executar(() => repo.gerarRecorrencias())} title="Cria os meses que ainda faltam até o horizonte de 12 meses, sem alterar os existentes">
          <Icone nome="repetir" />Gerar próximos meses
        </button>
        <button className="primario" onClick={() => setEditando('nova')}><Icone nome="mais" />Nova conta fixa</button>
      </header>
      <AbasPlanejamento atual="contas-fixas" />

      <div className="kpis">
        <Kpi icone="desce" titulo="Saídas fixas por mês" rodape={<span className="mudo">{fixasSaida.length} conta(s) com valor fixo</span>}>
          <Valor v={soma(fixasSaida)} cor />
        </Kpi>
        <Kpi icone="sobe" titulo="Entradas fixas por mês" rodape={<span className="mudo">{fixasEntrada.length} conta(s)</span>}>
          <Valor v={soma(fixasEntrada)} cor sinal />
        </Kpi>
        <Kpi icone="moedas" titulo="Resultado fixo por mês" ajuda="Entradas fixas + saídas fixas. Contas de valor variável (faturas, energia, água) ficam como lançamentos comuns."
          rodape={<span className="mudo">{ativas.length} conta(s) ativa(s)</span>}>
          <Valor v={soma(fixasEntrada) + soma(fixasSaida)} cor sinal />
        </Kpi>
      </div>

      <Painel id="contas-fixas" titulo={<>Contas <span className="contagem">{lista.length}</span></>}>
        <div className="scroll">
          <table className="tabela">
            <thead>
              <tr>
                <th>Conta</th><th className="col-cat">Categoria</th><th className="dir">Vencimento</th><th className="dir">Valor</th>
                <th>Período</th><th>Próximo lançamento</th><th className="acoes"><span className="sr">Ações</span></th>
              </tr>
            </thead>
            <tbody>
              {lista.map((r) => {
                const p = proximo(r);
                const restantes = parcelasRestantes(r, mesAtual);
                const encerrada = r.fim !== undefined && r.fim < mesAtual;
                return (
                  <tr key={r.id} className={encerrada ? 'encerrado' : ''}>
                    <td>
                      <div className="fonte">{r.fonte}</div>
                      {r.descricao && <div className="desc">{r.descricao}</div>}
                    </td>
                    <td className="col-cat"><span className={`chip cat-${r.categoria}`}>{nomeCategoria[r.categoria]}</span></td>
                    <td className="dir num">dia {r.dia}</td>
                    <td className="dir"><Valor v={r.valorCentavos} cor sinal /></td>
                    <td>
                      {encerrada ? <span className="mudo">Encerrada em {nomeMes(r.fim!)}</span>
                        : r.fim ? <>até {nomeMes(r.fim)} <span className="mudo">· {restantes} {restantes === 1 ? 'parcela' : 'parcelas'}</span></>
                        : <span className="mudo">desde {nomeMes(r.inicio)} · sem fim</span>}
                    </td>
                    <td>
                      {p ? <>{diaMes(p.data)} <span className={`chip ${p.status === 'realizado' ? 'pos' : ''}`}>{p.status === 'realizado' ? 'pago' : 'previsto'}</span></>
                        : <span className="mudo">—</span>}
                    </td>
                    <td className="acoes">
                      <button className="icone" onClick={() => setEditando(r)} aria-label={`Editar ${r.fonte}`} title="Editar"><Icone nome="editar" tamanho={16} /></button>
                      <button className="icone perigo" onClick={() => remover(r)} aria-label={`Excluir ${r.fonte}`} title="Excluir"><Icone nome="lixo" tamanho={16} /></button>
                    </td>
                  </tr>
                );
              })}
              {lista.length === 0 && <tr><td colSpan={7} className="vazio">Nenhuma conta fixa. Cadastre aluguel, internet, faturas… e elas aparecem todo mês no Planejamento.</td></tr>}
            </tbody>
          </table>
        </div>
        <p className="nota">
          Alterar uma conta ajusta os lançamentos <strong>previstos</strong> de {nomeMes(mesAtual)} em diante; os realizados não mudam.
          Para um mês diferente (ex.: reajuste pontual), edite só o lançamento daquele mês no Planejamento.
        </p>
      </Painel>

      {editando && (
        <Modal titulo={editando === 'nova' ? 'Nova conta fixa' : 'Editar conta fixa'} subtitulo={editando === 'nova' ? undefined : editando.fonte} onFechar={() => setEditando(null)}>
          <RecorrenciaForm
            key={editando === 'nova' ? 'nova' : editando.id}
            inicial={editando === 'nova' ? nova : semId(editando)}
            mesAtual={mesAtual}
            onSalvar={salvar}
            onCancelar={() => setEditando(null)}
          />
        </Modal>
      )}
    </div>
  );
}
