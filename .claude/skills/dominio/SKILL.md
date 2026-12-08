---
name: dominio
description: Mapa e convenções das regras de negócio em web/src/domain (saldo, contas fixas, projeção, investimentos, rentabilidade, importação, dinheiro) e de seus testes Vitest. Use sempre que for achar, usar, corrigir ou criar um cálculo ou regra, escrever ou consertar teste, ou investigar número errado na tela (saldo, previsão, rentabilidade, proventos), antes de abrir os arquivos do domínio para procurar.
---

# Domínio

As regras em si estão no `CLAUDE.md`, que já está no contexto. Aqui está onde cada coisa mora e como mexer sem quebrar as garantias.

## Ache antes de abrir
Da raiz do repositório:

```bash
node .claude/scripts/mapa.mjs dominio saldo projecao   # assinaturas + comentário de cada função
node .claude/scripts/mapa.mjs dominio schema           # formato de todas as entidades (~25 linhas)
```

Peça só o módulo do assunto e abra o arquivo apenas para alterar a função.

| Assunto | Módulo |
|---|---|
| saldo corrido, meses, dias, saldo em conta, aporte × despesa (`ehInvestimento`) | `saldo` |
| contas fixas: gerar, aplicar, remover, casar com lançamento avulso | `recorrencias` |
| previsões até 5 anos, base única (`mesesComProjecao`), carteira prevista | `projecao` |
| posição, preço médio, valor atual, proventos, metas, simulador de aporte | `investimentos` |
| TWR diário, índices (CDI, IPCA, IBOV, IVVB11), patrimônio mensal | `rentabilidade` |
| texto colado do Investidor10, detecção de duplicados | `importacao` |
| formatar e ler dinheiro, quantidade e datas | `money` |

## Garantias a preservar
- **Função pura**: sem rede, sem armazenamento, sem relógio. A data de referência (`ref`, `hoje`, `mesAtual`) e o gerador de id (`novoId`) chegam por parâmetro; só `money.hoje()` lê o relógio, e quem a chama é a tela ou a API. É isso que permite testar com datas fixas e portar para o .NET.
- **Centavos inteiros**: some inteiros. Quando houver divisão ou percentual, volte para centavos com `Math.round` uma vez, no fim. Reais com casas decimais só existem na formatação.
- **Saldo nunca é gravado**: se a tela precisa de um total, ele sai de uma função daqui, não de um campo novo no JSON.
- **Uma base, várias telas**: Mês a mês e Previsões usam `mesesComProjecao`. Recalcular por fora cria dois números para a mesma coisa.
- **Valor "a definir" (`null`) nunca é estimado** e não entra em saldo.
- **Funções que alteram a carteira** (`aplicarRecorrencia`, `gerarRecorrencias`, `removerRecorrencia`) mudam `c` no lugar e são chamadas dentro de `alterar(...)` na dev-api.
- Tipos de entidade vêm de `schema.ts` (`z.infer`); tipos de resultado (`Mes`, `Posicao`, `Desempenho`…) ficam no módulo que os calcula.
- Mudou uma regra? Atualize o item correspondente em "Regras de domínio" do `CLAUDE.md`.

## Testes
- Arquivo ao lado do módulo: `src/domain/<módulo>.test.ts`, Vitest (`describe`/`it`/`expect`), nomes em português descrevendo a regra ("valor a definir não altera saldo").
- Monte os dados com pequenas fábricas no topo do arquivo (`l(data, valor, extra)`, `carteira(lancamentos)`, `rec(extra)`): reaproveite as que já existem no arquivo.
- **Dados sempre fictícios**: valores redondos e nomes genéricos ou do demo ("Aluguel", "Salário Empresa", "CDB Banco Exemplo"). Teste vai para o git; número, banco, empresa ou ativo copiado de `data/financas*.json` é vazamento de dado pessoal. Confira com `node .claude/scripts/privacidade.mjs`.
- Datas fixas no teste (`'2026-12-05'`), nunca `hoje()`: teste que depende do dia quebra sozinho no mês seguinte.
- Bug corrigido ganha um teste que falhava antes da correção.
- Rode só o que mexeu: `node .claude/scripts/checar.mjs saldo` faz typecheck + testes cujo arquivo contém "saldo". Sem argumento roda tudo. A saída é curta de propósito: passou, duas linhas; quebrou, `arquivo:linha` e a mensagem.
