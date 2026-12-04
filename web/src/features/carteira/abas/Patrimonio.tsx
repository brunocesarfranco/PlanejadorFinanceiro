import { useState } from 'react';
import { formatarCompacto, formatarReais } from '../../../domain/money';
import { nomeTipo, type TipoInvestimento } from '../../../domain/schema';
import { Painel } from '../../../ui/Card';
import { Donut } from '../../../ui/Donut';
import { Icone } from '../../../ui/icons';
import { usePreferencia } from '../../../ui/preferencias';
import { corTipo, type CtxCarteira } from '../comum';
import { EvolucaoPatrimonio, ListaBarras, SeletorPeriodo, SeletorTipo, tiposPresentes, type ItemBarra, type Periodo } from '../graficos';
import { Carregando } from './Resumo';

const CORES = ['var(--s1)', 'var(--s2)', 'var(--s3)', 'var(--s4)', 'var(--s5)', 'var(--s6)'];

function Consolidacao({ titulo, id, itens, ideal }: { titulo: string; id: string; itens: ItemBarra[]; ideal: boolean }) {
  const [mostrar, setMostrar] = usePreferencia<boolean>(`patrimonio.ideal.${id}`, false);
  const total = itens.reduce((s, i) => s + i.valor, 0);
  return (
    <Painel id={`patrimonio-${id}`} titulo={titulo}
      acoes={ideal ? <label className="check"><input type="checkbox" checked={mostrar} onChange={(e) => setMostrar(e.target.checked)} />Exibir posição ideal</label> : undefined}>
      <div className={`consolidacao ${itens.length < 2 ? 'sem-donut' : ''}`}>
        {itens.length > 1 && <Donut fatias={itens} rotuloCentro="Total" centro={formatarCompacto(total)} valor={formatarReais} tamanho={180} semLegenda />}
        <ListaBarras itens={itens} mostrarIdeal={ideal && mostrar} />
      </div>
    </Painel>
  );
}

export function Patrimonio({ resumo, carteira, desempenho: d }: CtxCarteira) {
  const [periodo, setPeriodo] = useState<Periodo>('12m');
  const [tipo, setTipo] = useState<TipoInvestimento | ''>('');
  const [tabela, setTabela] = useState(false);
  const tipos = tiposPresentes(resumo.alocacao.map((a) => a.tipo));
  const temMetas = Object.keys(carteira.metas).length > 0;

  const porTipo: ItemBarra[] = resumo.alocacao.map((a) => ({
    chave: a.tipo, nome: nomeTipo[a.tipo], valor: a.valor, cor: corTipo[a.tipo],
    ideal: carteira.metas[a.tipo] !== undefined ? carteira.metas[a.tipo]! / 100 : null,
  }));

  return (
    <>
      <Painel id="patrimonio-evolucao" titulo="Evolução do patrimônio"
        acoes={
          <>
            <SeletorPeriodo valor={periodo} onMudar={setPeriodo} />
            <SeletorTipo valor={tipo} tipos={tipos} onMudar={setTipo} />
            <button className="fantasma" onClick={() => setTabela(!tabela)} aria-pressed={tabela}>
              <Icone nome={tabela ? 'grafico' : 'tabela'} />{tabela ? 'Gráfico' : 'Tabela'}
            </button>
          </>
        }>
        <div className="painel-corpo">
          {d ? <EvolucaoPatrimonio d={d} periodo={periodo} tipo={tipo} altura={340} tabela={tabela} /> : <Carregando />}
          <p className="nota sem-recuo">Valor aplicado e ganho de capital no fim de cada mês, com preços históricos. O mês atual usa as cotações de agora.</p>
        </div>
      </Painel>

      <h2 className="secao">Consolidação do patrimônio</h2>
      <Consolidacao id="tipos" titulo="Tipos de ativo" itens={porTipo} ideal={temMetas} />
      <div className="grade-classes">
      {[...resumo.alocacao].sort((x, y) => Number(y.qtd > 1) - Number(x.qtd > 1) || y.valor - x.valor).map((a) => {
        const ps = resumo.posicoes.filter((p) => p.inv.tipo === a.tipo && !p.encerrado).sort((x, y) => y.atual - x.atual);
        const meta = carteira.metas[a.tipo];
        // Ideal dentro da classe: partes iguais entre os ativos.
        const ideal = meta !== undefined ? 1 / ps.length : null;
        // Paleta fixa de 6 cores: a partir do 7º ativo, agrupa em "Outros" (nunca repete cor).
        const principais = ps.length > CORES.length ? ps.slice(0, CORES.length - 1) : ps;
        const itens: ItemBarra[] = principais.map((p, i) => ({ chave: p.inv.id, nome: p.inv.nome, valor: p.atual, cor: CORES[i], ideal }));
        if (principais.length < ps.length) {
          const resto = ps.slice(principais.length);
          itens.push({ chave: 'outros', nome: `Outros (${resto.length})`, valor: resto.reduce((s, p) => s + p.atual, 0), cor: CORES[CORES.length - 1], ideal: ideal === null ? null : ideal * resto.length });
        }
        return <Consolidacao key={a.tipo} id={a.tipo} titulo={nomeTipo[a.tipo]} itens={itens} ideal={meta !== undefined && ps.length > 1} />;
      })}
      </div>
    </>
  );
}
