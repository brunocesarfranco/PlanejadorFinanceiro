# Finanças

Organizador financeiro pessoal: **planejamento mensal** (fluxo de caixa realizado e projetado, contas fixas e previsões de meses e anos) e **carteira de investimentos** (posições, proventos, patrimônio, rentabilidade e rebalanceamento) em um só lugar.

Nasceu para substituir o controle mensal no Notion e está sendo construído como produto multiusuário. Hoje roda localmente; a API definitiva (ASP.NET Core + PostgreSQL) vem depois, com o mesmo contrato HTTP.

![Planejamento mês a mês](docs/img/planejamento-mes.png)

> Todos os prints deste documento usam **dados fictícios** gerados por `npm run demo`. Nenhum dado financeiro real é versionado.

## Sumário

- [Telas](#telas)
- [Como funciona](#como-funciona)
- [Rodar local](#rodar-local)
- [Dados e privacidade (LGPD)](#dados-e-privacidade-lgpd)
- [Stack e estrutura](#stack-e-estrutura)
- [API](#api)
- [Roadmap](#roadmap)

## Telas

### Login

Tela de entrada com a proposta do produto. Por enquanto o login é de **fachada**: qualquer e-mail válido com senha de 6+ caracteres entra, e a sessão fica só em memória na API de desenvolvimento. Ela existe para o front já nascer com o fluxo real (token, 401 devolvendo ao login, "manter conectado"); a autenticação de verdade (login social com Google e Microsoft) entra junto da API .NET.

![Login](docs/img/login.png)

### Planejamento · Mês a mês

O dia a dia do caixa, em ordem de data, com o saldo corrido calculado pelo sistema.

- **Resumo do mês em forma de conta:** Abertura + Entradas − Saídas − Aportes = **Saldo final do mês**.
- **Evolução do saldo** (mensal ou diária) e **saídas por categoria**. Um botão soma a **carteira de investimentos** na mesma barra, em outra cor.
- **Extrato** com três visões: *Por dia*, *Resumo* e *Lista*. Cada dia mostra o **saldo no fim do dia**; dias sem lançamento ficam agrupados em uma linha ("06/12 a 09/12 · sem lançamento previsto"). Só o dia de hoje vem expandido.
- Cada lançamento tem uma bolinha de status: **previsto** (vazia) ou **realizado** (verde). Marcar como realizado atualiza o **saldo em conta** na hora.
- **Saldo em conta** (saldo inicial + tudo que já foi realizado) sempre à vista, com um cartão que flutua ao rolar a página. O botão **Ajustar** confere o saldo com o extrato do banco: a diferença vira um lançamento "Ajuste de saldo".

![Extrato do mês](docs/img/planejamento-extrato.png)

### Planejamento · Previsões

Caixa, carteira e patrimônio previstos mês a mês, para 12 meses, 2, 3 ou 5 anos, com totais por ano. O **caixa é idêntico ao do Mês a mês** (as duas telas usam a mesma base de cálculo). Mostra também o **menor caixa previsto**, para antecipar aperto antes de ele chegar.

![Previsões](docs/img/previsoes.png)

### Planejamento · Contas fixas

Cadastro das contas de todo mês (aluguel, internet, salário, parcelas…) com **dia de vencimento** e **valor**. Elas viram lançamentos previstos automaticamente, e as parcelas têm mês final ("faltam 2 parcelas"). Contas de valor variável (fatura de cartão, luz, água) **não** são contas fixas: ficam como lançamentos comuns, e o valor é informado mês a mês.

![Contas fixas](docs/img/contas-fixas.png)

### Carteira

Dashboard de investimentos organizado em abas:

| Aba | O que mostra |
|---|---|
| **Resumo** | Patrimônio, lucro total, proventos (12 meses), evolução, alocação por classe e últimos proventos |
| **Posições** | Ativos por classe: quantidade, preço médio, preço atual, variação, rentabilidade, % da carteira × meta |
| **Proventos** | Dividendos, JCP e rendimentos por mês e por ativo |
| **Patrimônio** | Valor aplicado × valor de mercado ao longo do tempo |
| **Rentabilidade** | Retorno da carteira contra CDI, IPCA, IBOV e IVVB11, com tabela mês a mês |
| **Análise** | Metas por classe, rebalanceamento e simulador de aporte |
| **Operações** | Histórico de compras e vendas |

Ao passar o mouse sobre um percentual de variação ou rentabilidade, aparece **quanto aquilo representa em reais**.

![Carteira · Resumo](docs/img/carteira-resumo.png)

<details>
<summary>Mais telas da Carteira</summary>

![Carteira · Posições](docs/img/carteira-posicoes.png)

![Carteira · Rentabilidade](docs/img/carteira-rentabilidade.png)

![Carteira · Análise](docs/img/carteira-analise.png)

</details>

### Tema claro e modo privado

Tema escuro (padrão) e claro. O **modo privado** (ícone do olho no topo) borra todos os valores, útil para usar o sistema em público.

| Tema claro | Modo privado |
|---|---|
| ![Tema claro](docs/img/tema-claro.png) | ![Modo privado](docs/img/modo-privado.png) |

## Como funciona

Regras de domínio que o sistema segue (a especificação completa, para quem for mexer no código, está em [`CLAUDE.md`](CLAUDE.md)):

- **Dinheiro** é guardado em **centavos inteiros com sinal**: entrada > 0, saída < 0, vazio = "a definir" (não entra no saldo). Datas são `AAAA-MM-DD`, sempre no fuso local.
- **O saldo nunca é gravado.** É calculado a partir do saldo inicial e dos lançamentos, em ordem de data.
- **Saldo inicial:** na primeira execução a carteira começa vazia. Informe o saldo atual da conta pelo botão **Ajustar**; daí em diante, o saldo em conta evolui conforme você marca lançamentos como realizados, e o **Ajustar** serve para conferir com o banco de tempos em tempos.
- **Aporte não é despesa.** Um lançamento ligado a um investimento tira dinheiro do caixa, mas o patrimônio continua seu: ele aparece em **Aportes**, fora de Entradas e Saídas, e soma na carteira.
- **Contas fixas** geram lançamentos previstos 12 meses à frente. Se já existe um lançamento do mês com o mesmo nome, ele é adotado em vez de duplicado. Lançamentos realizados nunca são alterados.
- **Previsões** vão até 5 anos usando só o que está cadastrado e as contas fixas: nenhum valor é estimado ou inventado. A carteira prevista é o valor de hoje + aportes futuros − resgates, **sem rendimento futuro**.
- **Carteira:** o valor atual de cada ativo vem de cotação × quantidade (B3 e cripto), CDI acumulado (renda fixa pós-fixada) ou valor informado à mão. A rentabilidade no tempo usa retorno ponderado pelo tempo (TWR) diário, com proventos, e bate com o Investidor10 em ~0,1 p.p.
- **Importação do Investidor10:** cole o texto das telas de Lançamentos e Proventos, ou informe o link público da carteira. Itens já existentes são detectados e não duplicam.

## Rodar local

Requer **Node.js 22+**.

```bash
cd web
npm install
npm run dev        # http://localhost:5173
```

Na primeira execução a carteira começa vazia e é gravada em `data/financas.json`, que **não é versionado** (ver abaixo). Entre com qualquer e-mail e uma senha de 6+ caracteres.

### Conhecer com dados de exemplo

Para ver o sistema cheio, sem usar nem arriscar seus dados:

```bash
npm run demo       # gera data/demo.json (carteira 100% fictícia)
npm run dev:demo   # http://localhost:5174, usando só o demo.json
```

O modo demo nunca toca em `data/financas.json`.

### Outros comandos (em `web/`)

| Comando | Para quê |
|---|---|
| `npm test` | Testes do domínio (Vitest) |
| `npm run typecheck` | Checagem de tipos |
| `npm run build` | Build de produção do front |

As cotações vêm do Yahoo Finance (B3) e do CoinGecko (cripto); CDI e IPCA, do Banco Central. Todas são fontes públicas, sem chave, com cache. Sem internet o sistema continua funcionando, só sem cotações.

## Dados e privacidade (LGPD)

Por se tratar de dados financeiros, o repositório foi desenhado para **nunca conter dados de ninguém**:

- A pasta `data/` inteira é ignorada pelo git (exceto o README dela), assim como backups, exportações (`.csv`, `.xlsx`, `.ofx`) e bancos locais. Quem clona começa com a própria carteira vazia, só na própria máquina.
- O histórico do git foi auditado: nenhum arquivo de dados jamais foi commitado.
- Os testes e os prints usam apenas dados fictícios.
- O servidor de desenvolvimento escuta só em `localhost`, e a integração com o Investidor10 só aceita links do domínio `investidor10.com.br`.

**Faça backup de `data/` por fora** (repositório privado ou pasta sincronizada): é o único lugar onde seus dados existem.

Para publicar o sistema na internet, ainda serão necessários: API com autenticação real, separação de dados por usuário, política de privacidade e consentimento, e exportação/exclusão de conta. Veja o [roadmap](#roadmap).

## Stack e estrutura

- **Front:** React 19 + Vite + TypeScript, Zod para validação e Vitest para testes. Sem framework de UI e sem lib de gráficos: o CSS é próprio e os gráficos são SVG feitos à mão.
- **API de desenvolvimento:** plugin do Vite (`web/dev-api/`) que serve `/api/*` e grava em `data/financas.json`. Só existe em `npm run dev`.
- **API definitiva (futuro):** ASP.NET Core Minimal API + EF Core + PostgreSQL, com o mesmo contrato HTTP.

```
data/                  dados locais (fora do git)
docs/img/              prints deste README
web/
  dev-api/             API de desenvolvimento (plugin do Vite)
  scripts/             gerador de dados de exemplo
  src/
    domain/            regras de negócio puras + testes (saldo, contas fixas,
                       projeção, investimentos, rentabilidade, importação)
    data/              repositório HTTP (fronteira de dados do app)
    features/          auth, shell, planejamento, carteira
    ui/                componentes sem regra de negócio (cards, modal, gráficos)
```

O schema Zod em `web/src/domain/schema.ts` é a especificação única de dados: é usado pelo front e pela API de desenvolvimento, e servirá de base para os DTOs do .NET.

## API

Contrato HTTP único entre o front e a API (hoje a de desenvolvimento, depois a .NET). Todas as rotas, exceto o login, exigem `Authorization: Bearer <token>`.

| Grupo | Rotas |
|---|---|
| Autenticação | `POST /api/auth/login` · `GET /api/auth/me` · `POST /api/auth/logout` |
| Carteira | `GET /api/carteira` |
| Lançamentos | `POST/PUT/DELETE /api/lancamentos[/:id]` |
| Contas fixas | `POST/PUT/DELETE /api/recorrencias[/:id]` · `POST /api/recorrencias/gerar` |
| Investimentos | `POST/PUT/DELETE /api/investimentos[/:id]` · `/api/operacoes` · `/api/proventos` · `PUT /api/metas` |
| Importação | `POST /api/importacao` · `GET /api/integracoes/investidor10/proventos` |
| Mercado | `GET /api/mercado/cotacoes` · `/historico` · `/cdi` |

Detalhes, formatos e regras de cada rota estão em [`CLAUDE.md`](CLAUDE.md).

## Roadmap

- [x] Planejamento mensal com saldo corrido, categorias e gráficos
- [x] Carteira de investimentos: posições, proventos, patrimônio, rentabilidade, metas e importação
- [x] Contas fixas, previsões de meses e anos e separação de aportes
- [ ] Cartões de crédito (faturas e parcelamentos)
- [ ] API .NET + PostgreSQL + login com Google e Microsoft
- [ ] Publicação com serviços gratuitos (front e API na mesma origem)
- [ ] Multiusuário: cada pessoa com as suas carteiras
