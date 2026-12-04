# PlanejadorFinanceiro

Sistema focado em planejamento financeiro e carteira de investimentos: lançamentos previstos e realizados, saldo corrido calculado e acompanhamento da carteira (posições, proventos, patrimônio e rentabilidade).

## Rodar local

Requer Node.js 22+.

```
cd web
npm install
npm run importar   # só na primeira vez: gera data/financas.json
npm run dev        # http://localhost:5173
```

Testes: `npm test`. Detalhes de arquitetura e convenções em `CLAUDE.md`.
