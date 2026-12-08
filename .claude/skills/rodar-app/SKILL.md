---
name: rodar-app
description: Como subir, abrir e conferir este app com segurança. Cobre o modo demo na porta 5174 com dados fictícios, login de fachada, rotas por hash, a verificação curta (typecheck + testes) e os prints do README. Use sempre que for rodar, iniciar, abrir, testar na tela, validar uma mudança, tirar print ou afirmar que algo está funcionando, e antes de usar npm run dev.
---

# Rodar e conferir

Comandos partem da raiz do repositório.

## Confira sempre no modo demo
`npm run dev` (porta 5173) usa `data/financas.json`: são as finanças reais do usuário, e qualquer clique de teste grava nelas. Para conferir uma mudança use o demo, que lê e grava só `data/demo.json`:

```bash
npm --prefix web run demo        # regenera data/demo.json com datas relativas a hoje
npm --prefix web run dev:demo    # http://localhost:5174 (deixe em segundo plano)
```

- Os dois servidores convivem: não pare o 5173 do usuário. Se a 5174 estiver ocupada o Vite escolhe outra porta: leia a URL na saída.
- `npm run demo` apaga o que foi editado no demo. Rode quando o demo ficou velho (virou o mês) ou quando `web/scripts/gerar-demo.ts` mudou.
- Porta 5173 só se o usuário pedir para olhar os dados reais, e sem gravar nada.

## Entrar e navegar
- Login de fachada: qualquer e-mail válido + senha de 6 caracteres ou mais (ex.: `demo@exemplo.com` / `123456`). As sessões ficam na memória do Vite: reiniciar o servidor desloga.
- Rotas por hash: `#/planejamento/<aba>` e `#/carteira/<aba>`; a lista está em "Estrutura" no `CLAUDE.md`.
- Tema e modo privado: botões no topo (sol/lua e olho). Ficam em `localStorage` (`financas.tema`, `financas.privado`), assim como as demais preferências `financas.*`.
- A Carteira busca cotações na internet (Yahoo Finance, CoinGecko, Banco Central). Sem rede ela usa o valor aplicado e avisa no topo. Espere "Calculando com o histórico de preços…" sumir antes de conferir rentabilidade ou tirar print.
- A API (`/api/*`) só existe no servidor de desenvolvimento do Vite. `vite preview` e o build não têm API.

## Conferência antes de dizer que terminou
```bash
node .claude/scripts/checar.mjs            # typecheck + testes: duas linhas se passou, só as falhas se quebrou
node .claude/scripts/checar.mjs projecao   # typecheck + só os testes de um módulo
```
Prefira isso a `npm test` e `npm run typecheck`: é o mesmo resultado com uma fração da saída.

- Mudou tela: abra a rota no demo e olhe também no tema claro e com o modo privado ligado (valor sem a classe `valor` aparece nítido).
- Mudou regra de cálculo: confira o número em duas telas que o mostram (ex.: caixa em Mês a mês × Previsões, que precisam bater).
- Vai fazer commit: `node .claude/scripts/privacidade.mjs` (dado real em arquivo publicável).
- Não conseguiu abrir o navegador nesta sessão? Diga que a tela não foi conferida em vez de presumir.

## Ver a tela sem navegador na sessão
`node .claude/scripts/tela.mjs <rota>` abre o Edge ou o Chrome do sistema sem janela, já logado no demo, e salva um print (o cabeçalho do script lista as opções):

```bash
node .claude/scripts/tela.mjs carteira/posicoes                                   # print 1440×900
node .claude/scripts/tela.mjs carteira/resumo --inteira --escala 0.5              # página inteira, imagem menor
node .claude/scripts/tela.mjs carteira/resumo --so ".grade-2" --tema claro        # só um elemento, tema claro
node .claude/scripts/tela.mjs planejamento/mes --privado --largura 390            # celular, modo privado
node .claude/scripts/tela.mjs carteira/posicoes --sem-print --clicar "th button" --js "document.title"
```

- Ações na ordem dada: `--clicar`, `--passar` (mouse em cima), `--esperar <ms>`, `--js <expressão>` (imprime o resultado em JSON).
- Dúvida de número, texto ou medida: use `--sem-print --js`, que custa muito menos contexto do que ler uma imagem.
- Mudou layout: rode as rotas em 1440, 1024, 768 e 390 de largura e procure rolagem horizontal da página (`document.documentElement.scrollWidth > clientWidth`) e espaço vazio no fim dos cartões.
- Recusa a porta 5173 (dados reais) sem `--reais`.

## Prints do README
Só quando for refazer os prints: leia [prints.md](prints.md).
