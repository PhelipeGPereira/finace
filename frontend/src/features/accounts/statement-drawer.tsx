import { useInfiniteQuery } from '@tanstack/react-query';
import { Inbox } from 'lucide-react';
import { useState, type ReactNode } from 'react';
import {
  ACCOUNT_TYPE_LABELS,
  endOfMonth,
  formatCivilDate,
  startOfMonth,
  toISO,
  todayCivil,
  type AccountDto,
  type CivilDate,
} from '@finace/shared';
import { AccountAvatar } from '@/features/finance/account-avatar';
import { statementQueryOptions } from '@/features/finance/queries';
import { signedCentsForAccount, txTypeTone } from '@/features/finance/transaction-utils';
import { Button } from '@/components/ui/button';
import { Drawer } from '@/components/ui/drawer';
import { EmptyState } from '@/components/ui/empty-state';
import { MoneyText } from '@/components/ui/money-text';
import { MonthPicker } from '@/components/ui/month-picker';
import { Skeleton } from '@/components/ui/skeleton';
import { StatusDot } from '@/components/ui/status-dot';

function periodOf(month: CivilDate | null): { from?: string; to?: string } {
  if (!month) return {};
  return { from: toISO(startOfMonth(month)), to: toISO(endOfMonth(month)) };
}

function TotalBox({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div className="rounded-md border bg-surface-2/40 px-3 py-2">
      <p className="text-xs text-fg-muted">{label}</p>
      <div className="mt-0.5">{children}</div>
    </div>
  );
}

export function StatementDrawer({
  account,
  open,
  onOpenChange,
}: {
  account: AccountDto | null;
  open: boolean;
  onOpenChange: (open: boolean) => void;
}) {
  const [month, setMonth] = useState<CivilDate | null>(() => startOfMonth(todayCivil()));
  const { from, to } = periodOf(month);

  const statement = useInfiniteQuery({
    ...statementQueryOptions(account?.id ?? 'none', from, to),
    enabled: Boolean(account),
  });

  const first = statement.data?.pages[0];
  const items = statement.data?.pages.flatMap((page) => page.items) ?? [];
  const totals = first?.totals;
  const current = first?.account ?? account;

  return (
    <Drawer
      open={open}
      onOpenChange={onOpenChange}
      title={
        current ? (
          <span className="flex items-center gap-2">
            <AccountAvatar type={current.type} color={current.color} className="size-7" />
            {current.name}
          </span>
        ) : (
          'Extrato'
        )
      }
      description={
        current
          ? `${ACCOUNT_TYPE_LABELS[current.type]}${current.institution ? ` · ${current.institution}` : ''}`
          : undefined
      }
      footer={
        statement.hasNextPage ? (
          <Button
            variant="secondary"
            className="w-full"
            loading={statement.isFetchingNextPage}
            onClick={() => void statement.fetchNextPage()}
          >
            Carregar mais lançamentos
          </Button>
        ) : items.length > 0 ? (
          <p className="text-center text-xs text-fg-muted">
            {items.length} lançamento{items.length === 1 ? '' : 's'} no período
          </p>
        ) : null
      }
    >
      <div className="space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <MonthPicker value={month} onChange={setMonth} />
          {current && <MoneyText value={current.balanceCents} size="lg" />}
        </div>

        {statement.isPending ? (
          <div className="space-y-2">
            <div className="grid grid-cols-2 gap-2">
              {Array.from({ length: 4 }).map((_, index) => (
                <Skeleton key={index} className="h-14" />
              ))}
            </div>
            {Array.from({ length: 5 }).map((_, index) => (
              <Skeleton key={index} className="h-12" />
            ))}
          </div>
        ) : statement.isError ? (
          <EmptyState
            icon={Inbox}
            title="Não foi possível carregar o extrato"
            description="Verifique se o app está no ar e tente novamente."
            action={
              <Button variant="secondary" size="sm" onClick={() => void statement.refetch()}>
                Tentar novamente
              </Button>
            }
          />
        ) : (
          <>
            {totals && (
              <div className="grid grid-cols-2 gap-2">
                <TotalBox label="Saldo inicial">
                  <MoneyText value={totals.openingCents} size="sm" />
                </TotalBox>
                <TotalBox label="Saldo final">
                  <MoneyText value={totals.closingCents} size="sm" />
                </TotalBox>
                <TotalBox label="Entradas">
                  <MoneyText value={totals.incomeCents} size="sm" tone="income" />
                </TotalBox>
                <TotalBox label="Saídas">
                  <MoneyText value={-totals.expenseCents} size="sm" tone="expense" />
                </TotalBox>
              </div>
            )}

            {items.length === 0 ? (
              <EmptyState
                icon={Inbox}
                title="Nada neste período"
                description="Escolha outro mês ou registre um lançamento nesta conta."
              />
            ) : (
              <ul className="divide-y rounded-md border">
                {items.map((tx) => {
                  const signed = signedCentsForAccount(tx, current?.id ?? '');
                  return (
                    <li key={tx.id} className="flex items-start gap-3 px-3 py-2.5">
                      <div className="w-12 shrink-0 pt-0.5 text-xs text-fg-muted tabular">
                        {formatCivilDate(tx.date).slice(0, 5)}
                      </div>
                      <div className="min-w-0 flex-1">
                        <p className="truncate text-[13px] font-medium text-fg">{tx.description}</p>
                        <div className="mt-0.5 flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-fg-muted">
                          <span>
                            {tx.type === 'TRANSFER'
                              ? `${tx.account.name} → ${tx.destinationAccount?.name ?? '—'}`
                              : (tx.category?.name ?? 'Sem categoria')}
                          </span>
                          <StatusDot status={tx.status} />
                        </div>
                      </div>
                      <MoneyText
                        value={signed}
                        size="sm"
                        tone={txTypeTone(tx)}
                        sign={tx.type === 'TRANSFER' ? 'always' : 'auto'}
                        className="shrink-0 pt-0.5"
                      />
                    </li>
                  );
                })}
              </ul>
            )}
          </>
        )}
      </div>
    </Drawer>
  );
}
