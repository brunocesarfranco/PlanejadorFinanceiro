import { useState, type FormEvent } from 'react';
import { formatarCentavos, hoje, lerQuantidade, lerValor } from '../../domain/money';
import { nomeTipo, novoInvestimentoSchema, tiposInvestimento, type NovoInvestimento, type TipoInvestimento } from '../../domain/schema';

type Props = { inicial?: NovoInvestimento; onSalvar(d: NovoInvestimento): void; onCancelar(): void };

const txt = (c?: number) => (c === undefined ? '' : formatarCentavos(c));

export function InvestimentoForm({ inicial, onSalvar, onCancelar }: Props) {
  const [f, setF] = useState({
    nome: inicial?.nome ?? '',
    tipo: inicial?.tipo ?? ('renda_fixa' as TipoInvestimento),
    instituicao: inicial?.instituicao ?? '',
    saldoBase: txt(inicial?.saldoBaseCentavos ?? 0),
    dataBase: inicial?.dataBase ?? hoje(),
    valorAtual: txt(inicial?.valorAtualCentavos),
    dataValorAtual: inicial?.dataValorAtual ?? hoje(),
    percentualCdi: inicial?.percentualCdi ? String(inicial.percentualCdi).replace('.', ',') : '',
  });
  const [erro, setErro] = useState<string | null>(null);
  const set = <K extends keyof typeof f>(k: K, v: (typeof f)[K]) => setF((x) => ({ ...x, [k]: v }));

  const enviar = (e: FormEvent) => {
    e.preventDefault();
    const base = lerValor(f.saldoBase);
    const atual = lerValor(f.valorAtual);
    if (Number.isNaN(base) || Number.isNaN(atual)) return setErro('Valor inválido. Use o formato 1.234,56.');
    const pct = lerQuantidade(f.percentualCdi);
    if (Number.isNaN(pct)) return setErro('Percentual do CDI inválido. Ex.: 100 ou 110,5.');
    const r = novoInvestimentoSchema.safeParse({
      nome: f.nome, tipo: f.tipo, instituicao: f.instituicao.trim() || undefined,
      saldoBaseCentavos: base ?? 0, dataBase: f.dataBase,
      percentualCdi: f.tipo === 'renda_fixa' && pct ? pct : undefined,
      valorAtualCentavos: atual ?? undefined, dataValorAtual: atual === null ? undefined : f.dataValorAtual,
    });
    if (!r.success) return setErro(r.error.issues.map((i) => i.message).join('. '));
    onSalvar(r.data);
  };

  return (
    <form className="form" onSubmit={enviar}>
      <label className="campo larga">Nome<input required maxLength={80} autoFocus value={f.nome} onChange={(e) => set('nome', e.target.value)} placeholder="Ex.: CDB Banco X 110% CDI" /></label>
      <label className="campo">Tipo
        <select value={f.tipo} onChange={(e) => set('tipo', e.target.value as TipoInvestimento)}>
          {tiposInvestimento.map((t) => <option key={t} value={t}>{nomeTipo[t]}</option>)}
        </select>
      </label>
      <label className="campo">Instituição<input maxLength={80} value={f.instituicao} onChange={(e) => set('instituicao', e.target.value)} placeholder="Opcional" /></label>
      <label className="campo">Saldo inicial (R$)<input inputMode="decimal" value={f.saldoBase} onChange={(e) => set('saldoBase', e.target.value)} /></label>
      <label className="campo">Na data<input type="date" required value={f.dataBase} onChange={(e) => set('dataBase', e.target.value)} /></label>
      <p className="dica larga">Use o saldo inicial só se não tiver o histórico; compras e vendas entram como <strong>operações</strong>. Aportes planejados ficam no Planejamento, categoria <strong>Investimento</strong>.</p>
      {f.tipo === 'renda_fixa' && (
        <>
          <label className="campo">Rende % do CDI<input inputMode="decimal" value={f.percentualCdi} onChange={(e) => set('percentualCdi', e.target.value)} placeholder="Ex.: 100 (pós-fixado)" /></label>
          <p className="dica" style={{ alignSelf: 'end', marginTop: 0 }}>Com o % do CDI, o saldo é corrigido diariamente pela taxa do Banco Central.</p>
        </>
      )}
      <label className="campo">Valor de mercado (R$)<input inputMode="decimal" value={f.valorAtual} onChange={(e) => set('valorAtual', e.target.value)} placeholder="Opcional" /></label>
      <label className="campo">Atualizado em<input type="date" disabled={!f.valorAtual.trim()} value={f.dataValorAtual} onChange={(e) => set('dataValorAtual', e.target.value)} /></label>
      <p className="dica larga">Ações, FIIs, ETFs e cripto usam a cotação automática pelo nome do ativo (ex.: ITUB3, BTC). O valor de mercado manual só vale para ativos sem cotação nem % do CDI.</p>
      {erro && <p className="form-erro" role="alert">{erro}</p>}
      <div className="form-acoes">
        <button type="button" onClick={onCancelar}>Cancelar</button>
        <button type="submit" className="primario">Salvar investimento</button>
      </div>
    </form>
  );
}
