import { useState } from 'react';
import { repo } from '../../data/repository';
import { usePreferencia } from '../../ui/preferencias';
import { inferirTipo, lerTextoInvestidor10, separarNovos } from '../../domain/importacao';
import { formatarQuantidade, formatarReais } from '../../domain/money';
import { nomeProvento, nomeTipo, type Carteira, type Importacao, type ProventoLido } from '../../domain/schema';
import { Icone } from '../../ui/icons';
import { Modal } from '../../ui/Modal';
import { dataBr } from './comum';

type Props = { carteira: Carteira; onImportar(d: Importacao): Promise<boolean>; onFechar(): void };

/** Cola o texto das telas do Investidor10, mostra a prévia e importa só o que é novo. */
export function ImportarModal({ carteira, onImportar, onFechar }: Props) {
  const [link, setLink] = usePreferencia<string>('investidor10.link', '');
  const [modo, setModo] = useState<'link' | 'texto'>('link');
  const [texto, setTexto] = useState('');
  const [doLink, setDoLink] = useState<ProventoLido[] | null>(null);
  const [buscando, setBuscando] = useState(false);
  const [erroLink, setErroLink] = useState<string | null>(null);
  const [enviando, setEnviando] = useState(false);
  const lidos = modo === 'texto'
    ? (texto.trim() ? lerTextoInvestidor10(texto) : null)
    : (doLink ? { operacoes: [], proventos: doLink } : null);
  const analise = lidos ? separarNovos(carteira, lidos) : null;
  const buscar = async () => {
    setBuscando(true); setErroLink(null); setDoLink(null);
    try { setDoLink(await repo.proventosInvestidor10(link.trim())); }
    catch (e) { setErroLink((e as Error).message); }
    finally { setBuscando(false); }
  };
  const opsNovas = analise?.operacoes.filter((o) => o.novo) ?? [];
  const pvsNovos = analise?.proventos.filter((p) => p.novo) ?? [];
  const idPorNome = new Map(carteira.investimentos.map((i) => [i.nome.trim().toUpperCase(), i.id]));

  const importar = async () => {
    if (!analise) return;
    const chave = (nome: string) => `novo:${nome.trim().toUpperCase()}`;
    const id = (nome: string) => idPorNome.get(nome.trim().toUpperCase()) ?? chave(nome);
    // Dados do ativo novo vêm do primeiro registro que o menciona.
    const investimentos: Importacao['investimentos'] = analise.ativosNovos.map((nome) => {
      const op = analise.operacoes.find((o) => o.nome.trim().toUpperCase() === nome);
      const pv = analise.proventos.find((p) => p.nome.trim().toUpperCase() === nome);
      const datas = [...analise.operacoes, ...analise.proventos].filter((x) => x.nome.trim().toUpperCase() === nome).map((x) => x.data).sort();
      return {
        chave: chave(nome),
        nome: op?.nome ?? pv!.nome,
        tipo: op?.tipo ?? pv?.tipo ?? inferirTipo('', nome),
        ...(op?.instituicao ? { instituicao: op.instituicao } : {}),
        ...(op?.percentualCdi ? { percentualCdi: op.percentualCdi } : {}),
        saldoBaseCentavos: 0,
        dataBase: datas[0],
      };
    });
    setEnviando(true);
    const ok = await onImportar({
      investimentos,
      operacoes: opsNovas.map((o) => ({
        investimentoId: id(o.nome), data: o.data, tipo: o.operacao, valorCentavos: o.valorCentavos,
        ...(o.quantidade ? { quantidade: o.quantidade } : {}),
      })),
      proventos: pvsNovos.map((p) => ({
        investimentoId: id(p.nome), data: p.data, tipo: p.tipoProvento, valorCentavos: p.valorCentavos,
        ...(p.dataCom ? { dataCom: p.dataCom } : {}), ...(p.quantidade ? { quantidade: p.quantidade } : {}),
        ...(p.valorBrutoCentavos ? { valorBrutoCentavos: p.valorBrutoCentavos } : {}),
      })),
    });
    setEnviando(false);
    if (ok) onFechar();
  };

  const total = opsNovas.length + pvsNovos.length;

  return (
    <Modal largo titulo="Importar do Investidor10" subtitulo="Pelo link público da carteira ou colando o texto das telas" onFechar={onFechar}>
      <div className="modal-corpo">
        <div className="segmentado" role="group" aria-label="Forma de importar">
          <button className={modo === 'link' ? 'ativo' : ''} aria-pressed={modo === 'link'} onClick={() => setModo('link')}>Link público (proventos)</button>
          <button className={modo === 'texto' ? 'ativo' : ''} aria-pressed={modo === 'texto'} onClick={() => setModo('texto')}>Colar texto (lançamentos ou proventos)</button>
        </div>
        {modo === 'link' ? (
          <>
            <p className="mudo">No Investidor10, abra a carteira › Compartilhar e copie o link público. Ele fica salvo neste navegador para as próximas sincronizações. Só é feita leitura.</p>
            <form className="linha-link" onSubmit={(e) => { e.preventDefault(); void buscar(); }}>
              <input type="url" className="campo-texto" value={link} onChange={(e) => setLink(e.target.value)} placeholder="https://investidor10.com.br/wallet/public/…?h=…" aria-label="Link público da carteira" autoFocus />
              <button className="primario" type="submit" disabled={!link.trim() || buscando}>{buscando ? <><span className="spinner pequeno" />Buscando…</> : 'Buscar proventos'}</button>
            </form>
            {erroLink && <p className="alerta"><Icone nome="alerta" />{erroLink}</p>}
          </>
        ) : (
          <>
            <ol className="passos">
              <li>No Investidor10, abra <strong>Lançamentos</strong> (renda variável, renda fixa ou cripto) ou <strong>Proventos</strong>.</li>
              <li>Selecione a tabela inteira (Ctrl+A funciona), copie e cole abaixo. Pode colar várias telas juntas.</li>
              <li>Confira a prévia. Registros que já existem aqui são ignorados.</li>
            </ol>
            <textarea className="area-colar" value={texto} onChange={(e) => setTexto(e.target.value)} placeholder="Cole aqui…" autoFocus spellCheck={false} />
          </>
        )}

        {analise && (
          <>
            <div className="resumo-importacao">
              <span><strong className="num">{opsNovas.length}</strong> operação(ões) nova(s)</span>
              <span><strong className="num">{pvsNovos.length}</strong> provento(s) novo(s)</span>
              <span><strong className="num">{analise.ativosNovos.length}</strong> ativo(s) novo(s)</span>
              <span className="mudo">{analise.operacoes.length - opsNovas.length + analise.proventos.length - pvsNovos.length} já existente(s)</span>
            </div>
            {analise.ativosNovos.length > 0 && <p className="dica">Ativos que serão criados: {analise.ativosNovos.join(', ')}</p>}
            {analise.operacoes.length + analise.proventos.length === 0 && (
              <p className="alerta"><Icone nome="alerta" />Nada reconhecido. Confira se o texto tem as colunas de tipo (Compra/Venda ou Dividendos/Rendimentos/JCP), datas e valores.</p>
            )}
            {(analise.operacoes.length > 0 || analise.proventos.length > 0) && (
              <div className="scroll">
                <table className="tabela compacta">
                  <thead><tr><th>Data</th><th>Ativo</th><th>Classe</th><th>Registro</th><th className="dir">Quantidade</th><th className="dir">Total</th><th>Situação</th></tr></thead>
                  <tbody>
                    {analise.operacoes.map((o, i) => (
                      <tr key={`o${i}`} className={o.novo ? '' : 'encerrado'}>
                        <td className="data">{dataBr(o.data)}</td><td className="fonte">{o.nome}</td><td>{nomeTipo[o.tipo]}</td>
                        <td><span className={`chip ${o.operacao}`}>{o.operacao === 'compra' ? 'Compra' : 'Venda'}</span></td>
                        <td className="dir num">{o.quantidade ? formatarQuantidade(o.quantidade) : '—'}</td>
                        <td className="dir num">{formatarReais(o.valorCentavos)}</td>
                        <td>{o.novo ? <span className="chip compra">Novo</span> : <span className="chip">Já existe</span>}</td>
                      </tr>
                    ))}
                    {analise.proventos.map((p, i) => (
                      <tr key={`p${i}`} className={p.novo ? '' : 'encerrado'}>
                        <td className="data">{dataBr(p.data)}</td><td className="fonte">{p.nome}</td><td>{p.tipo ? nomeTipo[p.tipo] : '—'}</td>
                        <td><span className="chip">{nomeProvento[p.tipoProvento]}</span></td>
                        <td className="dir num">{p.quantidade ? formatarQuantidade(p.quantidade) : '—'}</td>
                        <td className="dir num">{formatarReais(p.valorCentavos)}</td>
                        <td>{p.novo ? <span className="chip compra">Novo</span> : <span className="chip">Já existe</span>}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </>
        )}
        <div className="form-acoes">
          <button onClick={onFechar}>Cancelar</button>
          <button className="primario" disabled={!total || enviando} onClick={importar}>{enviando ? 'Importando…' : `Importar ${total || ''} registro(s)`}</button>
        </div>
      </div>
    </Modal>
  );
}
