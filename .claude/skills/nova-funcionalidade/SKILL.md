---
name: nova-funcionalidade
description: Receita de ponta a ponta para adicionar ou alterar dado, rota da API, formulário, tela ou aba neste projeto (schema Zod → dev-api → repositório → tela → documentação → demo → testes), com o arquivo exato de cada passo. Use sempre que o pedido criar ou mudar uma entidade, um campo gravado, um endpoint, um CRUD ou uma aba da Carteira ou do Planejamento (por exemplo cartões, faturas ou um painel novo), antes de sair abrindo arquivos para descobrir o padrão.
---

# Nova funcionalidade (fatia completa)

Uma funcionalidade aqui atravessa sempre os mesmos arquivos, na mesma ordem. Siga a ordem: os tipos nascem do schema, então o typecheck aponta sozinho o que falta no passo seguinte.

Comandos partem da raiz do repositório. Antes de abrir arquivo, veja o que já existe:
- `node .claude/scripts/mapa.mjs dominio schema`: formato de todas as entidades em ~25 linhas.
- `node .claude/scripts/mapa.mjs ui`: componentes e ícones prontos.

Pule o que não se aplica: aba sem dado novo começa no passo 4; cálculo sem tela é passo 1 (se precisar) + skill `dominio`.

## 1. Schema: `web/src/domain/schema.ts`
- Par `novoXSchema` (entrada da API, sem id) e `xSchema = novoXSchema.extend({ id: z.string().min(1) })`. Se a entrada tem `.refine`, o par usa `novoXSchema.innerType().extend(...)` (ver recorrência).
- Reuse os tijolos do topo do arquivo: `data` (AAAA-MM-DD), `mes` (AAAA-MM), `centavos` (inteiro). Dinheiro é sempre centavos inteiros; data é string.
- Mensagens de validação em português e prontas para o usuário: o formulário mostra `issue.message` e a API devolve `campo: mensagem`.
- Enum novo: lista `as const` + `nomeX: Record<…, string>` com os rótulos de tela (como `categorias`/`nomeCategoria`).
- Coleção nova na carteira entra em `carteiraSchema` com `.default([])`; campo novo em entidade existente, com `.optional()` ou `.default(...)`. Sem isso o arquivo de dados que já existe deixa de validar e o app não abre.
- Tipos no fim do arquivo, com `z.infer`. Nunca declare o tipo à mão.
- Vai renomear, remover ou converter algo já gravado? Pare e use a skill `dados` (cópia de segurança + migração).

## 2. API de desenvolvimento: `web/dev-api/plugin.ts`
O contrato HTTP é o mesmo da futura API .NET: mantenha as rotas REST no molde das existentes. Para um CRUD, copie o bloco `// --- Proventos ---`:
- `const idX = url.match(/^\/coisas\/([^/]+)$/)?.[1];`
- POST `/coisas`: `novoXSchema.parse(await corpo(req))` + `id: randomUUID()`, responde 201 com o objeto.
- PUT `/coisas/:id`: preserva o id; não achou, `enviar(res, 404, 'X não encontrado')`. DELETE responde 204.
- Toda gravação passa por `alterar((c) => …)`: é a fila que serializa ler-modificar-gravar, e a função altera `c` no lugar. Ler e gravar por fora perde gravações concorrentes.
- Erro é texto puro em português (o front mostra `r.text()` no aviso do topo). `ZodError` já vira 400 no `catch`.
- Regra de negócio não mora aqui: vai para `src/domain/` como função pura que recebe a carteira (ex.: `aplicarRecorrencia(c, r, mesAtual, randomUUID)`) e o plugin só chama. É esse código que será portado para o .NET.
- Referência a outra entidade: valide que existe (ver `validarAtivo`) e decida o que acontece ao excluir o pai (hoje: excluir investimento apaga operações e proventos, e devolve 409 se houver lançamentos ligados).
- Rotas novas ficam depois do bloco de autenticação. Fonte externa (cotações etc.) vai em arquivo próprio de `dev-api/`, com cache.

## 3. Repositório: `web/src/data/repository.ts`
- Método na interface `FinanceRepository` e na implementação `repo`, validando a resposta com o schema:
  `criarX: async (novo) => xSchema.parse(await http('/coisas', json('POST', novo)))`.
  Use `id()` nos caminhos (codifica) e `void (await http(…, { method: 'DELETE' }))` na exclusão.
- As telas só falam com `repo`: nada de `fetch` em componente.

## 4. Tela
O visual está na skill `ui-padroes`. A estrutura:
- **Formulário** em `features/<módulo>/XForm.tsx` (modelo: `carteira/ProventoForm.tsx`): estado em texto; converte com `lerValor`/`lerQuantidade` de `domain/money.ts` (vazio = `null`, inválido = `NaN`); valida com `novoXSchema.safeParse`; props `inicial`, `onSalvar(dados)`, `onCancelar()`. É mostrado dentro de `<Modal>`.
- **Salvar e excluir**: `const ok = await executar(() => repo.criarX(d)); if (ok) fechar();`. O `executar` vem do `App`: chama a API, recarrega a carteira e mostra o erro no topo. Não guarde cópia local da carteira. Exclusão pede `confirm(...)` com o nome do item. No Planejamento, `executar` aceita um 2º argumento otimista (ver `PlanejamentoView`).
- **Aba na Carteira**: (a) item em `abas` de `features/carteira/comum.ts` (id, nome, ícone); (b) arquivo `features/carteira/abas/<Nome>.tsx` com `export function Nome(ctx: CtxCarteira)`; (c) registro em `componentes` de `CarteiraView.tsx` (o typecheck falha se faltar). Dado calculado ou ação nova para as abas entra no tipo `CtxCarteira` e é montado em `CarteiraView`. A rota `#/carteira/<id>` passa a existir sozinha.
- **Aba no Planejamento**: (a) tipo `AbaPlanejamento` e lista `abas` em `features/planejamento/AbasPlanejamento.tsx` (o ícone é uma união de nomes: amplie); (b) a view nova renderiza `<div className="pagina">`, `<header className="pagina-topo">` e `<AbasPlanejamento atual="…" />`; (c) ramo novo no JSX de `App.tsx`.
- **Ícone novo**: mais um `path` de traço 24×24 em `ui/icons.tsx`.

## 5. Documentação (faz parte da entrega)
O `CLAUDE.md` é a especificação que a API .NET vai seguir; rota sem registro lá é rota que não será portada.
- `CLAUDE.md`: linha em "Contrato da API" (método, caminho, tipos, códigos de resposta); regra nova em "Regras de domínio"; aba nova na lista de rotas de "Estrutura".
- `README.md`: tabela "API" e, se o usuário enxerga a mudança, "Telas" e "Roadmap".

## 6. Demo e testes
- `web/scripts/gerar-demo.ts`: inclua exemplos fictícios do dado novo e rode `npm --prefix web run demo`. Sem isso a tela nova nasce vazia no modo demo, que é onde se confere e se tira print.
- Regra de cálculo nova ganha teste em `src/domain/<módulo>.test.ts` (skill `dominio`).
- Confira com `node .claude/scripts/checar.mjs` e na tela pelo modo demo (skill `rodar-app`).
