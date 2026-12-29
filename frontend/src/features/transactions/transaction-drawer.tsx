import { useEffect, useRef } from 'react';
import { useForm, type Path } from 'react-hook-form';
import { ArrowDownLeft, ArrowLeftRight, ArrowUpRight, Copy, Trash2 } from 'lucide-react';
import { toast } from 'sonner';
import {
  createTransactionSchema,
  PAYMENT_METHODS,
  PAYMENT_METHOD_LABELS,
  toISO,
  todayCivil,
  TX_TYPE_LABELS,
  updateTransactionSchema,
  type AccountDto,
  type CategoryDto,
  type PaymentMethod,
  type TransactionDto,
  type TxType,
} from '@finace/shared';
import { Button } from '@/components/ui/button';
import { Checkbox } from '@/components/ui/checkbox';
import { Drawer } from '@/components/ui/drawer';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { MoneyInput } from '@/components/ui/money-input';
import { Select } from '@/components/ui/select';
import { TagInput } from '@/components/ui/tag-input';
import { Textarea } from '@/components/ui/textarea';
import { cn } from '@/lib/cn';
import { categoriesForKind, findCategoryKind } from '@/features/categories/category-utils';
import { applyApiError } from '@/features/finance/errors';
import {
  useCreateTransaction,
  useDeletePurchase,
  useDeleteTransaction,
  useDuplicateTransaction,
  useRestoreTransaction,
  useUpdateTransaction,
} from '@/features/finance/hooks';

interface TxFormValues {
  type: TxType;
  description: string;
  amountCents: number;
  date: string;
  installments: number;
  dueDate: string;
  paid: boolean;
  accountId: string;
  destinationAccountId: string;
  categoryId: string;
  paymentMethod: PaymentMethod;
  tagNames: string[];
  notes: string;
}

const TYPE_OPTIONS: Array<{ value: TxType; icon: typeof ArrowDownLeft }> = [
  { value: 'INCOME', icon: ArrowDownLeft },
  { value: 'EXPENSE', icon: ArrowUpRight },
  { value: 'TRANSFER', icon: ArrowLeftRight },
];

function defaultsFor(transaction: TransactionDto | null, accounts: AccountDto[]): TxFormValues {
  const usable = accounts.filter((account) => !account.archived);
  const fallback = usable[0]?.id ?? '';

  if (!transaction) {
    return {
      type: 'EXPENSE',
      description: '',
      amountCents: 0,
      date: toISO(todayCivil()),
      installments: 1,
      dueDate: '',
      paid: false,
      accountId: fallback,
      destinationAccountId: '',
      categoryId: '',
      paymentMethod: 'PIX',
      tagNames: [],
      notes: '',
    };
  }

  return {
    type: transaction.type,
    description: transaction.description,
    amountCents: transaction.amountCents,
    date: transaction.date,
    installments: 1,
    dueDate: transaction.dueDate ?? '',
    paid: transaction.paidAt !== null,
    accountId: transaction.accountId,
    destinationAccountId: transaction.destinationAccountId ?? '',
    categoryId: transaction.category?.id ?? '',
    paymentMethod: transaction.paymentMethod,
    tagNames: transaction.tags.map((tag) => tag.name),
    notes: transaction.notes ?? '',
  };
}

function paidLabel(type: TxType): string {
  if (type === 'INCOME') return 'Já foi recebido';
  if (type === 'TRANSFER') return 'Transferência concluída';
  return 'Já foi pago';
}

export function TransactionDrawer({
  open,
  onOpenChange,
  transaction,
  accounts,
  categories,
  tagSuggestions,
  preset,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  transaction: TransactionDto | null;
  accounts: AccountDto[];
  categories: CategoryDto[];
  tagSuggestions: string[];
  /** Tipo e conta já escolhidos, para atalhos que abrem um lançamento novo. */
  preset?: { type: TxType; accountId: string };
}) {
  const editing = Boolean(transaction);
  const create = useCreateTransaction();
  const update = useUpdateTransaction();
  const remove = useDeleteTransaction();
  const removePurchase = useDeletePurchase();
  const restore = useRestoreTransaction();
  const duplicate = useDuplicateTransaction();
  const idempotencyKey = useRef<string | null>(null);

  const {
    register,
    handleSubmit,
    reset,
    setValue,
    setError,
    watch,
    formState: { errors, isSubmitting },
  } = useForm<TxFormValues>({ defaultValues: defaultsFor(transaction, accounts) });

  // Reinicia só ao abrir ou trocar de lançamento. Depender de `accounts`
  // faria um refetch em segundo plano apagar o que está sendo digitado.
  const formKey = `${open}:${transaction?.id ?? 'new'}:${preset?.type}:${preset?.accountId}`;
  useEffect(() => {
    if (!open) return;
    reset({ ...defaultsFor(transaction, accounts), ...preset });
    idempotencyKey.current = transaction ? null : crypto.randomUUID();
  }, [formKey, reset]);

  const type = watch('type');
  const accountId = watch('accountId');
  const categoryId = watch('categoryId');
  const amountCents = watch('amountCents') ?? 0;
  const tagNames = watch('tagNames') ?? [];
  const notes = watch('notes') ?? '';

  const accountOptions = accounts.filter(
    (account) => !account.archived || account.id === transaction?.accountId,
  );
  const categoryOptions = categoriesForKind(
    categories,
    type === 'INCOME' ? 'INCOME' : 'EXPENSE',
  ).filter(({ category }) => !category.archived || category.id === transaction?.category?.id);
  const onCard =
    type === 'EXPENSE' &&
    accounts.find((account) => account.id === accountId)?.type === 'CREDIT_CARD';
  const canSplit =
    !editing &&
    type === 'EXPENSE' &&
    accounts.find((account) => account.id === accountId)?.type === 'CREDIT_CARD';
  const destinationOptions = accountOptions.filter((account) => account.id !== accountId);

  function handleTypeChange(next: TxType): void {
    setValue('type', next);

    if (next === 'TRANSFER') {
      setValue('paid', true);
      setValue('categoryId', '');
      return;
    }

    setValue('paid', false);
    const kind = findCategoryKind(categories, categoryId);
    if (kind && kind !== next) setValue('categoryId', '');
    setValue('destinationAccountId', '');
  }

  function reportIssues(issues: ReadonlyArray<{ path: PropertyKey[]; message: string }>): void {
    for (const issue of issues) {
      const field = issue.path[0];
      if (typeof field === 'string') {
        setError(field as Path<TxFormValues>, { message: issue.message });
      }
    }
  }

  async function onSubmit(values: TxFormValues): Promise<void> {
    const base = {
      type: values.type,
      description: values.description,
      amountCents: values.amountCents,
      date: values.date,
      dueDate: values.dueDate || null,
      paidAt: values.paid ? (transaction?.paidAt ?? new Date().toISOString()) : null,
      accountId: values.accountId,
      destinationAccountId: values.type === 'TRANSFER' ? values.destinationAccountId || null : null,
      categoryId: values.type === 'TRANSFER' ? null : values.categoryId || null,
      paymentMethod: values.paymentMethod,
      notes: values.notes.trim() || null,
      tagNames: values.tagNames,
      installments: canSplit ? values.installments : undefined,
    };

    try {
      if (transaction) {
        const parsed = updateTransactionSchema.safeParse({
          ...base,
          expectedUpdatedAt: transaction.updatedAt,
        });
        if (!parsed.success) {
          reportIssues(parsed.error.issues);
          return;
        }
        await update.mutateAsync({ id: transaction.id, input: parsed.data });
        toast.success('Lançamento atualizado.');
      } else {
        const parsed = createTransactionSchema.safeParse(base);
        if (!parsed.success) {
          reportIssues(parsed.error.issues);
          return;
        }
        const key = idempotencyKey.current ?? crypto.randomUUID();
        await create.mutateAsync({ input: parsed.data, idempotencyKey: key });
        idempotencyKey.current = null;
        toast.success('Lançamento criado.');
      }
      onOpenChange(false);
    } catch (error) {
      applyApiError(error, setError);
    }
  }

  async function handleDelete(): Promise<void> {
    if (!transaction) return;
    try {
      await remove.mutateAsync(transaction.id);
      onOpenChange(false);
      toast('Lançamento excluído.', {
        description: transaction.description,
        action: {
          label: 'Desfazer',
          onClick: () => void restore.mutateAsync(transaction.id),
        },
      });
    } catch {
      toast.error('Não foi possível excluir agora.');
    }
  }

  async function handleDeletePurchase(): Promise<void> {
    if (!transaction) return;
    try {
      const { ids } = await removePurchase.mutateAsync(transaction.id);
      onOpenChange(false);
      toast(`Compra excluída (${ids.length} parcelas).`, {
        action: {
          label: 'Desfazer',
          onClick: () => void Promise.all(ids.map((id) => restore.mutateAsync(id))),
        },
      });
    } catch {
      toast.error('Não foi possível excluir agora.');
    }
  }

  async function handleDuplicate(): Promise<void> {
    if (!transaction) return;
    try {
      await duplicate.mutateAsync({ id: transaction.id });
      toast.success('Cópia criada como pendente, com a data de hoje.');
    } catch {
      toast.error('Não foi possível duplicar agora.');
    }
  }

  return (
    <Drawer
      open={open}
      onOpenChange={onOpenChange}
      title={editing ? 'Editar lançamento' : 'Novo lançamento'}
      description={
        editing
          ? 'Alterações recalculam o saldo das contas envolvidas.'
          : 'Atalho: N abre este formulário de qualquer ponto da lista.'
      }
      footer={
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-1">
            {editing && (
              <>
                <Button
                  variant="ghost"
                  size="sm"
                  loading={duplicate.isPending}
                  onClick={() => void handleDuplicate()}
                >
                  <Copy aria-hidden />
                  Duplicar
                </Button>
                <Button
                  variant="ghost"
                  size="sm"
                  className="text-danger hover:bg-danger/10 hover:text-danger"
                  loading={remove.isPending}
                  onClick={() => void handleDelete()}
                >
                  <Trash2 aria-hidden />
                  Excluir
                </Button>
                {(transaction?.installmentTotal ?? 0) > 1 && (
                  <Button
                    type="button"
                    variant="ghost"
                    size="sm"
                    className="text-danger hover:bg-danger/10 hover:text-danger"
                    loading={removePurchase.isPending}
                    onClick={() => void handleDeletePurchase()}
                  >
                    Excluir compra inteira
                  </Button>
                )}
              </>
            )}
          </div>
          <div className="flex items-center gap-2">
            <Button variant="secondary" onClick={() => onOpenChange(false)}>
              Cancelar
            </Button>
            <Button
              type="submit"
              form="transaction-form"
              loading={create.isPending || update.isPending || isSubmitting}
            >
              {editing ? 'Salvar alterações' : 'Criar lançamento'}
            </Button>
          </div>
        </div>
      }
    >
      <form
        id="transaction-form"
        onSubmit={handleSubmit(onSubmit)}
        className="space-y-4"
        noValidate
      >
        <div className="space-y-1.5">
          <Label htmlFor="tx-type">Tipo</Label>
          <div
            id="tx-type"
            role="radiogroup"
            aria-label="Tipo de lançamento"
            className="grid grid-cols-3 gap-1 rounded-md border bg-surface p-1"
          >
            {TYPE_OPTIONS.map((option) => {
              const selected = type === option.value;
              return (
                <button
                  key={option.value}
                  type="button"
                  role="radio"
                  aria-checked={selected}
                  onClick={() => handleTypeChange(option.value)}
                  className={cn(
                    'flex items-center justify-center gap-1.5 rounded px-2 py-1.5 text-[13px] font-medium transition-colors',
                    selected
                      ? 'bg-accent text-accent-fg'
                      : 'text-fg-muted hover:bg-surface-2 hover:text-fg',
                  )}
                >
                  <option.icon className="size-3.5" aria-hidden />
                  {TX_TYPE_LABELS[option.value]}
                </button>
              );
            })}
          </div>
        </div>

        <div className="space-y-1.5">
          <Label htmlFor="tx-description">Descrição</Label>
          <Input
            id="tx-description"
            autoFocus
            placeholder="Mercado, salário, aluguel…"
            invalid={Boolean(errors.description)}
            aria-describedby={errors.description ? 'tx-description-error' : undefined}
            {...register('description')}
          />
          {errors.description && (
            <p id="tx-description-error" className="text-xs text-danger">
              {errors.description.message}
            </p>
          )}
        </div>

        <div className="grid gap-3 sm:grid-cols-2">
          <div className="space-y-1.5">
            <Label htmlFor="tx-amount">Valor</Label>
            <MoneyInput
              id="tx-amount"
              value={amountCents}
              invalid={Boolean(errors.amountCents)}
              onChange={(cents) => setValue('amountCents', cents, { shouldValidate: false })}
            />
            {errors.amountCents && (
              <p className="text-xs text-danger">{errors.amountCents.message}</p>
            )}
          </div>

          <div className="space-y-1.5">
            <Label htmlFor="tx-date">Data</Label>
            <Input id="tx-date" type="date" invalid={Boolean(errors.date)} {...register('date')} />
            {errors.date && <p className="text-xs text-danger">{errors.date.message}</p>}
          </div>

          {canSplit && (
            <div className="space-y-1.5">
              <Label htmlFor="tx-installments">Parcelas</Label>
              <Input
                id="tx-installments"
                type="number"
                min={1}
                max={60}
                {...register('installments', { valueAsNumber: true })}
              />
              <p className="text-xs text-fg-muted">
                Deixe 1 para compra à vista. O valor acima é o total: o app divide uma parcela por
                fatura.
              </p>
              {errors.installments && (
                <p className="text-xs text-danger">{errors.installments.message}</p>
              )}
            </div>
          )}
        </div>

        <div className="space-y-3 rounded-md border bg-surface-2/30 p-3">
          {onCard ? (
            <p className="text-[13px] text-fg-muted">
              Compra no cartão: o pagamento é feito pela fatura, na tela Cartões.
            </p>
          ) : (
            <>
              <label className="flex cursor-pointer select-none items-center gap-2 text-[13px] text-fg">
                <Checkbox {...register('paid')} />
                {paidLabel(type)}
              </label>
              <p className="text-xs text-fg-muted">
                Marque se o dinheiro já saiu ou entrou. Desmarcado, fica como pendente.
              </p>
            </>
          )}

          {type !== 'TRANSFER' && (
            <div className="space-y-1.5">
              <Label htmlFor="tx-due">Vencimento</Label>
              <Input
                id="tx-due"
                type="date"
                invalid={Boolean(errors.dueDate)}
                {...register('dueDate')}
              />
              <p className="text-xs text-fg-muted">
                Opcional. É o último dia para pagar ou receber. Em branco, vale a data do
                lançamento.
              </p>
              {errors.dueDate && <p className="text-xs text-danger">{errors.dueDate.message}</p>}
            </div>
          )}
        </div>

        <div
          className={cn('grid gap-3', type === 'TRANSFER' ? 'sm:grid-cols-2' : 'sm:grid-cols-1')}
        >
          <div className="space-y-1.5">
            <Label htmlFor="tx-account">{type === 'TRANSFER' ? 'Conta de origem' : 'Conta'}</Label>
            <Select id="tx-account" invalid={Boolean(errors.accountId)} {...register('accountId')}>
              {accountOptions.map((account) => (
                <option key={account.id} value={account.id}>
                  {account.name}
                </option>
              ))}
            </Select>
            {errors.accountId && <p className="text-xs text-danger">{errors.accountId.message}</p>}
          </div>

          {type === 'TRANSFER' && (
            <div className="space-y-1.5">
              <Label htmlFor="tx-destination">Conta de destino</Label>
              <Select
                id="tx-destination"
                invalid={Boolean(errors.destinationAccountId)}
                {...register('destinationAccountId')}
              >
                <option value="">Selecione…</option>
                {destinationOptions.map((account) => (
                  <option key={account.id} value={account.id}>
                    {account.name}
                  </option>
                ))}
              </Select>
              {errors.destinationAccountId && (
                <p className="text-xs text-danger">{errors.destinationAccountId.message}</p>
              )}
            </div>
          )}
        </div>

        {type !== 'TRANSFER' && (
          <div className="grid gap-3 sm:grid-cols-2">
            <div className="space-y-1.5">
              <Label htmlFor="tx-category">Categoria</Label>
              <Select
                id="tx-category"
                invalid={Boolean(errors.categoryId)}
                {...register('categoryId')}
              >
                <option value="">Sem categoria</option>
                {categoryOptions.map(({ category, parentName }) => (
                  <option key={category.id} value={category.id}>
                    {parentName ? `\u00A0\u00A0${category.name} · ${parentName}` : category.name}
                  </option>
                ))}
              </Select>
              {errors.categoryId && (
                <p className="text-xs text-danger">{errors.categoryId.message}</p>
              )}
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="tx-method">Forma de pagamento</Label>
              <Select id="tx-method" {...register('paymentMethod')}>
                {PAYMENT_METHODS.map((method) => (
                  <option key={method} value={method}>
                    {PAYMENT_METHOD_LABELS[method]}
                  </option>
                ))}
              </Select>
              <p className="text-xs text-fg-muted">
                Só para você se organizar: quem muda o saldo é a conta escolhida.
              </p>
            </div>
          </div>
        )}

        <div className="space-y-1.5">
          <Label htmlFor="tx-tags">Tags</Label>
          <TagInput
            id="tx-tags"
            value={tagNames}
            suggestions={tagSuggestions}
            onChange={(tags) => setValue('tagNames', tags)}
          />
        </div>

        <div className="space-y-1.5">
          <Label htmlFor="tx-notes">Observações</Label>
          <Textarea
            id="tx-notes"
            rows={3}
            placeholder="Opcional"
            value={notes}
            invalid={Boolean(errors.notes)}
            onChange={(event) => setValue('notes', event.target.value)}
          />
          {errors.notes && <p className="text-xs text-danger">{errors.notes.message}</p>}
        </div>
      </form>
    </Drawer>
  );
}
