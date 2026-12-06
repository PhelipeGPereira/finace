import { Wallet } from 'lucide-react';
import { Link } from '@tanstack/react-router';
import { cn } from '@/lib/cn';

export function Brand({
  compact = false,
  className,
  asLink = true,
}: {
  compact?: boolean;
  className?: string;
  asLink?: boolean;
}) {
  const content = (
    <span className={cn('inline-flex items-center gap-2', className)}>
      <span className="grid size-7 shrink-0 place-items-center rounded-md bg-accent text-accent-fg">
        <Wallet className="size-4" aria-hidden />
      </span>
      {!compact && <span className="text-[15px] font-semibold tracking-tight text-fg">Finace</span>}
    </span>
  );

  if (!asLink) return content;

  return (
    <Link to="/" className="inline-flex rounded-md" aria-label="Finace — início">
      {content}
    </Link>
  );
}
