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
  action?: ReactNode;
}

export function KpiCard({
  label,
  valueCents,
  hint,
  tone = 'neutral',
  delta,
  action,
  className,
  ...props
}: KpiCardProps) {
  return (
    <div className={cn('rounded-lg border bg-surface p-4', className)} {...props}>
      <div className="flex items-start justify-between gap-2">
        <p className="text-xs font-medium uppercase tracking-wide text-fg-muted">{label}</p>
        {action && <span className="-mt-0.5 shrink-0">{action}</span>}
      </div>
      <div className="mt-2 flex flex-wrap items-baseline gap-x-2 gap-y-0.5">
        {valueCents === undefined ? (
          <Skeleton className="h-7 w-28" />
        ) : (
          <MoneyText value={valueCents} tone={tone} size="xl" />
        )}
        {delta}
      </div>
      {hint && <div className="mt-1 text-xs leading-4 text-fg-muted">{hint}</div>}
    </div>
  );
}
