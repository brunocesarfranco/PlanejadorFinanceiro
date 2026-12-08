import { describe, expect, it } from 'vitest';
import { compararValores, lerOrdem, ordenar, proximaOrdem, textoOrdem, type Ordem } from './ordem';

const colunas = ['nome', 'saldo', 'variacao'] as const;
type Coluna = (typeof colunas)[number];
const padrao: Ordem<Coluna> = { coluna: 'saldo', direcao: 'desc' };

type Linha = { nome: string; saldo: number; variacao: number | null };
const linhas: Linha[] = [
  { nome: 'Banana', saldo: 300, variacao: 0.1 },
  { nome: 'abacaxi', saldo: 100, variacao: null },
  { nome: 'Caju', saldo: 200, variacao: -0.2 },
  { nome: 'Açaí', saldo: 200, variacao: 0.3 },
];
const nomes = (ls: Linha[]) => ls.map((l) => l.nome);

describe('lerOrdem e textoOrdem', () => {
  it('lê o que textoOrdem grava', () => {
    const ordem: Ordem<Coluna> = { coluna: 'nome', direcao: 'asc' };
    expect(lerOrdem(textoOrdem(ordem), colunas, padrao)).toEqual(ordem);
  });

  it('cai no padrão com coluna ou direção desconhecida', () => {
    expect(lerOrdem('preco:asc', colunas, padrao)).toEqual(padrao);
    expect(lerOrdem('nome:cima', colunas, padrao)).toEqual(padrao);
    expect(lerOrdem('', colunas, padrao)).toEqual(padrao);
  });
});

describe('proximaOrdem', () => {
  it('inverte a direção na coluna já ativa', () => {
    expect(proximaOrdem(padrao, 'saldo', 'desc')).toEqual({ coluna: 'saldo', direcao: 'asc' });
    expect(proximaOrdem({ coluna: 'saldo', direcao: 'asc' }, 'saldo', 'desc')).toEqual(padrao);
  });

  it('em outra coluna começa pela direção inicial dela', () => {
    expect(proximaOrdem(padrao, 'nome', 'asc')).toEqual({ coluna: 'nome', direcao: 'asc' });
    expect(proximaOrdem(padrao, 'variacao', 'desc')).toEqual({ coluna: 'variacao', direcao: 'desc' });
  });
});

describe('ordenar', () => {
  it('ordena número nas duas direções sem mexer na lista original', () => {
    const original = nomes(linhas);
    expect(nomes(ordenar(linhas, (l) => l.variacao, 'desc'))).toEqual(['Açaí', 'Banana', 'Caju', 'abacaxi']);
    expect(nomes(ordenar(linhas, (l) => l.variacao, 'asc'))).toEqual(['Caju', 'Banana', 'Açaí', 'abacaxi']);
    expect(nomes(linhas)).toEqual(original);
  });

  it('deixa o vazio por último nas duas direções', () => {
    expect(ordenar(linhas, (l) => l.variacao, 'asc').at(-1)?.nome).toBe('abacaxi');
    expect(ordenar(linhas, (l) => l.variacao, 'desc').at(-1)?.nome).toBe('abacaxi');
    expect(compararValores(null, undefined, 'asc')).toBe(0);
    expect(compararValores(Number.NaN, 1, 'desc')).toBeGreaterThan(0);
  });

  it('compara texto sem acento nem caixa', () => {
    expect(nomes(ordenar(linhas, (l) => l.nome, 'asc'))).toEqual(['abacaxi', 'Açaí', 'Banana', 'Caju']);
    expect(nomes(ordenar(linhas, (l) => l.nome, 'desc'))).toEqual(['Caju', 'Banana', 'Açaí', 'abacaxi']);
  });

  it('lê número dentro do texto como número', () => {
    expect(ordenar(['CDB 10', 'CDB 2', 'CDB 1'], (x) => x, 'asc')).toEqual(['CDB 1', 'CDB 2', 'CDB 10']);
  });

  it('no empate usa o desempate e, sem ele, mantém a ordem de entrada', () => {
    expect(nomes(ordenar(linhas, (l) => l.saldo, 'desc'))).toEqual(['Banana', 'Caju', 'Açaí', 'abacaxi']);
    expect(nomes(ordenar(linhas, (l) => l.saldo, 'desc', (a, b) => a.nome.localeCompare(b.nome, 'pt-BR')))).toEqual(['Banana', 'Açaí', 'Caju', 'abacaxi']);
  });
});
