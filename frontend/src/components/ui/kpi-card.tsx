import type { HTMLAttributes, ReactNode } from 'react';
import { MoneyText, type MoneyTone } from '@/components/ui/money-text';
import { Skeleton } from '@/components/ui/skeleton';
import { cn } from '@/lib/cn';

export interface KpiCardProps extends HTMLAttributes<HTMLDivElement> {
  label: string;
  /** Em centavos. `undefined` mostra skeleton. */
  valueCents?: number;
  hint?: ReactNode;
  tone?: MoneyTone;
  delta?: ReactNode;
}

export function KpiCard({
  label,
  valueCents,
  hint,
  tone = 'neutral',
  delta,
  className,
  ...props
}: KpiCardProps) {
  return (
    <div className={cn('rounded-lg border bg-surface p-4', className)} {...props}>
      <p className="text-xs font-medium uppercase tracking-wide text-fg-muted">{label}</p>
      <div className="mt-2 flex items-baseline gap-2">
        {valueCents === undefined ? (
          <Skeleton className="h-7 w-28" />
        ) : (
          <MoneyText value={valueCents} tone={tone} size="xl" />
        )}
        {delta}
      </div>
      {hint && <p className="mt-1 text-xs leading-4 text-fg-muted">{hint}</p>}
    </div>
  );
}
