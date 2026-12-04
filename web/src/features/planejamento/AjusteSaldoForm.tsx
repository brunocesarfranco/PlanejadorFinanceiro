import { useState, type FormEvent } from 'react';
import { formatarCentavos, formatarReais, hoje, lerValor } from '../../domain/money';
import type { NovoLancamento } from '../../domain/schema';
import { Valor } from '../../ui/Valor';

/**
 * Confere o saldo do app com o do banco: a diferença vira um lançamento realizado
 * "Ajuste de saldo" na data de hoje (fica visível e pode ser desfeito excluindo-o).
 */
export function AjusteSaldoForm({ saldoConta, onSalvar, onCancelar }: { saldoConta: number; onSalvar(l: NovoLancamento): void; onCancelar(): void }) {
  const [texto, setTexto] = useState(formatarCentavos(saldoConta));
  const real = lerValor(texto);
  const diferenca = real === null || Number.isNaN(real) ? null : real - saldoConta;

  const enviar = (e: FormEvent) => {
    e.preventDefault();
    if (diferenca === null || real === null || diferenca === 0) return;
    onSalvar({
      data: hoje(), fonte: 'Ajuste de saldo', categoria: 'outros', status: 'realizado', valorCentavos: diferenca,
      descricao: `Saldo no banco: ${formatarReais(real)} (app: ${formatarReais(saldoConta)})`,
    });
  };

  return (
    <form className="form" onSubmit={enviar}>
      <label className="campo larga">Saldo real no banco hoje (R$)
        <input inputMode="decimal" autoFocus value={texto} onChange={(e) => setTexto(e.target.value)} onFocus={(e) => e.target.select()} />
      </label>
      <p className="dica larga">
        {diferenca === null ? 'Valor inválido. Use o formato 10.867,88.'
          : diferenca === 0 ? 'O saldo do app já confere com o banco.'
          : <>Será criado um lançamento realizado de <Valor v={diferenca} cor sinal /> em "Ajuste de saldo" com a data de hoje. Antes, marque como realizado o que já foi pago, para o ajuste não cobrir um lançamento pendente.</>}
      </p>
      <div className="form-acoes">
        <button type="button" onClick={onCancelar}>Cancelar</button>
        <button type="submit" className="primario" disabled={!diferenca}>Ajustar saldo</button>
      </div>
    </form>
  );
}
