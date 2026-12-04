const fmt = new Intl.NumberFormat('pt-BR', { minimumFractionDigits: 2, maximumFractionDigits: 2 });

/** 123456 -> "1.234,56" */
export function formatarCentavos(c: number): string {
  return fmt.format(c / 100);
}

/** "1.234,56" | "-213,62" | "11000" | "R$ 1.203,7" -> centavos. Vazio -> null. Inválido -> NaN. */
export function lerValor(texto: string): number | null {
  const t = texto.replace(/R\$|\s/g, '');
  if (t === '') return null;
  if (!/^[+-]?[\d.]*(,\d{0,2})?$/.test(t) || !/\d/.test(t)) return NaN;
  const [int, dec = ''] = t.replace(/\./g, '').split(',');
  const sinal = int.startsWith('-') ? -1 : 1;
  const inteiro = Number(int.replace(/[+-]/, '') || '0');
  return sinal * (inteiro * 100 + Number(dec.padEnd(2, '0')));
}

const meses = ['jan', 'fev', 'mar', 'abr', 'mai', 'jun', 'jul', 'ago', 'set', 'out', 'nov', 'dez'];

/** "2026-12" -> "dez/26" */
export function nomeMes(mes: string): string {
  const [a, m] = mes.split('-');
  return `${meses[Number(m) - 1]}/${a.slice(2)}`;
}

/** "2026-12-05" -> "05/12" */
export function diaMes(data: string): string {
  return `${data.slice(8, 10)}/${data.slice(5, 7)}`;
}

/** Data local de hoje, "AAAA-MM-DD". */
export function hoje(): string {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

/** 123456 -> "R$ 1.234,56" */
export function formatarReais(c: number): string {
  return `${c < 0 ? '-' : ''}R$ ${formatarCentavos(Math.abs(c))}`;
}

/** Rótulo curto para eixos: 1850000 -> "R$ 18,5 mil". */
export function formatarCompacto(c: number): string {
  const v = Math.abs(c / 100);
  const s = c < 0 ? '-' : '';
  const f = (n: number) => n.toLocaleString('pt-BR', { maximumFractionDigits: n < 10 ? 1 : 0 });
  if (v >= 1e6) return `${s}R$ ${f(v / 1e6)} mi`;
  if (v >= 1e3) return `${s}R$ ${f(v / 1e3)} mil`;
  return `${s}R$ ${f(v)}`;
}

/** 0.1139 -> "11,39%" */
export function formatarPct(x: number, sinal = false): string {
  const t = (x * 100).toLocaleString('pt-BR', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
  return `${sinal && x > 0 ? '+' : ''}${t}%`;
}

/** "2026-12" -> "Dezembro de 2026" */
export function nomeMesLongo(mes: string): string {
  const [a, m] = mes.split('-').map(Number);
  const nome = new Date(a, m - 1, 1).toLocaleDateString('pt-BR', { month: 'long' });
  return `${nome[0].toUpperCase()}${nome.slice(1)} de ${a}`;
}

/** "2026-12-05" -> "Sáb" */
export function diaSemana(data: string): string {
  const [a, m, d] = data.split('-').map(Number);
  const s = new Date(a, m - 1, d).toLocaleDateString('pt-BR', { weekday: 'short' }).replace('.', '');
  return s[0].toUpperCase() + s.slice(1);
}

/** "0,00075090" | "52" | "1.000,5" -> número. Vazio -> null. Inválido -> NaN. */
export function lerQuantidade(texto: string): number | null {
  const t = texto.replace(/\s/g, '');
  if (t === '') return null;
  const normal = t.includes(',') ? t.replace(/\./g, '').replace(',', '.') : t;
  return /^\d*\.?\d+$/.test(normal) ? Number(normal) : NaN;
}

/** 72 -> "72"; 0.00075090 -> "0,0007509" */
export function formatarQuantidade(q: number): string {
  return q.toLocaleString('pt-BR', { maximumFractionDigits: q < 1 ? 8 : 4 });
}
