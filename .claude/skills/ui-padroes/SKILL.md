---
name: ui-padroes
description: Padrões de tela deste projeto, que não usa framework de UI nem lib de gráficos. Cobre componentes prontos, classes de styles.css, tema claro e escuro, modo privado, cores por tipo de investimento e gráficos SVG próprios. Use sempre que for criar ou ajustar qualquer coisa visual (componente, layout, CSS, tabela, KPI, modal, formulário, ícone, gráfico), antes de abrir styles.css (mais de 770 linhas) ou de escrever CSS e markup novos.
---

# Padrões de UI

O visual inteiro está em `web/src/styles.css` e em `web/src/ui/`. Quase tudo que uma tela nova precisa já existe: o trabalho é compor. CSS novo só quando o índice não tiver nada que sirva.

## Consulte antes de ler ou criar
Comandos partem da raiz do repositório.
- `node .claude/scripts/mapa.mjs ui`: componentes, props e nomes de ícone (`ui card modal` filtra por arquivo).
- `node .claude/scripts/mapa.mjs css`: seções de `styles.css` com linhas e classes. `css <termo>` lista os seletores (`css tabela`, `css kpi`). Depois leia só o trecho, com `Read` e offset/limit: o arquivo inteiro custa uns 14 mil tokens.

## Esqueleto de uma tela
```tsx
<div className="pagina">
  <header className="pagina-topo">
    <div><h1>Título</h1><p className="mudo">Uma frase sobre a tela.</p></div>
    <button className="primario" onClick={…}><Icone nome="mais" />Novo item</button>
  </header>
  {/* abas: <AbasPlanejamento atual="…" /> ou a <nav className="abas"> da Carteira */}
  <div className="kpis">
    <Kpi icone="cofre" titulo="Total"><Valor v={centavos} /></Kpi>
  </div>
  <Painel id="chave-unica" titulo="Lista" acoes={…}>
    <div className="scroll"><table className="tabela">…</table></div>
  </Painel>
</div>
```
- **Tabela**: `th`/`td` com `className="dir"` para números, `td.data` para datas, última coluna `td.acoes` com `button.icone` (e `icone perigo` para excluir), e uma linha `td.vazio` quando não há itens.
- **Tabela ordenável**: `<ThOrdenavel coluna ordem onOrdenar inicial>` (`ui/ThOrdenavel.tsx`) no lugar do `th`, com `ordenar`, `lerOrdem`, `proximaOrdem` e `textoOrdem` de `ui/ordem.ts` (vazio fica sempre no fim; texto ignora acento). Guarde a escolha com `usePreferencia('<tela>.ordem…', 'coluna:direcao')`. Modelo: `GruposAtivos` em `carteira/abas/Posicoes.tsx`.
- **Botões**: `primario` (a ação principal da tela), `fantasma` (secundário dentro de painel), `icone` (só ícone), `link`.
- **Formulário**: `<form className="form">` com `<label className="campo">Rótulo<input … /></label>` (`campo larga` ocupa a linha inteira), erro em `<p className="form-erro" role="alert">` e botões em `<div className="form-acoes">` (Cancelar + `primario`). Modelo: `features/carteira/ProventoForm.tsx`.
- **Modal**: `<Modal titulo subtitulo onFechar>`; `largo` quando tem tabela.

## Regras que o código não grita
1. **Modo privado**: todo valor em dinheiro precisa da classe `valor`, senão continua legível com o olho fechado. Use `<Valor v={centavos} />` (opções `sinal` e `cor`); em texto de SVG ou célula montada à mão, `className="num valor"`. Percentual e quantidade não são borrados.
2. **Dois temas**: cor só por variável (`var(--ink)`, `--mute`, `--surface`, `--line`, `--pos`, `--neg`, `--primary`…). Variável nova é declarada nos dois blocos `:root` (escuro e `[data-theme='claro']`). Cor fixa em hexadecimal quebra um dos temas.
3. **Cor de série segue a entidade, nunca a posição**: tipo de investimento usa `corTipo` e índices usam `corIndice` (`features/carteira/comum.ts`); caixa × carteira usam `SERIE_CAIXA`/`SERIE_CARTEIRA` (`features/planejamento/graficoCaixa.tsx`). As seis cores `--s1..--s6` foram validadas para daltonismo nos dois temas: não crie a sétima nem reordene. Passou de seis itens, agrupe o resto em "Outros" (ver `abas/Patrimonio.tsx`).
4. **Cor nunca sozinha**: positivo e negativo levam sinal ou ícone (`Variacao`, `<Valor sinal cor />`); gráfico leva legenda.
5. **Aporte e resgate não são despesa nem receita**: aparecem como transferência (classe `transferencia`, com "→ carteira" / "← carteira"), nunca no vermelho de saída.
6. **Números**: `className="num"` (algarismos tabulares) e formatação pelas funções de `domain/money.ts` (`formatarReais`, `formatarCompacto` para eixos, `formatarPct`, `formatarQuantidade`, `nomeMes`, `diaMes`), para o mesmo valor sair igual em todas as telas.
7. **Datas**: string `AAAA-MM-DD`; "hoje" é `hoje()` de `money.ts` (data local). `toISOString()` troca o dia perto da meia-noite.
8. **Preferência de tela** (painel recolhido, filtro, alternância): `usePreferencia('<tela>.<nome>', padrão)`, gravada no navegador como `financas.<chave>`. `Painel` com `id` já lembra se está recolhido, então o `id` precisa ser único.
9. **Acessibilidade que o projeto já segue**: botão só de ícone tem `aria-label`; aba ativa tem `aria-current="page"`; alternância tem `aria-pressed`; cabeçalho de coluna sem texto usa `<span className="sr">`.
10. **Texto de interface** em português, direto, sem ponto final em rótulo.

## Gráficos
SVG próprio em `ui/`: `BarChart` (barras empilhadas; `TabelaBarras` mostra os mesmos dados em tabela), `LineChart` (linhas com tooltip; `Sparkline` para cartões) e `Donut`. Recebem `eixo(v)` (rótulo curto) e `valor(v)` (tooltip completo): passe `formatarCompacto` e `formatarReais`. Compostos prontos da Carteira em `features/carteira/graficos.tsx` (`EvolucaoPatrimonio`, `GraficoRentabilidade`, `ListaBarras`, seletores de período e tipo). Não adicione dependência de gráfico: o projeto escolheu não ter.

Gráfico em painel lado a lado (`.grade-2`, `.grade-lateral`) com vizinho mais alto: passe `preencher` (`BarChart`, `LineChart`, `EvolucaoPatrimonio`, `GraficoRentabilidade`). Ele cresce até a altura do painel, com `altura` como mínimo, em vez de deixar um vazio embaixo.

## CSS novo
- Reaproveite. Se precisar criar, acrescente no fim de `styles.css`, em bloco com comentário de seção (`/* --- Módulo: assunto --- */`): é por esses comentários que o índice se orienta.
- Classes em português, minúsculas, com hífen. Espaçamentos e raios iguais aos da seção vizinha (`var(--raio)`).
- Tabela larga fica dentro de `.scroll`; ajustes de tela pequena vão na seção "Responsivo".
- Depois de mexer em tela, olhe no tema claro e com o modo privado ligado (skill `rodar-app`).
