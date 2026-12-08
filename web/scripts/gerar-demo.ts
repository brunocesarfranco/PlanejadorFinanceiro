/**
 * Gera `data/demo.json`: uma carteira 100% fictícia para conhecer e fotografar o app,
 * sem tocar em `data/financas.json` (dados reais).
 * Uso: npm run demo   (gera)  ·  npm run dev:demo   (abre o app com esses dados)
 */
import { writeFile, mkdir } from 'node:fs/promises';
import { randomUUID } from 'node:crypto';
import { fileURLToPath } from 'node:url';
import { gerarRecorrencias } from '../src/domain/recorrencias';
import { hoje } from '../src/domain/money';
import { carteiraSchema, type Carteira, type Lancamento, type Operacao, type Provento, type Recorrencia } from '../src/domain/schema';

const arquivo = fileURLToPath(new URL('../../data/demo.json', import.meta.url));
const hojeStr = hoje();
const mesAtual = hojeStr.slice(0, 7);

const somarMes = (mes: string, n: number) => {
  const [a, m] = mes.split('-').map(Number);
  const t = a * 12 + (m - 1) + n;
  return `${Math.floor(t / 12)}-${String((t % 12) + 1).padStart(2, '0')}`;
};
const dia = (mes: string, d: number) => `${mes}-${String(d).padStart(2, '0')}`;
const reais = (v: number) => Math.round(v * 100);

// --- Contas fixas -----------------------------------------------------------
const inicio = somarMes(mesAtual, -2);
const rec = (fonte: string, descricao: string, categoria: Recorrencia['categoria'], valor: number, d: number, extra: Partial<Recorrencia> = {}): Recorrencia =>
  ({ id: randomUUID(), fonte, descricao, categoria, valorCentavos: reais(valor), dia: d, inicio, ...extra });

const recorrencias: Recorrencia[] = [
  rec('Salário Empresa', 'Salário', 'receita', 8500, 5),
  rec('Aluguel', 'Aluguel do apartamento', 'moradia', -2100, 10),
  rec('Internet', 'Fibra 500 MB', 'moradia', -119.9, 10),
  rec('Seguro Auto', 'Seguro do carro', 'transporte', -289.9, 15),
  rec('Parcela Carro', 'Financiamento', 'transporte', -1450, 18, { fim: somarMes(mesAtual, 7) }),
  rec('Contador', 'Contabilidade MEI', 'empresa', -189, 15),
];

// --- Lançamentos avulsos (valor variável) -----------------------------------
const lancamentos: Lancamento[] = [];
const add = (data: string, fonte: string, descricao: string, valor: number | null, categoria: Lancamento['categoria'], extra: Partial<Lancamento> = {}) =>
  lancamentos.push({ id: randomUUID(), data, fonte, descricao, valorCentavos: valor === null ? null : reais(valor), categoria, status: 'previsto', ...extra });

const faturas = [3120.4, 2845.9, 3390.15, 2710.0];
const luz = [212.3, 198.75, 231.4, 205.0];
for (let k = -2; k <= 11; k++) {
  const mes = somarMes(mesAtual, k);
  const i = k + 2;
  add(dia(mes, 5), 'Água', 'Conta de água', i < 4 ? -(96 + i * 4) : null, 'moradia');
  add(dia(mes, 16), 'Energia', 'Conta de luz', i < 4 ? -luz[i] : null, 'moradia');
  add(dia(mes, 17), 'Cartão Roxo', 'Fatura cartão', i < 4 ? -faturas[i] : null, 'cartao');
  add(dia(mes, 20), 'Freelance', 'Projeto de site', k % 2 === 0 ? 1800 : null, 'receita');
}
add(dia(mesAtual, 2), 'Mercado', 'Compras do mês', -640.5, 'outros', { status: 'realizado' });
add(dia(somarMes(mesAtual, -1), 12), 'Restaurante', 'Aniversário', -310, 'outros', { status: 'realizado' });

// --- Carteira de investimentos ----------------------------------------------
const inv = (nome: string, tipo: 'renda_fixa' | 'fiis' | 'acoes' | 'etfs' | 'cripto', extra: object = {}) =>
  ({ id: randomUUID(), nome, tipo, saldoBaseCentavos: 0, dataBase: dia(somarMes(mesAtual, -10), 1), ...extra });
const cdb = inv('CDB Banco Exemplo 110% CDI', 'renda_fixa', { instituicao: 'Banco Exemplo', percentualCdi: 110, saldoBaseCentavos: reais(12000) });
const ativos = [
  cdb, inv('ITSA4', 'acoes'), inv('BBAS3', 'acoes'), inv('WEGE3', 'acoes'),
  inv('MXRF11', 'fiis'), inv('HGLG11', 'fiis'), inv('IVVB11', 'etfs'), inv('BTC', 'cripto'),
];
const id = (nome: string) => ativos.find((a) => a.nome === nome)!.id;

const operacoes: Operacao[] = [];
const op = (nome: string, mesesAtras: number, d: number, quantidade: number, valor: number) =>
  operacoes.push({ id: randomUUID(), investimentoId: id(nome), data: dia(somarMes(mesAtual, -mesesAtras), d), tipo: 'compra', quantidade, valorCentavos: reais(valor), taxasCentavos: 0 });
op('ITSA4', 9, 8, 100, 980); op('ITSA4', 5, 12, 80, 820);
op('BBAS3', 8, 9, 40, 1010); op('BBAS3', 3, 15, 30, 780);
op('WEGE3', 7, 6, 25, 1050);
op('MXRF11', 9, 10, 200, 2000); op('MXRF11', 6, 10, 150, 1500); op('MXRF11', 2, 10, 100, 1010);
op('HGLG11', 8, 11, 10, 1600); op('HGLG11', 4, 11, 8, 1290);
op('IVVB11', 6, 14, 6, 2100); op('IVVB11', 1, 14, 3, 1080);
op('BTC', 4, 20, 0.003, 1200);

const proventos: Provento[] = [];
const prov = (nome: string, mesesAtras: number, d: number, tipo: Provento['tipo'], quantidade: number, valor: number) =>
  proventos.push({ id: randomUUID(), investimentoId: id(nome), data: dia(somarMes(mesAtual, -mesesAtras), d), tipo, quantidade, valorCentavos: reais(valor) });
for (let m = 5; m >= 1; m--) prov('MXRF11', m, 14, 'rendimento', m > 2 ? 350 : 450, m > 2 ? 35 : 45);
for (let m = 4; m >= 1; m--) prov('HGLG11', m, 14, 'rendimento', 18, 15.3);
prov('ITSA4', 4, 28, 'jcp', 180, 14.2); prov('BBAS3', 3, 28, 'dividendo', 70, 38.5); prov('WEGE3', 2, 28, 'jcp', 25, 6.4);

// Aportes mensais no CDB (lançamentos com investimentoId: saem do caixa e entram na carteira).
for (let k = -2; k <= 11; k++) {
  const mes = somarMes(mesAtual, k);
  add(dia(mes, 16), 'Aporte CDB', 'Aporte mensal', -1500, 'investimento', { investimentoId: cdb.id });
}

// --- Monta e valida ----------------------------------------------------------
const carteira: Carteira = {
  versao: 1,
  saldoInicial: { data: dia(somarMes(mesAtual, -2), 1), valorCentavos: reais(4200) },
  investimentos: ativos as Carteira['investimentos'],
  lancamentos,
  operacoes,
  proventos,
  metas: { acoes: 35, fiis: 25, renda_fixa: 25, etfs: 10, cripto: 5 },
  recorrencias,
};
// 1ª rodada: dos 2 meses atrás em diante; 2ª: completa os 12 meses a partir de hoje (como o app faz).
gerarRecorrencias(carteira, somarMes(mesAtual, -2), randomUUID);
gerarRecorrencias(carteira, mesAtual, randomUUID);
// O que já passou (até hoje) está realizado; o resto, previsto.
for (const l of carteira.lancamentos) if (l.data <= hojeStr && l.valorCentavos !== null) l.status = 'realizado';

await mkdir(fileURLToPath(new URL('../../data', import.meta.url)), { recursive: true });
await writeFile(arquivo, JSON.stringify(carteiraSchema.parse(carteira), null, 2) + '\n', 'utf8');
console.log(`Demo gerada em data/demo.json (${carteira.lancamentos.length} lançamentos, ${ativos.length} ativos).`);
console.log('Abra com: npm run dev:demo');
