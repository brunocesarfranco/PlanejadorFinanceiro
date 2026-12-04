import { useState, type FormEvent } from 'react';
import { categorias, nomeCategoria, novaRecorrenciaSchema, type NovaRecorrencia } from '../../domain/schema';
import { formatarCentavos, lerValor, nomeMesLongo } from '../../domain/money';
import { parcelasRestantes } from '../../domain/recorrencias';

/** Valor ainda vazio numa conta nova; ao salvar, o valor é obrigatório. */
export type RascunhoRecorrencia = Omit<NovaRecorrencia, 'valorCentavos'> & { valorCentavos: number | null };

type Props = {
  inicial: RascunhoRecorrencia;
  mesAtual: string;
  onSalvar(dados: NovaRecorrencia): void;
  onCancelar(): void;
};

export function RecorrenciaForm({ inicial, mesAtual, onSalvar, onCancelar }: Props) {
  const v0 = inicial.valorCentavos;
  const [f, setF] = useState({
    ...inicial,
    tipo: v0 !== null && v0 > 0 ? 'entrada' : 'saida',
    valor: v0 === null ? '' : formatarCentavos(Math.abs(v0)),
    dia: String(inicial.dia),
    fim: inicial.fim ?? '',
  });
  const [erro, setErro] = useState<string | null>(null);
  const set = <K extends keyof typeof f>(k: K, v: (typeof f)[K]) => setF((x) => ({ ...x, [k]: v }));
  const restantes = f.fim ? parcelasRestantes({ ...inicial, valorCentavos: 0, id: '', inicio: f.inicio, fim: f.fim }, mesAtual) : null;

  const enviar = (e: FormEvent) => {
    e.preventDefault();
    const abs = lerValor(f.valor.replace(/^[+-]/, ''));
    if (abs === null || Number.isNaN(abs)) return setErro('Informe o valor no formato 1.234,56. Conta de valor variável (fatura, energia) não é conta fixa: lance-a no Mês a mês.');
    const r = novaRecorrenciaSchema.safeParse({
      fonte: f.fonte, descricao: f.descricao, categoria: f.categoria, dia: Number(f.dia), inicio: f.inicio,
      fim: f.fim || undefined,
      valorCentavos: f.tipo === 'saida' ? -abs : abs,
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
      <label className="campo">Conta<input required maxLength={80} autoFocus value={f.fonte} onChange={(e) => set('fonte', e.target.value)} placeholder="Ex.: Aluguel Casa" /></label>
      <label className="campo">Categoria
        <select value={f.categoria} onChange={(e) => set('categoria', e.target.value as NovaRecorrencia['categoria'])}>
          {categorias.filter((c) => c !== 'investimento').map((c) => <option key={c} value={c}>{nomeCategoria[c]}</option>)}
        </select>
      </label>
      <label className="campo">Valor (R$)<input inputMode="decimal" value={f.valor} onChange={(e) => set('valor', e.target.value)} required placeholder="0,00" /></label>
      <label className="campo">Dia do vencimento<input type="number" min={1} max={31} required value={f.dia} onChange={(e) => set('dia', e.target.value)} /></label>
      <label className="campo larga">Descrição<input maxLength={200} value={f.descricao} onChange={(e) => set('descricao', e.target.value)} placeholder="Opcional" /></label>
      <label className="campo">Primeiro mês<input type="month" required value={f.inicio} onChange={(e) => set('inicio', e.target.value)} /></label>
      <label className="campo">Último mês <span className="mudo">(opcional, para parcelas)</span>
        <input type="month" value={f.fim} min={f.inicio} onChange={(e) => set('fim', e.target.value)} />
      </label>
      <p className="dica larga">
        {f.fim ? `Termina em ${nomeMesLongo(f.fim)}${restantes ? ` · ${restantes} ${restantes === 1 ? 'parcela restante' : 'parcelas restantes'}` : ''}. ` : 'Sem data de fim. '}
        Dia maior que o mês (ex.: 30 em fevereiro) vira o último dia.
      </p>
      {erro && <p className="form-erro" role="alert">{erro}</p>}
      <div className="form-acoes">
        <button type="button" onClick={onCancelar}>Cancelar</button>
        <button type="submit" className="primario">Salvar conta fixa</button>
      </div>
    </form>
  );
}
