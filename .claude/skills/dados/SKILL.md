---
name: dados
description: Como consultar, migrar e proteger os arquivos de data/ (financas.json com dados financeiros reais, cópias .antes-* e demo.json) sem despejá-los no contexto nem no git. Use sempre que a tarefa envolver olhar os dados reais, depurar um número "no meu arquivo", validar importação, mudar formato já gravado, escrever script de migração, rodar npm run importar ou preparar commit e publicação, e antes de qualquer cat ou Read em data/*.json.
---

# Dados locais (`data/`)

`data/financas.json` é a vida financeira real do usuário e o único lugar onde ela existe (fica fora do git de propósito). Três cuidados: não carregar no contexto, não perder, não vazar.

Comandos partem da raiz do repositório.

## 1. Não carregue o arquivo
Cada JSON tem de 50 a 110 KB (15 a 35 mil tokens) de dado pessoal. Não use `Read` nem `cat` neles.
- Visão geral, sem valores nem nomes: `node .claude/scripts/mapa.mjs dados` (contagens, período, categorias, cópias de segurança).
- Formato de cada entidade: `node .claude/scripts/mapa.mjs dominio schema`.
- Pergunta específica: um `node -e` que filtra e imprime só os campos da dúvida, em poucas linhas:
  ```bash
  node -e "const c=JSON.parse(require('fs').readFileSync('data/demo.json','utf8')); console.table(c.lancamentos.filter(l=>l.data.startsWith('2027-01')&&l.categoria==='moradia').map(({data,fonte,valorCentavos,status})=>({data,fonte,valorCentavos,status})))"
  ```
  No Git Bash do Windows, caminho escrito dentro do código precisa ser relativo ou `C:/…` (o formato `/c/…` só é convertido em argumentos).
- Se o problema se reproduz em `data/demo.json`, trabalhe nele: é fictício e tem o mesmo formato.

## 2. Não perca
- Antes de qualquer script que regrave `financas.json`, copie para `data/financas.antes-<mudança>.json` (ex.: `financas.antes-cartoes.json`). É a convenção que já existe na pasta, e o `.gitignore` cobre.
- Migração: script em `web/scripts/`, rodado com `npx tsx` a partir de `web/`, que lê, transforma e grava passando por `carteiraSchema.parse` (modelo: `gerar-demo.ts`). Se tiver dado pessoal embutido, o nome termina em `.local.ts`, que o git ignora. Rode primeiro em uma cópia e compare as contagens com `mapa.mjs dados`.
- A dev-api valida o arquivo com `carteiraSchema` a cada leitura: formato incompatível significa app que não abre. Por isso coleção ou campo novo entra com `.default()`/`.optional()` (skill `nova-funcionalidade`), e só mudança que quebra o formato pede migração.
- `npm run importar -- --force` recria `financas.json` a partir do Notion e apaga tudo que foi editado no app. Só com pedido explícito do usuário, e com cópia antes.
- Diferença de saldo com o banco se resolve no app (botão Ajustar, que cria o lançamento "Ajuste de saldo"), nunca editando `saldoInicial` no arquivo.

## 3. Não vaze
- Nada de `data/` em commit, teste, documentação, print, comentário, mensagem de commit ou exemplo de código. Exemplos usam os nomes do demo ("Salário Empresa", "Aluguel", "CDB Banco Exemplo") e valores redondos.
- Antes de commit ou de publicar: `node .claude/scripts/privacidade.mjs`. Ele cruza os dados reais com tudo que o git levaria e aponta `arquivo:linha` de cada valor ou nome real (`--tudo` lista sem limite). Achou algo em arquivo que você tocou: troque por fictício antes de seguir.
- Trocar o dado no arquivo não o tira dos commits antigos. Se o achado já foi enviado ao remoto, avise o usuário: reescrever histórico é decisão dele.
- Não envie conteúdo de `data/` a serviço externo (busca, issue, gist, artifact).
- `web/scripts/importar-notion.ts` tem dado pessoal embutido e fica fora do git.
