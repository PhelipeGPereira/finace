/**
 * Dinheiro é sempre tratado como inteiro de centavos.
 *
 * Por que inteiro: `0.1 + 0.2 !== 0.3` em ponto flutuante. Em um app financeiro
 * isso vira centavo perdido, saldo divergente e usuário desconfiado.
 * `number` é seguro até 9e15 centavos (R$ 90 trilhões), muito acima do domínio.
 * O banco guarda `BIGINT`; a conversão acontece só na borda do Prisma.
 */

export type Cents = number;

const CURRENCY = 'BRL';
const LOCALE = 'pt-BR';

export class MoneyError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'MoneyError';
  }
}

export function assertCents(value: number): asserts value is Cents {
  if (!Number.isInteger(value)) {
    throw new MoneyError(`Valor em centavos deve ser inteiro (recebido: ${value})`);
  }
  if (!Number.isSafeInteger(value)) {
    throw new MoneyError('Valor em centavos excede o limite seguro');
  }
}

export function cents(value: number): Cents {
  const rounded = Math.round(value);
  assertCents(rounded);
  return rounded;
}

/**
 * Converte texto digitado pelo usuário em centavos.
 *
 * Aceita: `R$ 1.234,56`, `1234,56`, `1,234.56`, `1234.56`, `1234`, `-50,00`,
 * `(50,00)` (contabilidade), com ou sem espaços e símbolo.
 */
export function parseMoneyToCents(input: string | number): Cents {
  if (typeof input === 'number') {
    if (!Number.isFinite(input)) throw new MoneyError('Valor inválido');
    return cents(input * 100);
  }

  let text = input.trim();
  if (!text) throw new MoneyError('Valor vazio');

  text = text.replace(/R\$/gi, '').replace(/[\s\u00a0]/g, '');

  let negative = false;
  if (/^\(.*\)$/.test(text)) {
    negative = true;
    text = text.slice(1, -1);
  }
  if (text.startsWith('-')) {
    negative = true;
    text = text.slice(1);
  } else if (text.startsWith('+')) {
    text = text.slice(1);
  }

  const lastComma = text.lastIndexOf(',');
  const lastDot = text.lastIndexOf('.');

  if (lastComma > -1 && lastDot > -1) {
    if (lastComma > lastDot) {
      // pt-BR: 1.234,56
      text = text.replace(/\./g, '').replace(',', '.');
    } else {
      // en-US: 1,234.56
      text = text.replace(/,/g, '');
    }
  } else if (lastComma > -1) {
    const decimals = text.length - lastComma - 1;
    const looksLikeThousands = decimals === 3 && /^\d{1,3}(,\d{3})+$/.test(text);
    text = looksLikeThousands ? text.replace(/,/g, '') : text.replace(',', '.');
  } else if (lastDot > -1) {
    const decimals = text.length - lastDot - 1;
    const looksLikeThousands = decimals === 3 && /^\d{1,3}(\.\d{3})+$/.test(text);
    if (looksLikeThousands) text = text.replace(/\./g, '');
  }

  if (!/^\d+(\.\d{1,2})?$|^\d*\.\d{1,2}$/.test(text)) {
    throw new MoneyError(`Valor inválido: "${input}"`);
  }

  const value = Number(text);
  if (!Number.isFinite(value)) throw new MoneyError(`Valor inválido: "${input}"`);

  const result = Math.round(value * 100);
  assertCents(result);
  return negative ? -result : result;
}

/** Formata centavos como moeda brasileira: `R$ 1.234,56`. */
export function formatCents(
  value: Cents,
  options: { currency?: boolean; signed?: boolean; decimals?: number } = {},
): string {
  const { currency = true, signed = false, decimals = 2 } = options;
  return new Intl.NumberFormat(LOCALE, {
    style: currency ? 'currency' : 'decimal',
    currency: CURRENCY,
    minimumFractionDigits: decimals,
    maximumFractionDigits: decimals,
    signDisplay: signed ? 'always' : 'auto',
  }).format(value / 100);
}

/** `R$ 1,2 mil` — para KPIs e eixos de gráfico. */
export function formatCentsCompact(value: Cents): string {
  return new Intl.NumberFormat(LOCALE, {
    style: 'currency',
    currency: CURRENCY,
    notation: 'compact',
    maximumFractionDigits: 1,
  }).format(value / 100);
}

/** Para exportação e planilha: `1.234,56` sem símbolo. */
export function formatCentsPlain(value: Cents): string {
  return formatCents(value, { currency: false });
}

export function sumCents(values: readonly Cents[]): Cents {
  return values.reduce((total, item) => total + item, 0);
}

export function multiplyCents(value: Cents, factor: number): Cents {
  return cents(value * factor);
}

export function percentage(part: Cents, total: Cents): number {
  if (total === 0) return 0;
  return (part / total) * 100;
}
