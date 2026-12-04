import { z } from 'zod';

export const categorias = ['receita', 'repasse', 'moradia', 'transporte', 'cartao', 'empresa', 'investimento', 'outros'] as const;
export const nomeCategoria: Record<Categoria, string> = {
  receita: 'Receita',
  repasse: 'Repasse',
  moradia: 'Moradia',
  transporte: 'Transporte',
  cartao: 'Cartão',
  empresa: 'Empresa',
  investimento: 'Investimento',
  outros: 'Outros',
};

const data = z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'Data deve ser AAAA-MM-DD');
const centavos = z.number().int();

export const novoLancamentoSchema = z.object({
  data,
  fonte: z.string().trim().min(1, 'Informe a fonte').max(80),
  descricao: z.string().trim().max(200),
  valorCentavos: centavos.nullable(),
  categoria: z.enum(categorias),
  status: z.enum(['previsto', 'realizado']),
  investimentoId: z.string().optional(),
  /** Conta fixa que gerou este lançamento (ver `recorrencias`). */
  recorrenciaId: z.string().optional(),
  obs: z.string().max(500).optional(),
});

export const lancamentoSchema = novoLancamentoSchema.extend({ id: z.string().min(1) });

const mes = z.string().regex(/^\d{4}-(0[1-9]|1[0-2])$/, 'Mês deve ser AAAA-MM');

/**
 * Conta fixa (recorrência mensal): gera um lançamento previsto por mês no `dia` indicado
 * (dia maior que o mês = último dia), sempre com valor definido. Conta de valor variável
 * (fatura, energia) não é conta fixa: fica como lançamento comum.
 */
export const novaRecorrenciaSchema = z
  .object({
    fonte: z.string().trim().min(1, 'Informe o nome da conta').max(80),
    descricao: z.string().trim().max(200).default(''),
    categoria: z.enum(categorias),
    valorCentavos: centavos.refine((v) => v !== 0, 'Informe o valor da conta'),
    dia: z.number().int().min(1, 'Dia entre 1 e 31').max(31, 'Dia entre 1 e 31'),
    /** Primeiro mês (AAAA-MM). */
    inicio: mes,
    /** Último mês, inclusive (parcelas). Ausente = sem fim. */
    fim: mes.optional(),
  })
  .refine((r) => !r.fim || r.fim >= r.inicio, { message: 'O último mês deve ser depois do primeiro', path: ['fim'] });

export const recorrenciaSchema = novaRecorrenciaSchema.innerType().extend({ id: z.string().min(1) });

export const tiposInvestimento = ['renda_fixa', 'fiis', 'acoes', 'etfs', 'cripto', 'outros'] as const;
export const nomeTipo: Record<TipoInvestimento, string> = {
  renda_fixa: 'Renda Fixa',
  fiis: 'FIIs',
  acoes: 'Ações',
  etfs: 'ETFs',
  cripto: 'Criptos',
  outros: 'Outros',
};

export const novoInvestimentoSchema = z.object({
  nome: z.string().trim().min(1, 'Informe o nome').max(80),
  /** Registros antigos não tinham tipo: assumem renda fixa. */
  tipo: z.enum(tiposInvestimento).default('renda_fixa'),
  instituicao: z.string().trim().max(80).optional(),
  /** Saldo aplicado na data-base; aportes posteriores vêm dos lançamentos com investimentoId. */
  saldoBaseCentavos: centavos,
  dataBase: data,
  /** Pós-fixado: rende este % do CDI (ex.: 100, 120). Com ele, o valor atual é calculado pela série do CDI. */
  percentualCdi: z.number().positive().max(1000).optional(),
  /** Valor de mercado informado à mão. Usado só quando não há cotação nem CDI para o ativo. */
  valorAtualCentavos: centavos.optional(),
  dataValorAtual: data.optional(),
});

export const investimentoSchema = novoInvestimentoSchema.extend({ id: z.string().min(1) });

/**
 * Compra ou venda de um ativo (histórico da corretora/banco). Não mexe no caixa do Planejamento:
 * aportes planejados continuam sendo lançamentos com investimentoId.
 */
export const novaOperacaoSchema = z.object({
  investimentoId: z.string().min(1, 'Escolha o ativo'),
  data,
  tipo: z.enum(['compra', 'venda']),
  /** Cotas/ações/moedas. Ausente em renda fixa, onde só o valor importa. */
  quantidade: z.number().positive('Quantidade deve ser maior que zero').optional(),
  /** Total da operação, sempre positivo. */
  valorCentavos: centavos.positive('Informe o valor total'),
  /** Corretagem, emolumentos etc. Na compra entram no custo (preço médio); na venda, abatem do valor recebido. */
  taxasCentavos: centavos.nonnegative().optional(),
});
export const operacaoSchema = novaOperacaoSchema.extend({ id: z.string().min(1) });

export const tiposProvento = ['dividendo', 'jcp', 'rendimento', 'amortizacao', 'outros'] as const;
export const nomeProvento: Record<TipoProvento, string> = {
  dividendo: 'Dividendo',
  jcp: 'JCP',
  rendimento: 'Rendimento',
  amortizacao: 'Amortização',
  outros: 'Outros',
};

/** Provento recebido (dividendo, JCP, rendimento de FII...). Valor líquido total, positivo. */
export const novoProventoSchema = z.object({
  investimentoId: z.string().min(1, 'Escolha o ativo'),
  /** Data de pagamento. */
  data,
  dataCom: data.optional(),
  tipo: z.enum(tiposProvento),
  quantidade: z.number().positive().optional(),
  valorCentavos: centavos.positive('Informe o valor recebido'),
  /** Valor bruto (antes do IR do JCP), quando conhecido. */
  valorBrutoCentavos: centavos.positive().optional(),
});
export const proventoSchema = novoProventoSchema.extend({ id: z.string().min(1) });

/**
 * Importação em lote (texto do Investidor10). `investimentoId` de operações/proventos pode ser
 * o id de um ativo existente ou a `chave` de um dos ativos novos enviados junto.
 */
export const importacaoSchema = z.object({
  investimentos: z.array(novoInvestimentoSchema.extend({ chave: z.string().min(1) })),
  operacoes: z.array(novaOperacaoSchema),
  proventos: z.array(novoProventoSchema),
});

/** Meta de alocação por tipo de investimento, em % (0–100). */
export const metasSchema = z.record(z.enum(tiposInvestimento), z.number().min(0).max(100));

export const carteiraSchema = z.object({
  versao: z.literal(1),
  saldoInicial: z.object({ data, valorCentavos: centavos }),
  investimentos: z.array(investimentoSchema),
  lancamentos: z.array(lancamentoSchema),
  operacoes: z.array(operacaoSchema).default([]),
  proventos: z.array(proventoSchema).default([]),
  metas: metasSchema.default({}),
  recorrencias: z.array(recorrenciaSchema).default([]),
});

/** Cotação de um ativo, em reais (número decimal; BTC pode passar de 100 mil). */
export const cotacaoSchema = z.object({
  preco: z.number().positive(),
  /** Variação do dia, em fração (0.0051 = 0,51%). */
  variacaoDia: z.number().nullable(),
  atualizadoEm: z.string(),
  fonte: z.string(),
});
export const cotacoesSchema = z.object({
  cotacoes: z.record(cotacaoSchema),
  /** Código -> motivo, para os ativos sem cotação. */
  erros: z.record(z.string()),
});
/** Provento lido de fonte externa (texto colado ou link público do Investidor10), antes de ligar ao ativo. */
export const proventoLidoSchema = z.object({
  nome: z.string().min(1),
  tipo: z.enum(tiposInvestimento).optional(),
  tipoProvento: z.enum(tiposProvento),
  data,
  dataCom: data.optional(),
  quantidade: z.number().positive().optional(),
  valorCentavos: centavos.positive(),
  valorBrutoCentavos: centavos.positive().optional(),
});
export const proventosLidosSchema = z.array(proventoLidoSchema);

/**
 * Histórico de mercado: fechamentos diários em reais por código (ativos e índices como IBOV),
 * IPCA mensal em % e erros por código.
 */
export const historicoSchema = z.object({
  precos: z.record(z.array(z.tuple([data, z.number()]))),
  erros: z.record(z.string()),
  ipca: z.array(z.object({ mes: z.string().regex(/^\d{4}-\d{2}$/), taxa: z.number() })),
});

/** CDI diário (série 12 do BCB): taxa em % ao dia. */
export const cdiSchema = z.array(z.object({ data, taxa: z.number() }));

export const credenciaisSchema = z.object({
  email: z.string().trim().toLowerCase().email('E-mail inválido'),
  senha: z.string().min(6, 'A senha deve ter ao menos 6 caracteres'),
});
export const usuarioSchema = z.object({ nome: z.string(), email: z.string() });
export const sessaoSchema = z.object({ token: z.string().min(1), usuario: usuarioSchema });

export type Categoria = (typeof categorias)[number];
export type NovoLancamento = z.infer<typeof novoLancamentoSchema>;
export type Lancamento = z.infer<typeof lancamentoSchema>;
export type NovaRecorrencia = z.infer<typeof novaRecorrenciaSchema>;
export type Recorrencia = z.infer<typeof recorrenciaSchema>;
export type TipoInvestimento = (typeof tiposInvestimento)[number];
export type NovoInvestimento = z.infer<typeof novoInvestimentoSchema>;
export type Investimento = z.infer<typeof investimentoSchema>;
export type NovaOperacao = z.infer<typeof novaOperacaoSchema>;
export type Operacao = z.infer<typeof operacaoSchema>;
export type TipoProvento = (typeof tiposProvento)[number];
export type NovoProvento = z.infer<typeof novoProventoSchema>;
export type Provento = z.infer<typeof proventoSchema>;
export type Metas = z.infer<typeof metasSchema>;
export type Importacao = z.infer<typeof importacaoSchema>;
export type Carteira = z.infer<typeof carteiraSchema>;
export type Cotacao = z.infer<typeof cotacaoSchema>;
export type Cotacoes = z.infer<typeof cotacoesSchema>;
export type SerieCdi = z.infer<typeof cdiSchema>;
export type ProventoLido = z.infer<typeof proventoLidoSchema>;
export type Historico = z.infer<typeof historicoSchema>;
export type Credenciais = z.infer<typeof credenciaisSchema>;
export type Usuario = z.infer<typeof usuarioSchema>;
export type Sessao = z.infer<typeof sessaoSchema>;
