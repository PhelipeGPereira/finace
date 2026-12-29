import { useQuery } from '@tanstack/react-query';
import {
  Archive,
  ArchiveRestore,
  CreditCard,
  Pencil,
  Plus,
  RefreshCw,
  ScrollText,
  TriangleAlert,
  Wallet,
} from 'lucide-react';
import { useState } from 'react';
import { toast } from 'sonner';
import { ACCOUNT_TYPE_LABELS, type AccountDto } from '@finace/shared';
import { PageHeader } from '@/components/layout/page-header';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { Checkbox } from '@/components/ui/checkbox';
import { EmptyState } from '@/components/ui/empty-state';
import { KpiCard } from '@/components/ui/kpi-card';
import { MoneyText } from '@/components/ui/money-text';
import { Skeleton } from '@/components/ui/skeleton';
import { AccountAvatar } from '@/features/finance/account-avatar';
import { useArchiveAccount } from '@/features/finance/hooks';
import { accountsQueryOptions } from '@/features/finance/queries';
import { cn } from '@/lib/cn';
import { AccountDialog } from './account-dialog';
import { StatementDrawer } from './statement-drawer';

function AccountCard({
  account,
  onEdit,
  onStatement,
}: {
  account: AccountDto;
  onEdit: () => void;
  onStatement: () => void;
}) {
  const archive = useArchiveAccount();
  const isCard = account.type === 'CREDIT_CARD';

  async function toggleArchived(): Promise<void> {
    const next = !account.archived;
    try {
      await archive.mutateAsync({ id: account.id, archived: next });
      toast(next ? 'Conta arquivada.' : 'Conta restaurada.', {
        description: account.name,
        action: {
          label: 'Desfazer',
          onClick: () => void archive.mutateAsync({ id: account.id, archived: !next }),
        },
      });
    } catch {
      toast.error('Não foi possível alterar o arquivamento agora.');
    }
  }

  return (
    <Card className={cn('flex flex-col p-4', account.archived && 'opacity-60')}>
      <div className="flex items-start gap-3">
        <AccountAvatar type={account.type} color={account.color} />

        <div className="min-w-0 flex-1">
          <div className="flex items-center gap-2">
            <p className="truncate text-sm font-medium text-fg">{account.name}</p>
            {account.archived && (
              <Badge variant="outline" className="shrink-0">
                Arquivada
              </Badge>
            )}
          </div>
          <p className="truncate text-xs text-fg-muted">
            {ACCOUNT_TYPE_LABELS[account.type]}
            {account.institution ? ` · ${account.institution}` : ''}
          </p>
        </div>

        <div className="flex shrink-0 items-center">
          <Button
            variant="ghost"
            size="icon"
            className="size-8"
            aria-label={`Editar ${account.name}`}
            onClick={onEdit}
          >
            <Pencil aria-hidden />
          </Button>
          <Button
            variant="ghost"
            size="icon"
            className="size-8"
            aria-label={account.archived ? `Restaurar ${account.name}` : `Arquivar ${account.name}`}
            loading={archive.isPending}
            onClick={() => void toggleArchived()}
          >
            {account.archived ? <ArchiveRestore aria-hidden /> : <Archive aria-hidden />}
          </Button>
        </div>
      </div>

      <div className="mt-3 flex items-end justify-between gap-3">
        <div>
          <p className="text-xs text-fg-muted">{isCard ? 'Dívida atual' : 'Saldo atual'}</p>
          <MoneyText
            value={account.balanceCents}
            size="lg"
            tone={account.balanceCents < 0 ? 'expense' : 'neutral'}
          />
        </div>
        <Button variant="secondary" size="sm" onClick={onStatement}>
          <ScrollText aria-hidden />
          Extrato
        </Button>
      </div>
    </Card>
  );
}

function AccountGroup({
  title,
  accounts,
  emptyLabel,
  onEdit,
  onStatement,
}: {
  title: string;
  accounts: AccountDto[];
  emptyLabel: string;
  onEdit: (account: AccountDto) => void;
  onStatement: (account: AccountDto) => void;
}) {
  return (
    <section className="space-y-3">
      <h2 className="text-[13px] font-medium uppercase tracking-wide text-fg-muted">{title}</h2>
      {accounts.length === 0 ? (
        <p className="rounded-lg border border-dashed px-4 py-6 text-center text-[13px] text-fg-muted">
          {emptyLabel}
        </p>
      ) : (
        <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
          {accounts.map((account) => (
            <AccountCard
              key={account.id}
              account={account}
              onEdit={() => onEdit(account)}
              onStatement={() => onStatement(account)}
            />
          ))}
        </div>
      )}
    </section>
  );
}

export function AccountsPage() {
  const [includeArchived, setIncludeArchived] = useState(false);
  const [dialogOpen, setDialogOpen] = useState(false);
  const [editing, setEditing] = useState<AccountDto | null>(null);
  const [statementFor, setStatementFor] = useState<AccountDto | null>(null);

  const accounts = useQuery(accountsQueryOptions(includeArchived));

  function openCreate(): void {
    setEditing(null);
    setDialogOpen(true);
  }

  function openEdit(account: AccountDto): void {
    setEditing(account);
    setDialogOpen(true);
  }

  const items = accounts.data?.items ?? [];
  const totals = accounts.data?.totals;
  const regular = items.filter((account) => account.type !== 'CREDIT_CARD');
  const cards = items.filter((account) => account.type === 'CREDIT_CARD');
  const hasAny = items.length > 0;

  return (
    <div className="space-y-6">
      <PageHeader
        title="Contas"
        description="Onde seu dinheiro fica: banco, poupança e carteira. Cadastre uma vez e consulte o saldo."
        actions={
          <>
            <label className="flex cursor-pointer select-none items-center gap-2 text-[13px] text-fg-muted">
              <Checkbox
                checked={includeArchived}
                onChange={(event) => setIncludeArchived(event.target.checked)}
              />
              Mostrar arquivadas
            </label>
            <Button onClick={openCreate}>
              <Plus aria-hidden />
              Nova conta
            </Button>
          </>
        }
      />

      <div className="grid gap-3 sm:grid-cols-3">
        <KpiCard
          label="Contas menos cartões"
          valueCents={totals?.netCents}
          hint="O que há nas contas, descontando o que se deve no cartão."
        />
        <KpiCard
          label="Disponível"
          valueCents={totals?.assetsCents}
          tone="income"
          hint="Soma dos saldos positivos."
        />
        <KpiCard
          label="Dívidas"
          valueCents={totals ? -totals.liabilitiesCents : undefined}
          tone={totals && totals.liabilitiesCents > 0 ? 'expense' : 'muted'}
          hint="Cartões e contas com saldo negativo."
        />
      </div>

      {accounts.isPending ? (
        <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
          {Array.from({ length: 3 }).map((_, index) => (
            <Skeleton key={index} className="h-32" />
          ))}
        </div>
      ) : accounts.isError ? (
        <EmptyState
          icon={TriangleAlert}
          title="Não foi possível carregar as contas"
          description="Verifique a conexão com a API e tente novamente."
          action={
            <Button variant="secondary" size="sm" onClick={() => void accounts.refetch()}>
              <RefreshCw aria-hidden />
              Tentar novamente
            </Button>
          }
        />
      ) : !hasAny ? (
        <div className="rounded-lg border border-dashed">
          <EmptyState
            icon={Wallet}
            title={includeArchived ? 'Nenhuma conta cadastrada' : 'Comece pela sua primeira conta'}
            description="Conta corrente, poupança, carteira ou cartão. O saldo inicial pode ser o de hoje; a partir daí tudo é calculado pelos lançamentos."
            action={
              <Button size="sm" onClick={openCreate}>
                <Plus aria-hidden />
                Criar conta
              </Button>
            }
          />
        </div>
      ) : (
        <div className="space-y-6">
          <AccountGroup
            title="Contas e carteiras"
            accounts={regular}
            emptyLabel="Nenhuma conta ativa. Crie uma conta corrente, poupança ou carteira."
            onEdit={openEdit}
            onStatement={setStatementFor}
          />
          <AccountGroup
            title="Cartões de crédito"
            accounts={cards}
            emptyLabel="Nenhum cartão cadastrado. Cartões entram como conta do tipo cartão de crédito."
            onEdit={openEdit}
            onStatement={setStatementFor}
          />
          <p className="flex items-center gap-2 text-xs text-fg-muted">
            <CreditCard className="size-3.5" aria-hidden />
            Fatura, limite e parcelamento chegam na F2. Por enquanto o cartão aparece como conta com
            saldo negativo.
          </p>
        </div>
      )}

      <AccountDialog open={dialogOpen} onOpenChange={setDialogOpen} account={editing} />
      <StatementDrawer
        account={statementFor}
        open={Boolean(statementFor)}
        onOpenChange={(open) => {
          if (!open) setStatementFor(null);
        }}
      />
    </div>
  );
}
