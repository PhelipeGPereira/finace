import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useState, type FormEvent } from 'react';
import {
  createCardSchema,
  formatCents,
  todayCivil,
  toISO,
  type CardDto,
  type CreateCardInput,
} from '@finace/shared';
import { PageHeader } from '@/components/layout/page-header';
import { Button } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { MoneyInput } from '@/components/ui/money-input';
import { api } from '@/lib/api';
import {
  accountsQueryOptions,
  categoriesQueryOptions,
  tagsQueryOptions,
} from '@/features/finance/queries';
import { TransactionDrawer } from '@/features/transactions/transaction-drawer';

const EMPTY = { name: '', limitCents: 0, closingDay: '', dueDay: '' };

export function CardsPage() {
  const queryClient = useQueryClient();
  const cards = useQuery({ queryKey: ['cards'], queryFn: api.cards.list });
  const [form, setForm] = useState(EMPTY);
  const [error, setError] = useState('');
  const [selected, setSelected] = useState<string>();
  const [buyOn, setBuyOn] = useState('');
  const [buying, setBuying] = useState(false);
  const accounts = useQuery(accountsQueryOptions(false));
  const categories = useQuery(categoriesQueryOptions({ includeArchived: true }));
  const tags = useQuery(tagsQueryOptions());
  const [editing, setEditing] = useState<CardDto>();
  function stopEditing(): void {
    setEditing(undefined);
    setForm(EMPTY);
    setError('');
  }
  const archive = useMutation({
    mutationFn: api.cards.archive,
    onSuccess: () => {
      stopEditing();
      void queryClient.invalidateQueries();
    },
    onError: (e) => setError(e.message),
  });
  const create = useMutation({
    mutationFn: (input: CreateCardInput) =>
      editing ? api.cards.update(editing.id, input) : api.cards.create(input),
    onSuccess: () => {
      stopEditing();
      void queryClient.invalidateQueries();
    },
    onError: (e) => setError(e.message),
  });

  function submit(event: FormEvent): void {
    event.preventDefault();
    const parsed = createCardSchema.safeParse({
      ...form,
      closingDay: Number(form.closingDay),
      dueDay: Number(form.dueDay),
    });
    setError(parsed.success ? '' : 'Preencha o nome e os dias (de 1 a 31).');
    if (!parsed.success) return;
    if (
      editing &&
      editing.closingDay !== parsed.data.closingDay &&
      !window.confirm(
        'Mudar o dia de fechamento reorganiza também as faturas antigas, inclusive as pagas. Salvar?',
      )
    ) {
      return;
    }
    create.mutate(parsed.data);
  }

  return (
    <div className="space-y-6">
      <PageHeader
        title="Cartões"
        description="Cada compra entra em uma fatura. Pagar a fatura só move o dinheiro da conta: não conta como um novo gasto."
      />

      <form onSubmit={submit} className="grid items-end gap-3 sm:grid-cols-5">
        <label className="flex flex-col gap-1.5 text-[13px] text-fg-muted">
          Nome do cartão
          <Input
            placeholder="Ex.: Nubank"
            value={form.name}
            onChange={(e) => setForm({ ...form, name: e.target.value })}
          />
        </label>
        <label className="flex flex-col gap-1.5 text-[13px] text-fg-muted">
          Limite total
          <MoneyInput
            value={form.limitCents}
            onChange={(limitCents) => setForm((f) => ({ ...f, limitCents }))}
          />
        </label>
        {(['closingDay', 'dueDay'] as const).map((key) => (
          <label key={key} className="flex flex-col gap-1.5 text-[13px] text-fg-muted">
            {key === 'closingDay' ? 'Dia do fechamento' : 'Dia do vencimento'}
            <Input
              inputMode="numeric"
              placeholder={key === 'closingDay' ? 'Ex.: 25' : 'Ex.: 5'}
              value={form[key]}
              onChange={(e) => setForm({ ...form, [key]: e.target.value })}
            />
          </label>
        ))}
        <Button type="submit" loading={create.isPending}>
          {editing ? 'Salvar' : 'Adicionar'}
        </Button>
        {editing && (
          <Button type="button" variant="secondary" onClick={stopEditing}>
            Cancelar
          </Button>
        )}
      </form>
      <p className="text-xs text-fg-muted">
        Fechamento é o último dia para uma compra entrar na fatura atual. Vencimento é o dia de
        pagar essa fatura. Os dois aparecem no app ou na fatura do seu banco.
      </p>
      {error && <p className="text-[13px] text-danger">{error}</p>}

      {cards.isPending && <p className="text-fg-muted">Carregando…</p>}
      {cards.isError && <p className="text-danger">Não foi possível carregar os cartões.</p>}
      {cards.data?.length === 0 && (
        <div className="space-y-2 rounded-lg border border-dashed p-4 text-sm text-fg-muted">
          <p>
            Nenhum cartão ainda. Exemplo: “Nubank”, limite de R$ 3.000, fecha dia 25, vence dia 5.
          </p>
          <Button
            size="sm"
            variant="secondary"
            onClick={() => document.querySelector<HTMLInputElement>('form input')?.focus()}
          >
            Preencher meu cartão
          </Button>
        </div>
      )}
      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
        {cards.data?.map((card) => (
          <Card key={card.id}>
            <CardContent className="space-y-2 p-4">
              <CardFace card={card} />
              <Button
                size="sm"
                onClick={() => {
                  setBuyOn(card.accountId);
                  setBuying(true);
                }}
              >
                Anotar compra
              </Button>
              <Button variant="secondary" size="sm" onClick={() => setSelected(card.id)}>
                Ver faturas
              </Button>
              <Button
                variant="secondary"
                size="sm"
                onClick={() => {
                  setEditing(card);
                  setError('');
                  setForm({
                    name: card.name,
                    limitCents: card.limitCents,
                    closingDay: String(card.closingDay),
                    dueDay: String(card.dueDay),
                  });
                }}
              >
                Editar
              </Button>
              <Button
                variant="secondary"
                size="sm"
                onClick={() => {
                  if (window.confirm(`Arquivar o cartão ${card.name}?`)) archive.mutate(card.id);
                }}
              >
                Arquivar
              </Button>
            </CardContent>
          </Card>
        ))}
      </div>
      <TransactionDrawer
        open={buying}
        onOpenChange={(open) => {
          setBuying(open);
          if (!open) void queryClient.invalidateQueries();
        }}
        transaction={null}
        accounts={accounts.data?.items ?? []}
        categories={categories.data?.items ?? []}
        tagSuggestions={(tags.data ?? []).map((tag) => tag.name)}
        preset={{ type: 'EXPENSE', accountId: buyOn }}
      />
      {cards.data
        ?.filter((card) => card.id === selected)
        .map((card) => (
          <Invoices key={card.id} cardId={card.id} cardAccountId={card.accountId} />
        ))}
    </div>
  );
}

const br = (iso: string) => iso.split('-').reverse().join('/');

const STATUS = {
  OPEN: 'Aberta',
  CLOSED: 'Fechada',
  PARTIAL: 'Paga em parte',
  PAID: 'Paga',
  OVERDUE: 'Vencida',
};

function Invoices({ cardId, cardAccountId }: { cardId: string; cardAccountId: string }) {
  const queryClient = useQueryClient();
  const accounts = useQuery({
    queryKey: ['accounts', 'payers'],
    queryFn: () => api.accounts.list(),
  });
  const payers = accounts.data?.items.filter((a) => a.type !== 'CREDIT_CARD' && !a.archived) ?? [];
  const [accountId, setAccountId] = useState('');
  // Pagar é criar uma transferência: não é despesa e o limite volta sozinho.
  const pay = useMutation({
    mutationFn: (amountCents: number) =>
      api.transactions.create({
        type: 'TRANSFER',
        description: 'Pagamento de fatura',
        amountCents,
        date: toISO(todayCivil()),
        paidAt: new Date().toISOString(),
        accountId,
        destinationAccountId: cardAccountId,
        paymentMethod: 'TRANSFER',
      }),
    onSuccess: () => queryClient.invalidateQueries(),
  });

  const invoices = useQuery({
    queryKey: ['cards', cardId, 'invoices'],
    queryFn: () => api.cards.invoices(cardId),
    staleTime: 0,
  });

  if (invoices.isPending) return <p className="text-fg-muted">Carregando faturas…</p>;
  if (invoices.isError) return <p className="text-danger">Não foi possível carregar as faturas.</p>;
  if (invoices.data.length === 0)
    return (
      <p className="text-fg-muted">
        Nenhuma compra ainda. Registre em Lançamentos uma despesa usando este cartão.
      </p>
    );

  // Só a mais antiga em aberto recebe o botão: é nela que o pagamento entra.
  const next = [...invoices.data].reverse().find((i) => i.status !== 'PAID');

  return (
    <div className="space-y-3">
      <label className="block max-w-xs text-xs text-fg-muted">
        Pagar com
        <select
          className="h-9 w-full rounded-md border bg-surface px-3 text-sm text-fg"
          value={accountId}
          onChange={(e) => setAccountId(e.target.value)}
        >
          <option value="">Escolha a conta</option>
          {payers.map((account) => (
            <option key={account.id} value={account.id}>
              {account.name}
            </option>
          ))}
        </select>
      </label>
      {pay.isError && <p className="text-[13px] text-danger">{pay.error.message}</p>}
      {invoices.data.map((invoice) => (
        <Card key={invoice.referenceMonth}>
          <CardContent className="space-y-2 p-4">
            <p className="font-medium text-fg">
              Fatura {br(invoice.referenceMonth).slice(3)} · {formatCents(invoice.totalCents)}
            </p>
            <p className="text-xs text-fg-muted">
              {STATUS[invoice.status]} · pago {formatCents(invoice.paidCents)} · fecha{' '}
              {br(invoice.closingDate)} · vence {br(invoice.dueDate)}
            </p>
            {invoice === next && (
              <Button
                size="sm"
                disabled={!accountId}
                loading={pay.isPending}
                onClick={() => pay.mutate(invoice.totalCents - invoice.paidCents)}
              >
                Pagar {formatCents(invoice.totalCents - invoice.paidCents)}
              </Button>
            )}
            <ul className="text-[13px] text-fg-muted">
              {invoice.items.map((item, index) => (
                <li key={index} className="flex justify-between gap-3">
                  <span>
                    {br(item.date)} · {item.description}
                  </span>
                  <span>{formatCents(item.amountCents)}</span>
                </li>
              ))}
            </ul>
          </CardContent>
        </Card>
      ))}
    </div>
  );
}

// Cor estável por cartão, escura o bastante para texto branco.
const CARD_COLORS = ['#4c1d95', '#1e3a8a', '#134e4a', '#7c2d12', '#831843', '#1f2937'];

function CardFace({ card }: { card: CardDto }) {
  const used = Math.max(0, card.limitCents - card.availableCents);
  const percent = card.limitCents > 0 ? Math.min(100, (used / card.limitCents) * 100) : 0;
  const seed = [...card.id].reduce((total, char) => total + char.charCodeAt(0), 0);

  return (
    <div
      className="space-y-4 rounded-lg p-4 text-white"
      style={{ backgroundColor: CARD_COLORS[seed % CARD_COLORS.length] }}
    >
      <div className="flex justify-between gap-3">
        <p className="font-semibold">{card.name}</p>
        <p className="text-xs">
          Fecha dia {card.closingDay} · vence dia {card.dueDay}
        </p>
      </div>
      <div>
        <p className="text-xs">Disponível</p>
        <p className="text-2xl font-semibold tabular-nums">{formatCents(card.availableCents)}</p>
      </div>
      <div className="space-y-1">
        <div
          role="progressbar"
          aria-label="Limite usado"
          aria-valuenow={Math.round(percent)}
          aria-valuemin={0}
          aria-valuemax={100}
          className="h-2 overflow-hidden rounded-full bg-white/25"
        >
          <div className="h-full bg-white" style={{ width: `${percent}%` }} />
        </div>
        <p className="text-xs">
          {formatCents(used)} usados de {formatCents(card.limitCents)}
        </p>
      </div>
    </div>
  );
}
