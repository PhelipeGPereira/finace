import { Link } from '@tanstack/react-router';
import { formatCents } from '@finace/shared';
import { TransactionDrawer } from '@/features/transactions/transaction-drawer';
import { useQuery } from '@tanstack/react-query';
import {
  Archive,
  ArchiveRestore,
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
import {
  accountsQueryOptions,
  categoriesQueryOptions,
  tagsQueryOptions,
} from '@/features/finance/queries';
import { cn } from '@/lib/cn';
import { AccountDialog } from './account-dialog';
import { StatementDrawer } from './statement-drawer';

function AccountCard({
  account,
  onEdit,
  onStatement,
  onRecord,
  canTransfer,
}: {
  onRecord: (type: 'EXPENSE' | 'INCOME' | 'TRANSFER') => void;
  canTransfer: boolean;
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

      {!account.archived && (
        <div className="mt-3 flex flex-wrap gap-2">
          <Button size="sm" onClick={() => onRecord('EXPENSE')}>
            Anotar gasto
          </Button>
          <Button size="sm" variant="secondary" onClick={() => onRecord('INCOME')}>
            Recebi
          </Button>
          <Button
            size="sm"
            variant="secondary"
            disabled={!canTransfer}
            title={canTransfer ? undefined : 'Crie outra conta para transferir.'}
            onClick={() => onRecord('TRANSFER')}
          >
            Transferir
          </Button>
        </div>
      )}

      <div className="mt-2 flex justify-end gap-1">
        <Button variant="ghost" size="sm" onClick={onEdit}>
          <Pencil aria-hidden />
          Editar
        </Button>
        <Button
          variant="ghost"
          size="sm"
          loading={archive.isPending}
          onClick={() => void toggleArchived()}
        >
          {account.archived ? <ArchiveRestore aria-hidden /> : <Archive aria-hidden />}
          {account.archived ? 'Restaurar' : 'Arquivar'}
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
  onRecord,
}: {
  onRecord: (account: AccountDto, type: 'EXPENSE' | 'INCOME' | 'TRANSFER') => void;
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
              onRecord={(type) => onRecord(account, type)}
              canTransfer={accounts.filter((item) => !item.archived).length > 1}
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
  const categories = useQuery(categoriesQueryOptions({ includeArchived: true }));
  const tags = useQuery(tagsQueryOptions());
  const [preset, setPreset] = useState<{
    type: 'EXPENSE' | 'INCOME' | 'TRANSFER';
    accountId: string;
  }>();
  const [recording, setRecording] = useState(false);

  function openCreate(): void {
    setEditing(null);
    setDialogOpen(true);
  }

  function openEdit(account: AccountDto): void {
    setEditing(account);
    setDialogOpen(true);
  }

  const items = accounts.data?.items ?? [];
  const regular = items.filter((account) => account.type !== 'CREDIT_CARD');
  const hasAny = regular.length > 0;
  const active = items.filter((account) => !account.archived);
  const sum = (list: AccountDto[]) => list.reduce((total, a) => total + a.balanceCents, 0);
  const balanceCents = sum(active.filter((a) => a.type !== 'CREDIT_CARD'));
  const cardDebtCents = -sum(active.filter((a) => a.type === 'CREDIT_CARD'));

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

      <KpiCard
        label="Você tem nas contas"
        valueCents={accounts.data ? balanceCents : undefined}
        tone={balanceCents < 0 ? 'expense' : 'neutral'}
        hint={
          cardDebtCents > 0
            ? `Você ainda deve ${formatCents(cardDebtCents)} no cartão.`
            : 'Soma de todas as contas ativas.'
        }
      />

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
          description="Verifique se o app está no ar e tente novamente."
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
            title={includeArchived ? 'Nenhuma conta cadastrada' : 'Onde está o seu dinheiro?'}
            description="1. Crie uma conta para cada lugar (banco, poupança, carteira) com o saldo de hoje. 2. Em Lançamentos, registre o que entrar e sair. 3. O app atualiza o saldo sozinho. Ele não se conecta ao seu banco."
            action={
              <Button size="sm" onClick={openCreate}>
                <Plus aria-hidden />
                Criar minha primeira conta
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
            onRecord={(account, type) => {
              setPreset({ type, accountId: account.id });
              setRecording(true);
            }}
          />
          <p className="text-[13px] text-fg-muted">
            Procurando seus cartões?{' '}
            <Link to="/cartoes" className="text-fg underline">
              Abrir Cartões
            </Link>
          </p>
          <p className="text-xs text-fg-muted">
            O saldo muda quando você registra algo em Lançamentos. Para passar dinheiro de uma conta
            a outra, use uma transferência.
          </p>
        </div>
      )}

      <AccountDialog open={dialogOpen} onOpenChange={setDialogOpen} account={editing} />
      <TransactionDrawer
        open={recording}
        onOpenChange={setRecording}
        transaction={null}
        accounts={items}
        categories={categories.data?.items ?? []}
        tagSuggestions={(tags.data ?? []).map((tag) => tag.name)}
        preset={preset}
      />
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
