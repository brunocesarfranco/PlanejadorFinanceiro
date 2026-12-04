import { useState, type FormEvent } from 'react';
import { formatarCentavos, formatarQuantidade, formatarReais, hoje, lerQuantidade, lerValor } from '../../domain/money';
import {
  nomeTipo, novaOperacaoSchema, novoInvestimentoSchema, tiposInvestimento,
  type Investimento, type NovaOperacao, type NovoInvestimento, type TipoInvestimento,
} from '../../domain/schema';

const NOVO = '__novo__';

type Props = {
  investimentos: Investimento[];
  inicial?: Partial<NovaOperacao>;
  /** `novoAtivo` vem preenchido quando o usuário cadastra o ativo junto com a operação. */
  onSalvar(op: Omit<NovaOperacao, 'investimentoId'> & { investimentoId: string }, novoAtivo?: NovoInvestimento): void;
  onCancelar(): void;
};

export function OperacaoForm({ investimentos, inicial, onSalvar, onCancelar }: Props) {
  const ordenados = [...investimentos].sort((a, b) => a.nome.localeCompare(b.nome, 'pt-BR'));
  const [f, setF] = useState({
    investimentoId: inicial?.investimentoId ?? (ordenados[0]?.id ?? NOVO),
    tipo: inicial?.tipo ?? ('compra' as NovaOperacao['tipo']),
    data: inicial?.data ?? hoje(),
    quantidade: inicial?.quantidade ? formatarQuantidade(inicial.quantidade) : '',
    total: inicial?.valorCentavos ? formatarCentavos(inicial.valorCentavos) : '',
    taxas: inicial?.taxasCentavos ? formatarCentavos(inicial.taxasCentavos) : '',
    nome: '',
    tipoAtivo: 'acoes' as TipoInvestimento,
    instituicao: '',
  });
  const [erro, setErro] = useState<string | null>(null);
  const set = <K extends keyof typeof f>(k: K, v: (typeof f)[K]) => setF((x) => ({ ...x, [k]: v }));

  const novo = f.investimentoId === NOVO;
  const tipoAtivo = novo ? f.tipoAtivo : investimentos.find((i) => i.id === f.investimentoId)?.tipo;
  const qtd = lerQuantidade(f.quantidade);
  const total = lerValor(f.total);
  const taxas = lerValor(f.taxas);
  const custo = total && !Number.isNaN(total) ? total + (taxas && !Number.isNaN(taxas) && f.tipo === 'compra' ? taxas : 0) : null;
  const unitario = qtd && custo && !Number.isNaN(qtd) ? custo / qtd : null;

  const enviar = (e: FormEvent) => {
    e.preventDefault();
    if (Number.isNaN(total) || Number.isNaN(taxas)) return setErro('Valor inválido. Use o formato 1.234,56.');
    if (Number.isNaN(qtd)) return setErro('Quantidade inválida. Use vírgula para decimais, ex.: 0,0075.');
    let ativo: NovoInvestimento | undefined;
    if (novo) {
      const r = novoInvestimentoSchema.safeParse({
        nome: f.nome, tipo: f.tipoAtivo, instituicao: f.instituicao.trim() || undefined, saldoBaseCentavos: 0, dataBase: f.data,
      });
      if (!r.success) return setErro(r.error.issues.map((i) => i.message).join('. '));
      ativo = r.data;
    }
    const r = novaOperacaoSchema.safeParse({
      investimentoId: novo ? NOVO : f.investimentoId, tipo: f.tipo, data: f.data,
      quantidade: qtd ?? undefined, valorCentavos: total ?? 0, taxasCentavos: taxas || undefined,
    });
    if (!r.success) return setErro(r.error.issues.map((i) => i.message).join('. '));
    onSalvar(r.data, ativo);
  };

  return (
    <form className="form" onSubmit={enviar}>
      <fieldset className="segmentado larga" aria-label="Tipo de operação">
        <label className={f.tipo === 'compra' ? 'ativo pos' : ''}><input type="radio" name="op" checked={f.tipo === 'compra'} onChange={() => set('tipo', 'compra')} />Compra</label>
        <label className={f.tipo === 'venda' ? 'ativo neg' : ''}><input type="radio" name="op" checked={f.tipo === 'venda'} onChange={() => set('tipo', 'venda')} />Venda</label>
      </fieldset>
      <label className="campo larga">Ativo
        <select value={f.investimentoId} onChange={(e) => set('investimentoId', e.target.value)} autoFocus={!inicial?.investimentoId}>
          {tiposInvestimento.map((t) => {
            const doTipo = ordenados.filter((i) => i.tipo === t);
            return doTipo.length ? (
              <optgroup key={t} label={nomeTipo[t]}>{doTipo.map((i) => <option key={i.id} value={i.id}>{i.nome}</option>)}</optgroup>
            ) : null;
          })}
          <option value={NOVO}>+ Cadastrar novo ativo…</option>
        </select>
      </label>
      {novo && (
        <>
          <label className="campo">Código ou nome<input required maxLength={80} autoFocus value={f.nome} onChange={(e) => set('nome', e.target.value.toUpperCase())} placeholder="Ex.: ITUB3, MXRF11" /></label>
          <label className="campo">Tipo
            <select value={f.tipoAtivo} onChange={(e) => set('tipoAtivo', e.target.value as TipoInvestimento)}>
              {tiposInvestimento.map((t) => <option key={t} value={t}>{nomeTipo[t]}</option>)}
            </select>
          </label>
          <label className="campo larga">Instituição<input maxLength={80} value={f.instituicao} onChange={(e) => set('instituicao', e.target.value)} placeholder="Opcional" /></label>
        </>
      )}
      <label className="campo">Data<input type="date" required value={f.data} onChange={(e) => set('data', e.target.value)} /></label>
      <label className="campo">Quantidade{tipoAtivo === 'renda_fixa' && ' (opcional)'}
        <input inputMode="decimal" value={f.quantidade} onChange={(e) => set('quantidade', e.target.value)} placeholder={tipoAtivo === 'renda_fixa' ? 'Deixe vazio' : 'Ex.: 52 ou 0,00075'} />
      </label>
      <label className="campo">Total (R$)<input inputMode="decimal" required value={f.total} onChange={(e) => set('total', e.target.value)} placeholder="0,00" /></label>
      <label className="campo">Taxas (R$)<input inputMode="decimal" value={f.taxas} onChange={(e) => set('taxas', e.target.value)} placeholder="Corretagem, emolumentos (opcional)" /></label>
      <div className="campo">{f.tipo === 'compra' ? 'Custo unitário (com taxas)' : 'Preço unitário'}
        <output className="campo-saida num">{unitario ? formatarReais(Math.round(unitario)) : '—'}</output>
      </div>
      {qtd && !Number.isNaN(qtd) && <p className="dica larga">{formatarQuantidade(qtd)} unidade(s).</p>}
      {erro && <p className="form-erro" role="alert">{erro}</p>}
      <div className="form-acoes">
        <button type="button" onClick={onCancelar}>Cancelar</button>
        <button type="submit" className="primario">Salvar operação</button>
      </div>
    </form>
  );
}
