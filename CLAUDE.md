# Financas (nome provisório)

Organizador financeiro pessoal. Substitui o controle mensal no Notion. Produto **multiusuário** a ser publicado; hoje roda só local.

## Stack
- `web/`: React 19 + Vite + TypeScript, Zod, Vitest. Sem framework de UI; CSS em `src/styles.css`.
- `web/dev-api/`: plugin do Vite que serve `/api/*` e grava em `data/financas.json`. Só existe em `npm run dev`.
- `api/` (futuro): ASP.NET Core Minimal API + EF Core + PostgreSQL, **mesmo contrato HTTP** da dev-api. Auth entra junto.
- `data/`: dados pessoais, fora do git.

## Comandos (em `web/`)
- `npm run dev`: app em http://localhost:5173
- `npm run demo` + `npm run dev:demo`: dados 100% fictícios em `data/demo.json` (app em http://localhost:5174); nunca toca em `financas.json`. Os prints do README (`docs/img/`) saem dele: nunca usar dados reais em prints, testes ou docs
- `npm test`: testes do domínio
- `npm run typecheck`
- `npm run importar -- --force`: regera `data/financas.json` a partir do Notion (apaga edições feitas no app)

## Regras de domínio
- Valores em **centavos inteiros com sinal** (`valorCentavos`): entrada > 0, saída < 0, `null` = a definir (não afeta saldo).
- Datas `YYYY-MM-DD` como string; nunca `toISOString()` para "hoje" (usar data local).
- **Saldo nunca é persistido**: calculado em `src/domain/saldo.ts` a partir de `saldoInicial` + lançamentos ordenados por data (empate mantém ordem do array).
- Investimento: lançamento com `investimentoId` e valor negativo sai do caixa e soma em `saldoBaseCentavos` do investimento.
- **Aporte/resgate não é receita nem despesa** (`ehInvestimento`: `investimentoId` ou categoria investimento): fica fora de `entradas`/`saidas` e vai em `aportes` (Mes e Dia); resultado do mês = entradas + saídas; fechamento = abertura + resultado + aportes. Na tela aparece na cor da carteira com "→ carteira", nunca como despesa. Gráficos de saldo têm botão para empilhar a carteira sobre o saldo em conta (preferência `grafico.comCarteira`).
- Contas fixas com a mesma fonte (ex.: dois pagamentos "Salário Empresa") são casadas com avulsos pelo valor igual e depois pelo dia mais próximo; cada avulso cobre uma conta só.
- `status`: `previsto` | `realizado`.
- **Saldo em conta** (`saldoEmConta`): saldo inicial + todos os realizados (inclusive data futura paga antes). Divergência com o banco é corrigida com um lançamento realizado "Ajuste de saldo" (botão Ajustar), nunca mexendo no `saldoInicial`.
- **Contas fixas** (`carteira.recorrencias`, `src/domain/recorrencias.ts`): dia de vencimento + valor **obrigatório** (conta de valor variável, como fatura/energia/água, não é conta fixa: fica como lançamento comum) + `inicio`/`fim` (AAAA-MM; `fim` = parcelas). Geram lançamentos previstos com `recorrenciaId` do mês atual até 12 meses à frente. Sem lançamento ligado no mês, adota o avulso de mesma fonte (sem acento/caixa) antes de criar. Salvar a conta padroniza os previstos ligados (data, fonte, categoria, valor); realizados nunca mudam. Excluir pode apagar os previstos futuros ou só desligá-los (`?manterLancamentos=1`). Dia > fim do mês = último dia.
- **Previsões** (`src/domain/projecao.ts`, só cálculo, nada é gravado): `mesesComProjecao` é a **base única** de Mês a mês e Previsões (caixa idêntico nas duas): lançamentos + contas fixas projetadas (`proj:*`) nos meses além dos 12 já gerados, até 5 anos. Nunca estimar valor de lançamento "a definir". Carteira prevista = valor atual (`resumirCarteira`) + aportes − resgates futuros (lançamento com `investimentoId` ou categoria investimento), sem rendimento; patrimônio = caixa + carteira. Editar um lançamento projetado cria o lançamento real.
- Investimento tem `tipo` (renda_fixa, fiis, acoes, etfs, cripto, outros; ausente = renda_fixa) e `valorAtualCentavos` opcional (valor de mercado informado à mão). Sem ele, atual = aplicado e não há rentabilidade. Cálculo em `src/domain/investimentos.ts`.
- **Operações** (`carteira.operacoes`): compra/venda de ativo com `valorCentavos` (total, positivo) e `quantidade` opcional. Não afetam o caixa do Planejamento. Com quantidade: preço médio, venda baixa o custo proporcionalmente. Sem quantidade (renda fixa): venda abate do aplicado até zero (excedente = rendimento). Aportes planejados continuam como lançamentos com `investimentoId`. `taxasCentavos` da compra entra no custo (preço médio), como no Investidor10.
- Valor atual (prioridade): cotação × quantidade (tipos cotados; código = nome do ativo) → CDI acumulado se `percentualCdi` (renda fixa sem quantidade) → `valorAtualCentavos` manual → aplicado.
- **Proventos** (`carteira.proventos`): dividendo/jcp/rendimento/amortizacao/outros, `data` = pagamento, `dataCom` opcional, `valorCentavos` líquido positivo. Não afetam o caixa do Planejamento. Lucro total = ganho de capital + proventos; rentabilidade total = lucro total ÷ aplicado (retorno simples, não TWR).
- **Metas** (`carteira.metas`): % alvo por tipo de investimento, usadas na aba Análise (rebalanceamento e simulador de aporte).
- **Rentabilidade no tempo** (`src/domain/rentabilidade.ts`): TWR diário com proventos (mesmo critério do Investidor10; confere em ~0,1 p.p.). Simula cada ativo dia a dia: cotados = quantidade × fechamento histórico; % do CDI = saldo corrigido; demais = custo. Aportes entram no início do dia, resgates no fim. O último dia usa o valor atual do resumo. Dá também patrimônio mensal (aplicado × mercado), tabela mês a mês e índices (CDI, IPCA, IBOV, IVVB11).
- Provento tem `valorCentavos` líquido e `valorBrutoCentavos` opcional (JCP com IR).
- Importação do Investidor10: texto colado das telas (Lançamentos/Proventos) lido em `src/domain/importacao.ts`; duplicados detectados como multiconjunto (ativo+data+tipo+valor).
- Schema único em `src/domain/schema.ts` (tipos via `z.infer`), usado pelo front e pela dev-api. É a especificação para os DTOs do .NET.

## Contrato da API
Todas as rotas, exceto login, exigem `Authorization: Bearer <token>`; 401 devolve o usuário ao login.
- `POST /api/auth/login` ({email, senha}) → `Sessao` ({token, usuario}). Na dev-api aceita qualquer e-mail + senha 6+ e guarda sessões em memória (reiniciar o Vite desloga).
- `GET /api/auth/me` → `Usuario` · `POST /api/auth/logout` → 204
- `GET /api/carteira` → `Carteira`
- `POST /api/lancamentos` (NovoLancamento) → `Lancamento` (201)
- `PUT /api/lancamentos/:id` (NovoLancamento) → `Lancamento`
- `DELETE /api/lancamentos/:id` → 204
- `POST /api/recorrencias` (NovaRecorrencia) → `Recorrencia` (201) · `PUT /api/recorrencias/:id` → `Recorrencia`: ambos já aplicam a conta nos lançamentos do mês atual em diante
- `DELETE /api/recorrencias/:id[?manterLancamentos=1]` → 204 (apaga os previstos dela do mês atual em diante, ou só desliga com `manterLancamentos`; o resto fica, desligado) · `POST /api/recorrencias/gerar` → contagens (completa meses faltantes até o horizonte, sem alterar os existentes)
- `POST /api/investimentos` (NovoInvestimento) → `Investimento` (201) · `PUT /api/investimentos/:id` → `Investimento`
- `DELETE /api/investimentos/:id` → 204 (apaga as operações do ativo junto), ou 409 se houver lançamentos ligados
- `POST /api/operacoes` (NovaOperacao) → `Operacao` (201) · `PUT /api/operacoes/:id` → `Operacao` · `DELETE /api/operacoes/:id` → 204
- `GET /api/mercado/cotacoes?b3=ITUB3,MXRF11&cripto=BTC[&atualizar=1]` → `Cotacoes` (preço em reais). Fontes públicas sem chave: Yahoo Finance (B3), CoinGecko (cripto). Cache de 15/5 min; `atualizar` ignora o cache.
- `POST /api/proventos` (NovoProvento) → `Provento` (201) · `PUT /api/proventos/:id` · `DELETE /api/proventos/:id` → 204
- `PUT /api/metas` (Metas) → `Metas`
- `POST /api/importacao` (Importacao) → contagens (201). Tudo ou nada; investimentos novos usam `chave` (`novo:NOME`) que operações/proventos referenciam como `investimentoId`.
- `GET /api/mercado/historico?b3=&cripto=&indices=IBOV,IVVB11,IPCA&desde=AAAA-MM-DD` → `Historico` (fechamentos diários em reais; cripto = par em USD × câmbio; IPCA = BCB SGS 433). Cache de 6 h.
- `GET /api/integracoes/investidor10/proventos?link=<link público>` → `ProventoLido[]` (somente leitura, via a API JSON que a página pública usa; não oficial). O front compara com o que já existe e envia por `POST /api/importacao`.
- `GET /api/mercado/cdi?desde=AAAA-MM-DD` → `SerieCdi` (BCB SGS série 12, % ao dia). Cache de 6 h.
Multiusuário (futuro): cada usuário terá suas carteiras; rotas ganham escopo de carteira, o domínio não muda.

## Estrutura
- `src/domain/`: schema, dinheiro (`money.ts`), cálculo (`saldo.ts`) + testes. Funções puras.
- `src/data/repository.ts`: interface `FinanceRepository` + implementação HTTP (`VITE_API_URL`, padrão `/api`).
- `src/features/`: `auth/` (login), `shell/` (topbar + menu de módulos), `planejamento/` (fluxo mensal), `carteira/` (dashboard de investimentos). Rotas por hash: `#/planejamento/<aba>` (mes[/AAAA-MM], previsoes, contas-fixas), `#/carteira/<aba>` (resumo, posicoes, proventos, patrimonio, rentabilidade, analise, operacoes; uma por arquivo em `carteira/abas/`, recebendo `CtxCarteira` de `comum.ts`).
- `src/ui/`: componentes sem regra de negócio: ícones, cards/KPIs, modal, gráficos SVG próprios (`BarChart`, `Donut`; sem lib de gráficos).
- Visual: tema escuro padrão + claro (`data-theme`), modo privado (classe `.valor` borra valores). Cores de série `--s1..--s6` em `styles.css` vêm de paleta validada para daltonismo; cor segue o tipo de investimento, nunca a posição.
- `scripts/importar-notion.ts`: importação única do histórico do Notion. Contém dados pessoais: **fora do git**.

## Ferramentas do Claude (`.claude/`)
Existem para gastar menos contexto. Comandos a partir da raiz do repositório.
- **Não leia inteiro**: `data/*.json` (dados reais, 50 a 110 KB cada), `web/package-lock.json` e `web/src/styles.css`. Use os mapas gerados do código: `node .claude/scripts/mapa.mjs dominio [módulo…|schema]`, `… ui`, `… css [termo]`, `… dados`.
- **Conferir**: `node .claude/scripts/checar.mjs [filtro]` (typecheck + testes com saída curta) no lugar de `npm test` e `npm run typecheck`; antes de commit, `node .claude/scripts/privacidade.mjs` (dado real em arquivo publicável).
- **Na tela**: sempre `npm run dev:demo` (5174); a 5173 grava nos dados reais. Print ou medida sem navegador na sessão: `node .claude/scripts/tela.mjs <rota> [--inteira|--so <seletor>|--js <expr>]`.
- **Skills** (`.claude/skills/`): `nova-funcionalidade`, `ui-padroes`, `dominio`, `rodar-app`, `dados`. **Agents** (`.claude/agents/`): `construtor` (executa o que já está decidido) e `revisor` (parecer antes de commit), ambos em modelo mais barato.

## Roadmap
1. ✅ Setup, domínio, dev-api, importação, tela do mês com CRUD
1b. ✅ Layout executivo, login (fachada), módulos Planejamento e Carteira
2. Validar dados importados; testar inserção
3. Recorrências (✅ contas fixas) e projeção
4. Investimentos (tela própria) e cartões (faturas)
5. Painel com gráficos (saldo fim de mês, investido)
6. API .NET + auth + deploy
