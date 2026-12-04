import { useState, type FormEvent } from 'react';
import { formatarCentavos, formatarQuantidade, formatarReais, hoje, lerQuantidade, lerValor } from '../../domain/money';
import { nomeProvento, nomeTipo, novoProventoSchema, tiposInvestimento, tiposProvento, type Investimento, type NovoProvento, type TipoProvento } from '../../domain/schema';

type Props = { investimentos: Investimento[]; inicial?: Partial<NovoProvento>; onSalvar(p: NovoProvento): void; onCancelar(): void };

export function ProventoForm({ investimentos, inicial, onSalvar, onCancelar }: Props) {
  const ordenados = [...investimentos].sort((a, b) => a.nome.localeCompare(b.nome, 'pt-BR'));
  const padraoTipo = (id?: string): TipoProvento => {
    const t = investimentos.find((i) => i.id === id)?.tipo;
    return t === 'fiis' ? 'rendimento' : t === 'renda_fixa' ? 'outros' : 'dividendo';
  };
  const id0 = inicial?.investimentoId ?? ordenados.find((i) => i.tipo !== 'renda_fixa')?.id ?? ordenados[0]?.id ?? '';
  const [f, setF] = useState({
    investimentoId: id0,
    tipo: inicial?.tipo ?? padraoTipo(id0),
    data: inicial?.data ?? hoje(),
    dataCom: inicial?.dataCom ?? '',
    quantidade: inicial?.quantidade ? formatarQuantidade(inicial.quantidade) : '',
    total: inicial?.valorCentavos ? formatarCentavos(inicial.valorCentavos) : '',
  });
  const [erro, setErro] = useState<string | null>(null);
  const set = <K extends keyof typeof f>(k: K, v: (typeof f)[K]) => setF((x) => ({ ...x, [k]: v }));
  const qtd = lerQuantidade(f.quantidade);
  const total = lerValor(f.total);
  const porCota = qtd && total && !Number.isNaN(qtd) && !Number.isNaN(total) ? total / qtd : null;

  const enviar = (e: FormEvent) => {
    e.preventDefault();
    if (Number.isNaN(total) || Number.isNaN(qtd)) return setErro('Valor ou quantidade inválidos.');
    const r = novoProventoSchema.safeParse({
      investimentoId: f.investimentoId, tipo: f.tipo, data: f.data, dataCom: f.dataCom || undefined,
      quantidade: qtd ?? undefined, valorCentavos: total ?? 0,
    });
    if (!r.success) return setErro(r.error.issues.map((i) => i.message).join('. '));
    onSalvar(r.data);
  };

  return (
    <form className="form" onSubmit={enviar}>
      <label className="campo larga">Ativo
        <select value={f.investimentoId} onChange={(e) => { set('investimentoId', e.target.value); if (!inicial?.tipo) set('tipo', padraoTipo(e.target.value)); }} autoFocus>
          {tiposInvestimento.map((t) => {
            const doTipo = ordenados.filter((i) => i.tipo === t);
            return doTipo.length ? <optgroup key={t} label={nomeTipo[t]}>{doTipo.map((i) => <option key={i.id} value={i.id}>{i.nome}</option>)}</optgroup> : null;
          })}
        </select>
      </label>
      <label className="campo">Tipo
        <select value={f.tipo} onChange={(e) => set('tipo', e.target.value as TipoProvento)}>
          {tiposProvento.map((t) => <option key={t} value={t}>{nomeProvento[t]}</option>)}
        </select>
      </label>
      <label className="campo">Total recebido (R$)<input inputMode="decimal" required value={f.total} onChange={(e) => set('total', e.target.value)} placeholder="0,00" /></label>
      <label className="campo">Data de pagamento<input type="date" required value={f.data} onChange={(e) => set('data', e.target.value)} /></label>
      <label className="campo">Data com<input type="date" value={f.dataCom} onChange={(e) => set('dataCom', e.target.value)} /></label>
      <label className="campo">Quantidade<input inputMode="decimal" value={f.quantidade} onChange={(e) => set('quantidade', e.target.value)} placeholder="Opcional" /></label>
      <div className="campo">Valor por cota<output className="campo-saida num">{porCota ? formatarReais(Math.round(porCota)) : '—'}</output></div>
      {erro && <p className="form-erro" role="alert">{erro}</p>}
      <div className="form-acoes">
        <button type="button" onClick={onCancelar}>Cancelar</button>
        <button type="submit" className="primario">Salvar provento</button>
      </div>
    </form>
  );
}
