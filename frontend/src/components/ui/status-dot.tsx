import type { TxStatusDerived } from '@finace/shared';
import { cn } from '@/lib/cn';

const statusConfig: Record<TxStatusDerived, { label: string; dot: string; text: string }> = {
  PAID: { label: 'Pago', dot: 'bg-income', text: 'text-fg-muted' },
  PENDING: { label: 'Pendente', dot: 'bg-pending', text: 'text-fg-muted' },
  OVERDUE: { label: 'Atrasado', dot: 'bg-expense', text: 'text-expense' },
};

/** Cor nunca é o único canal: ponto + texto sempre. */
export function StatusDot({ status, className }: { status: TxStatusDerived; className?: string }) {
  const config = statusConfig[status];

  return (
    <span className={cn('inline-flex items-center gap-1.5 text-[13px]', config.text, className)}>
      <span className={cn('size-1.5 rounded-full', config.dot)} aria-hidden />
      {config.label}
    </span>
  );
}
