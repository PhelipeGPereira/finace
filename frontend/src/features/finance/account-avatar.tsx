import {
  Banknote,
  CreditCard,
  Landmark,
  PiggyBank,
  Smartphone,
  TrendingUp,
  type LucideIcon,
} from 'lucide-react';
import type { AccountType } from '@finace/shared';
import { cn } from '@/lib/cn';

const ACCOUNT_ICONS: Record<AccountType, LucideIcon> = {
  CHECKING: Landmark,
  SAVINGS: PiggyBank,
  WALLET: Smartphone,
  CASH: Banknote,
  INVESTMENT: TrendingUp,
  CREDIT_CARD: CreditCard,
};

export function AccountAvatar({
  type,
  color,
  className,
}: {
  type: AccountType;
  color: string | null;
  className?: string;
}) {
  const Icon = ACCOUNT_ICONS[type];

  return (
    <span
      className={cn(
        'grid size-9 shrink-0 place-items-center rounded-md bg-surface-2 text-fg-muted',
        className,
      )}
      style={color ? { backgroundColor: `${color}1f`, color } : undefined}
      aria-hidden
    >
      <Icon className="size-4" />
    </span>
  );
}
