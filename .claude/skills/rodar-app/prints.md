# Prints do README (`docs/img/`)

O README e os prints são públicos: capture sempre no modo demo (porta 5174), nunca na 5173.

| Arquivo | Tela | Enquadramento |
|---|---|---|
| `login.png` | tela de login (sem sessão) | 1440×900 |
| `planejamento-mes.png` | `#/planejamento/mes`, topo da página | 1440×900 |
| `planejamento-extrato.png` | painel "Lançamentos" (o extrato) da mesma tela | recorte só do painel (~1376 de largura) |
| `previsoes.png` | `#/planejamento/previsoes` | página inteira, 1440 de largura |
| `contas-fixas.png` | `#/planejamento/contas-fixas` | 1440×900 |
| `carteira-resumo.png` | `#/carteira/resumo` | página inteira, 1440 de largura |
| `carteira-posicoes.png` | `#/carteira/posicoes` | página inteira, 1440 de largura |
| `carteira-rentabilidade.png` | `#/carteira/rentabilidade` | página inteira, 1440 de largura |
| `carteira-analise.png` | `#/carteira/analise` | página inteira, 1440 de largura |
| `tema-claro.png` | `#/planejamento/mes` no tema claro | 1440×900 |
| `modo-privado.png` | `#/planejamento/mes` no tema escuro com o modo privado ligado | 1440×900 |

## Passo a passo
1. `npm --prefix web run demo` e depois `npm --prefix web run dev:demo`. O demo usa datas relativas a hoje: ao regenerar, refaça juntos todos os prints do Planejamento, para o mês bater entre eles.
2. Entre com `demo@exemplo.com` (o nome exibido no topo vira "Demo").
3. Tema escuro e modo privado desligado, exceto nos dois prints que mostram esses estados. Volte ao padrão depois.
4. Na Carteira, espere as cotações e o histórico carregarem (sem spinner na tela).
5. Mantenha os nomes dos arquivos: o `README.md` aponta para eles. Print de tela nova entra também na seção "Telas" do README.
6. Capture com `node .claude/scripts/tela.mjs` (já entra como `demo@exemplo.com`), salvando direto em `docs/img/`:
   ```bash
   T=.claude/scripts/tela.mjs
   node $T login --saida docs/img/login.png
   node $T planejamento/mes --saida docs/img/planejamento-mes.png
   node $T planejamento/mes --so "#plan-lancamentos, .painel:has(.faixa-hoje)" --saida docs/img/planejamento-extrato.png
   node $T planejamento/previsoes --inteira --saida docs/img/previsoes.png
   node $T planejamento/contas-fixas --saida docs/img/contas-fixas.png
   node $T carteira/resumo --inteira --saida docs/img/carteira-resumo.png     # idem posicoes, rentabilidade, analise
   node $T planejamento/mes --tema claro --saida docs/img/tema-claro.png
   node $T planejamento/mes --privado --saida docs/img/modo-privado.png
   ```
   Confira o recorte do extrato abrindo a imagem: se o seletor não pegar o painel "Lançamentos", ajuste-o.
