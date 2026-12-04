import { useState, type FormEvent } from 'react';
import { categorias, nomeCategoria, novoLancamentoSchema, type Investimento, type NovoLancamento } from '../../domain/schema';
import { formatarCentavos, lerValor } from '../../domain/money';

type Props = {
  inicial: NovoLancamento;
  investimentos: Investimento[];
  onSalvar(dados: NovoLancamento): void;
  onCancelar(): void;
};

export function LancamentoForm({ inicial, investimentos, onSalvar, onCancelar }: Props) {
  const v0 = inicial.valorCentavos;
  const [f, setF] = useState({
    ...inicial,
    tipo: v0 !== null && v0 > 0 ? 'entrada' : 'saida',
    valor: v0 === null ? '' : formatarCentavos(Math.abs(v0)),
    obs: inicial.obs ?? '',
  });
  const [erro, setErro] = useState<string | null>(null);
  const set = <K extends keyof typeof f>(k: K, v: (typeof f)[K]) => setF((x) => ({ ...x, [k]: v }));

  const enviar = (e: FormEvent) => {
    e.preventDefault();
    const abs = lerValor(f.valor.replace(/^[+-]/, ''));
    if (Number.isNaN(abs)) return setErro('Valor inválido. Use o formato 1.234,56 ou deixe vazio para "a definir".');
    const r = novoLancamentoSchema.safeParse({
      data: f.data, fonte: f.fonte, descricao: f.descricao, categoria: f.categoria, status: f.status,
      valorCentavos: abs === null ? null : f.tipo === 'saida' ? -abs : abs,
      investimentoId: f.categoria === 'investimento' && f.investimentoId ? f.investimentoId : undefined,
      recorrenciaId: inicial.recorrenciaId,
      obs: f.obs.trim() || undefined,
    });
    if (!r.success) return setErro(r.error.issues.map((i) => i.message).join('. '));
    onSalvar(r.data);
  };

  return (
    <form className="form" onSubmit={enviar}>
      <fieldset className="segmentado larga" aria-label="Tipo">
        <label className={f.tipo === 'entrada' ? 'ativo pos' : ''}><input type="radio" name="tipo" checked={f.tipo === 'entrada'} onChange={() => set('tipo', 'entrada')} />Entrada</label>
        <label className={f.tipo === 'saida' ? 'ativo neg' : ''}><input type="radio" name="tipo" checked={f.tipo === 'saida'} onChange={() => set('tipo', 'saida')} />Saída</label>
      </fieldset>
      <label className="campo">Valor (R$)<input id="f-valor" inputMode="decimal" autoFocus value={f.valor} onChange={(e) => set('valor', e.target.value)} placeholder="Vazio = a definir" /></label>
      <label className="campo">Data<input id="f-data" type="date" required value={f.data} onChange={(e) => set('data', e.target.value)} /></label>
      <label className="campo">Fonte<input id="f-fonte" required maxLength={80} value={f.fonte} onChange={(e) => set('fonte', e.target.value)} placeholder="Ex.: Aluguel Casa" /></label>
      <label className="campo">Categoria
        <select id="f-categoria" value={f.categoria} onChange={(e) => set('categoria', e.target.value as NovoLancamento['categoria'])}>
          {categorias.map((c) => <option key={c} value={c}>{nomeCategoria[c]}</option>)}
        </select>
      </label>
      <label className="campo larga">Descrição<input id="f-descricao" maxLength={200} value={f.descricao} onChange={(e) => set('descricao', e.target.value)} /></label>
      {f.categoria === 'investimento' && (
        <label className="campo">Investimento
          <select id="f-investimento" value={f.investimentoId ?? ''} onChange={(e) => set('investimentoId', e.target.value || undefined)}>
            <option value="">Nenhum</option>
            {investimentos.map((i) => <option key={i.id} value={i.id}>{i.nome}</option>)}
          </select>
        </label>
      )}
      <label className="campo">Status
        <select id="f-status" value={f.status} onChange={(e) => set('status', e.target.value as NovoLancamento['status'])}>
          <option value="previsto">Previsto</option>
          <option value="realizado">Realizado</option>
        </select>
      </label>
      <label className="campo larga">Observação<input id="f-obs" maxLength={500} value={f.obs} onChange={(e) => set('obs', e.target.value)} /></label>
      {erro && <p className="form-erro" role="alert">{erro}</p>}
      <div className="form-acoes">
        <button type="button" onClick={onCancelar}>Cancelar</button>
        <button type="submit" className="primario">Salvar lançamento</button>
      </div>
    </form>
  );
}
