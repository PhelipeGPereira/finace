import { describe, expect, it } from 'vitest';
import { formatCents, formatCentsPlain, parseMoneyToCents, percentage } from './money';

describe('parseMoneyToCents', () => {
  it.each([
    ['1.234,56', 123456],
    ['1234,56', 123456],
    ['1234.56', 123456],
    ['1,234.56', 123456],
    ['1234', 123400],
    ['R$ 1.234,56', 123456],
    ['R$1.234,56', 123456],
    [' 50,00 ', 5000],
    ['0,01', 1],
    ['-50,00', -5000],
    ['(50,00)', -5000],
    ['1.234', 123400],
    ['1,234', 123400],
  ])('converte %s em %i centavos', (input, expected) => {
    expect(parseMoneyToCents(input)).toBe(expected);
  });

  it('aceita número e arredonda para o centavo', () => {
    expect(parseMoneyToCents(10.005)).toBe(1001);
    expect(parseMoneyToCents(0.1 + 0.2)).toBe(30);
  });

  it('rejeita entrada inválida', () => {
    expect(() => parseMoneyToCents('')).toThrow();
    expect(() => parseMoneyToCents('abc')).toThrow();
    expect(() => parseMoneyToCents('1.2.3,4,5')).toThrow();
  });
});

describe('formatCents', () => {
  it('formata em BRL com separador brasileiro', () => {
    // Intl usa espaço não separável entre símbolo e valor
    expect(formatCents(123456).replace(/\u00a0/g, ' ')).toBe('R$ 1.234,56');
    expect(formatCentsPlain(123456)).toBe('1.234,56');
    expect(formatCents(0).replace(/\u00a0/g, ' ')).toBe('R$ 0,00');
    expect(formatCents(-5000).replace(/\u00a0/g, ' ')).toBe('-R$ 50,00');
    expect(formatCents(5000, { signed: true }).replace(/\u00a0/g, ' ')).toBe('+R$ 50,00');
  });
});

describe('percentage', () => {
  it('nunca divide por zero', () => {
    expect(percentage(100, 0)).toBe(0);
    expect(percentage(50, 200)).toBe(25);
  });
});
