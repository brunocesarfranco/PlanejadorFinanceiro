# PlanejadorFinanceiro

Sistema focado em planejamento financeiro e carteira de investimentos: lançamentos previstos e realizados, saldo corrido calculado e acompanhamento da carteira (posições, proventos, patrimônio e rentabilidade).

## Rodar local

Requer Node.js 22+.

```
cd web
npm install
npm run dev        # http://localhost:5173
```

Na primeira execução a carteira começa vazia e é gravada em `data/financas.json`, que **não é versionado** (dados pessoais; ver `.gitignore`). Cada pessoa que clonar o repositório tem os próprios dados, só na sua máquina.

Testes: `npm test`. Detalhes de arquitetura e convenções em `CLAUDE.md`.
