import { zodResolver } from '@hookform/resolvers/zod';
import { useEffect } from 'react';
import { useForm } from 'react-hook-form';
import { toast } from 'sonner';
import type { z } from 'zod';
import {
  ACCOUNT_TYPES,
  ACCOUNT_TYPE_LABELS,
  createAccountSchema,
  toISO,
  todayCivil,
  type AccountDto,
} from '@finace/shared';
import { Button } from '@/components/ui/button';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { MoneyInput } from '@/components/ui/money-input';
import { Select } from '@/components/ui/select';
import { cn } from '@/lib/cn';
import { applyApiError } from '@/features/finance/errors';
import { useCreateAccount, useUpdateAccount } from '@/features/finance/hooks';

type AccountFormValues = z.input<typeof createAccountSchema>;

const COLORS = [
  '#6366f1',
  '#0ea5e9',
  '#10b981',
  '#f59e0b',
  '#f43f5e',
  '#8b5cf6',
  '#14b8a6',
  '#64748b',
] as const;

function defaultsFor(account: AccountDto | null): AccountFormValues {
  return {
    name: account?.name ?? '',
    type: account?.type ?? 'CHECKING',
    institution: account?.institution ?? '',
    openingBalanceCents: account?.openingBalanceCents ?? 0,
    openingDate: account?.openingDate ?? toISO(todayCivil()),
    color: account?.color ?? undefined,
    icon: account?.icon ?? undefined,
  };
}

export function AccountDialog({
  open,
  onOpenChange,
  account,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  account?: AccountDto | null;
}) {
  const editing = Boolean(account);
  const create = useCreateAccount();
  const update = useUpdateAccount();

  const {
    register,
    handleSubmit,
    reset,
    setValue,
    setError,
    watch,
    formState: { errors, isSubmitting },
  } = useForm<AccountFormValues>({
    resolver: zodResolver(createAccountSchema),
    defaultValues: defaultsFor(account ?? null),
  });

  useEffect(() => {
    if (open) reset(defaultsFor(account ?? null));
  }, [open, account, reset]);

  const type = watch('type');
  const color = watch('color');
  const balance = watch('openingBalanceCents') ?? 0;
  const isCard = type === 'CREDIT_CARD';

  async function onSubmit(values: AccountFormValues): Promise<void> {
    try {
      const parsed = createAccountSchema.parse(values);
      if (account) {
        await update.mutateAsync({ id: account.id, input: parsed });
        toast.success('Conta atualizada.');
      } else {
        await create.mutateAsync(parsed);
        toast.success('Conta criada.');
      }
      onOpenChange(false);
    } catch (error) {
      applyApiError(error, setError);
    }
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>{editing ? 'Editar conta' : 'Nova conta'}</DialogTitle>
          <DialogDescription>
            {editing
              ? 'Mudar o saldo inicial recalcula o saldo atual, mas não altera o histórico.'
              : 'Cadastre cada lugar onde você guarda dinheiro. Basta dar um nome e dizer quanto há nele hoje.'}
          </DialogDescription>
        </DialogHeader>

        <form id="account-form" onSubmit={handleSubmit(onSubmit)} className="space-y-4" noValidate>
          <div className="space-y-1.5">
            <Label htmlFor="account-name">Que nome você dá a ela?</Label>
            <Input
              id="account-name"
              autoFocus
              placeholder="Ex.: Nubank, Itaú, Carteira"
              invalid={Boolean(errors.name)}
              aria-describedby={errors.name ? 'account-name-error' : undefined}
              {...register('name')}
            />
            {errors.name && (
              <p id="account-name-error" className="text-xs text-danger">
                {errors.name.message}
              </p>
            )}
          </div>

          <div className="grid gap-3 sm:grid-cols-2">
            <div className="space-y-1.5">
              <Label htmlFor="account-type">Que tipo é?</Label>
              <Select id="account-type" {...register('type')}>
                {ACCOUNT_TYPES.filter((value) => value !== 'CREDIT_CARD' || isCard).map((value) => (
                  <option key={value} value={value}>
                    {ACCOUNT_TYPE_LABELS[value]}
                  </option>
                ))}
              </Select>
              {!editing && (
                <p className="text-xs text-fg-muted">Cartão de crédito se cadastra em Cartões.</p>
              )}
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="account-institution">Instituição</Label>
              <Input
                id="account-institution"
                placeholder="Opcional"
                invalid={Boolean(errors.institution)}
                {...register('institution')}
              />
            </div>
          </div>

          <div className="grid gap-3 sm:grid-cols-2">
            <div className="space-y-1.5">
              <Label htmlFor="account-balance">Quanto havia nela na data abaixo?</Label>
              <MoneyInput
                id="account-balance"
                value={balance}
                allowNegative
                invalid={Boolean(errors.openingBalanceCents)}
                onChange={(cents) =>
                  setValue('openingBalanceCents', cents, { shouldValidate: true })
                }
              />
              {errors.openingBalanceCents ? (
                <p className="text-xs text-danger">{errors.openingBalanceCents.message}</p>
              ) : (
                <p className="text-xs text-fg-muted">
                  {isCard
                    ? 'Para cartão, informe a dívida atual como valor negativo.'
                    : 'Olhe o saldo no app do banco. A partir daí, registre só o que acontecer depois.'}
                </p>
              )}
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="account-opening-date">Data desse saldo (já vem hoje)</Label>
              <Input
                id="account-opening-date"
                type="date"
                invalid={Boolean(errors.openingDate)}
                {...register('openingDate')}
              />
              {errors.openingDate && (
                <p className="text-xs text-danger">{errors.openingDate.message}</p>
              )}
            </div>
          </div>

          <div className="space-y-1.5">
            <Label>Cor</Label>
            <div className="flex flex-wrap items-center gap-1.5" role="radiogroup" aria-label="Cor">
              {COLORS.map((value) => {
                const selected = color === value;
                return (
                  <button
                    key={value}
                    type="button"
                    role="radio"
                    aria-checked={selected}
                    aria-label={`Cor ${value}`}
                    onClick={() => setValue('color', selected ? undefined : value)}
                    className={cn(
                      'size-7 rounded-full border-2 transition-transform',
                      selected ? 'scale-110 border-fg' : 'border-transparent hover:scale-105',
                    )}
                    style={{ backgroundColor: value }}
                  />
                );
              })}
              <button
                type="button"
                onClick={() => setValue('color', undefined)}
                className="ml-1 rounded-md px-2 py-1 text-xs text-fg-muted transition-colors hover:bg-surface-2 hover:text-fg"
              >
                Sem cor
              </button>
            </div>
          </div>
        </form>

        <DialogFooter>
          <Button type="button" variant="secondary" onClick={() => onOpenChange(false)}>
            Cancelar
          </Button>
          <Button
            type="submit"
            form="account-form"
            loading={create.isPending || update.isPending || isSubmitting}
          >
            {editing ? 'Salvar alterações' : 'Criar conta'}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
