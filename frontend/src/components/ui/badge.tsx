import { cva, type VariantProps } from 'class-variance-authority';
import type { HTMLAttributes } from 'react';
import { cn } from '@/lib/cn';

const badgeVariants = cva(
  'inline-flex items-center gap-1.5 rounded-full border px-2 py-0.5 text-xs font-medium',
  {
    variants: {
      variant: {
        default: 'border-transparent bg-surface-2 text-fg-muted',
        accent: 'border-transparent bg-accent-subtle text-accent',
        outline: 'border-border text-fg-muted',
        income: 'border-transparent bg-income/10 text-income',
        expense: 'border-transparent bg-expense/10 text-expense',
        pending: 'border-transparent bg-pending/10 text-pending',
      },
    },
    defaultVariants: {
      variant: 'default',
    },
  },
);

export interface BadgeProps
  extends HTMLAttributes<HTMLSpanElement>, VariantProps<typeof badgeVariants> {}

export function Badge({ className, variant, ...props }: BadgeProps) {
  return <span className={cn(badgeVariants({ variant }), className)} {...props} />;
}
