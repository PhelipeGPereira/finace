import { formatCents } from '@finace/shared';
import type { HTMLAttributes } from 'react';
import { cn } from '@/lib/cn';

export type MoneyTone = 'neutral' | 'income' | 'expense' | 'muted';
export type MoneySize = 'sm' | 'base' | 'lg' | 'xl' | 'display';

const toneClass: Record<MoneyTone, string> = {
  neutral: 'text-fg',
  income: 'text-income',
  expense: 'text-expense',
  muted: 'text-fg-muted',
};

const sizeClass: Record<MoneySize, string> = {
  sm: 'text-[13px]',
  base: 'text-sm',
  lg: 'text-xl font-semibold',
  xl: 'text-2xl font-semibold',
  display: 'text-display font-semibold',
};

export interface MoneyTextProps extends Omit<HTMLAttributes<HTMLSpanElement>, 'children'> {
  /** Valor em centavos. */
  value: number;
  tone?: MoneyTone;
  size?: MoneySize;
  /** `always` mostra + em valores positivos (para deltas). */
  sign?: 'auto' | 'always';
  plain?: boolean;
}

/**
 * Todo dinheiro na interface passa por aqui: tabular, pt-BR, sinal explícito
 * quando pedido. Nunca use `toFixed` ou template string para exibir valores.
 */
export function MoneyText({
  value,
  tone = 'neutral',
  size = 'base',
  sign = 'auto',
  plain = false,
  className,
  ...props
}: MoneyTextProps) {
  const formatted = formatCents(value, {
    currency: !plain,
    signed: sign === 'always',
  });

  return (
    <span
      className={cn('tabular', toneClass[tone], sizeClass[size], className)}
      aria-label={formatted}
      {...props}
    >
      {formatted}
    </span>
  );
}
