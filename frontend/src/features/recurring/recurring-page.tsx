import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useState, type FormEvent } from 'react';
import {
  createRecurringRuleSchema,
  formatCents,
  FREQUENCIES,
  FREQUENCY_LABELS,
  todayCivil,
  toISO,
} from '@finace/shared';
import { PageHeader } from '@/components/layout/page-header';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { MoneyInput } from '@/components/ui/money-input';
import { categoriesForKind } from '@/features/categories/category-utils';
import { api } from '@/lib/api';

const FIELD = 'h-9 w-full rounded-md border bg-surface px-3 text-sm text-fg';

export function RecurringPage() {
  const queryClient = useQueryClient();
  const rules = useQuery({ queryKey: ['recurring'], queryFn: api.recurring.list });
  const accounts = useQuery({
    queryKey: ['accounts', 'payers'],
    queryFn: () => api.accounts.list(),
  });
  const categories = useQuery({
    queryKey: ['categories', 'recurring'],
    queryFn: () => api.categories.list(),
  });
  const [form, setForm] = useState({
    type: 'EXPENSE' as 'EXPENSE' | 'INCOME',
    description: '',
    amountCents: 0,
    accountId: '',
    categoryId: '',
    frequency: 'MONTHLY' as (typeof FREQUENCIES)[number],
    startDate: toISO(todayCivil()),
    autoPost: false,
  });
  const [error, setError] = useState('');
  const [open, setOpen] = useState(false);
  const done = () => queryClient.invalidateQueries();
  const create = useMutation({
    mutationFn: api.recurring.create,
    onSuccess: () => {
      setForm((f) => ({ ...f, description: '', amountCents: 0 }));
      setOpen(false);
      void done();
    },
    onError: (e) => setError(e.message),
  });
  const toggle = useMutation({
    mutationFn: (rule: { id: string; active: boolean }) =>
      api.recurring.setActive(rule.id, !rule.active),
    onSuccess: done,
  });

  const [edit, setEdit] = useState<{ id: string; description: string; amountCents: number }>();
  const save = useMutation({
    mutationFn: ({ id, ...input }: NonNullable<typeof edit>) => api.recurring.update(id, input),
    onSuccess: () => {
      setEdit(undefined);
      void done();
    },
    onError: (e) => setError(e.message),
  });
  const remove = useMutation({ mutationFn: api.recurring.remove, onSuccess: done });

  function submit(event: FormEvent): void {
    event.preventDefault();
    const parsed = createRecurringRuleSchema.safeParse({
      ...form,
      categoryId: form.categoryId || null,
    });
    setError(parsed.success ? '' : 'Preencha descrição, valor, conta e data.');
    if (parsed.success) create.mutate(parsed.data);
  }

  return (
    <div className="space-y-6">
      <PageHeader
        title="Recorrências"
        description="Contas fixas, como aluguel, assinatura e salário. Cadastre uma vez e o app lança sozinho."
        actions={<Button onClick={() => setOpen(true)}>Nova recorrência</Button>}
      />

      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent className="max-h-[90dvh] overflow-y-auto">
          <DialogHeader>
            <DialogTitle>Nova recorrência</DialogTitle>
            <DialogDescription>O app lança sozinho nas datas escolhidas.</DialogDescription>
          </DialogHeader>
          <form onSubmit={submit} className="grid items-start gap-3 sm:grid-cols-2">
            <label className="flex flex-col gap-1.5 text-[13px] text-fg-muted">
              É gasto ou ganho?
              <select
                aria-label="Tipo"
                className={FIELD}
                value={form.type}
                onChange={(e) =>
                  setForm({ ...form, type: e.target.value as 'EXPENSE' | 'INCOME', categoryId: '' })
                }
              >
                <option value="EXPENSE">Despesa</option>
                <option value="INCOME">Receita</option>
              </select>
            </label>
            <label className="flex flex-col gap-1.5 text-[13px] text-fg-muted">
              O que é?
              <Input
                placeholder="Ex.: Aluguel"
                value={form.description}
                onChange={(e) => setForm({ ...form, description: e.target.value })}
              />
            </label>
            <label className="flex flex-col gap-1.5 text-[13px] text-fg-muted">
              Valor
              <MoneyInput
                value={form.amountCents}
                onChange={(amountCents) => setForm((f) => ({ ...f, amountCents }))}
              />
            </label>
            <label className="flex flex-col gap-1.5 text-[13px] text-fg-muted">
              De qual conta ou cartão?
              <select
                aria-label="Conta"
                className={FIELD}
                value={form.accountId}
                onChange={(e) => setForm({ ...form, accountId: e.target.value })}
              >
                <option value="">Conta ou cartão</option>
                {accounts.data?.items
                  .filter((a) => !a.archived)
                  .map((a) => (
                    <option key={a.id} value={a.id}>
                      {a.name}
                    </option>
                  ))}
              </select>
              <span className="block text-xs">Onde o valor sai ou entra.</span>
            </label>
            <label className="flex flex-col gap-1.5 text-[13px] text-fg-muted">
              Categoria (opcional)
              <select
                aria-label="Categoria"
                className={FIELD}
                value={form.categoryId}
                onChange={(e) => setForm({ ...form, categoryId: e.target.value })}
              >
                <option value="">Sem categoria</option>
                {categoriesForKind(categories.data?.items ?? [], form.type).map(({ category }) => (
                  <option key={category.id} value={category.id}>
                    {category.name}
                  </option>
                ))}
              </select>
            </label>
            <label className="flex flex-col gap-1.5 text-[13px] text-fg-muted">
              Repete quando?
              <select
                aria-label="Frequência"
                className={FIELD}
                value={form.frequency}
                onChange={(e) =>
                  setForm({ ...form, frequency: e.target.value as (typeof FREQUENCIES)[number] })
                }
              >
                {FREQUENCIES.map((f) => (
                  <option key={f} value={f}>
                    {FREQUENCY_LABELS[f]}
                  </option>
                ))}
              </select>
            </label>
            <label className="flex flex-col gap-1.5 text-[13px] text-fg-muted">
              Primeira data
              <Input
                type="date"
                value={form.startDate}
                onChange={(e) => setForm({ ...form, startDate: e.target.value })}
              />
              <span className="block text-xs">Datas passadas são lançadas de uma vez.</span>
            </label>
            <label className="flex cursor-pointer items-start gap-2 self-center text-[13px] text-fg">
              <input
                type="checkbox"
                className="mt-0.5 accent-accent"
                checked={form.autoPost}
                onChange={(e) => setForm({ ...form, autoPost: e.target.checked })}
              />
              <span>
                Já marcar como pago
                <span className="block text-xs text-fg-muted">Útil para débito automático.</span>
              </span>
            </label>
            <Button type="submit" className="mt-2 sm:col-span-2" loading={create.isPending}>
              Adicionar
            </Button>
          </form>
          {error && <p className="text-[13px] text-danger">{error}</p>}
        </DialogContent>
      </Dialog>

      {rules.isError && <p className="text-danger">Não foi possível carregar.</p>}
      {rules.data?.length === 0 && (
        <div className="space-y-2 rounded-lg border border-dashed p-4 text-sm text-fg-muted">
          <p>Nenhuma conta fixa ainda. Exemplo: “Aluguel”, R$ 1.200, repete todo mês.</p>
          <Button size="sm" variant="secondary" onClick={() => setOpen(true)}>
            Cadastrar a primeira
          </Button>
        </div>
      )}
      {edit && (
        <div className="flex flex-wrap items-end gap-2 rounded-lg border p-3">
          <label className="flex flex-col gap-1.5 text-[13px] text-fg-muted">
            Descrição
            <Input
              value={edit.description}
              onChange={(e) => setEdit({ ...edit, description: e.target.value })}
            />
          </label>
          <label className="flex flex-col gap-1.5 text-[13px] text-fg-muted">
            Novo valor
            <MoneyInput
              value={edit.amountCents}
              onChange={(amountCents) => setEdit((v) => v && { ...v, amountCents })}
            />
          </label>
          <Button size="sm" loading={save.isPending} onClick={() => save.mutate(edit)}>
            Salvar
          </Button>
          <Button size="sm" variant="ghost" onClick={() => setEdit(undefined)}>
            Cancelar
          </Button>
          <p className="w-full text-xs text-fg-muted">
            Vale para os próximos. O que já foi lançado não muda.
          </p>
        </div>
      )}
      <ul className="divide-y rounded-lg border empty:hidden">
        {rules.data?.map((rule) => (
          <li key={rule.id} className="flex items-center justify-between gap-3 px-4 py-3">
            <span className="text-sm text-fg">
              {rule.description} · {formatCents(rule.amountCents)} ·{' '}
              {FREQUENCY_LABELS[rule.frequency]}
              {!rule.active && ' · pausada'}
              {rule.nextDate && ` · próxima em ${rule.nextDate.split('-').reverse().join('/')}`}
            </span>
            <span className="flex shrink-0 flex-wrap justify-end gap-1">
              <Button variant="secondary" size="sm" onClick={() => toggle.mutate(rule)}>
                {rule.active ? 'Pausar' : 'Retomar'}
              </Button>
              <Button variant="ghost" size="sm" onClick={() => setEdit(rule)}>
                Editar
              </Button>
              <Button
                variant="ghost"
                size="sm"
                onClick={() => {
                  if (window.confirm(`Excluir “${rule.description}”? O histórico é mantido.`))
                    remove.mutate(rule.id);
                }}
              >
                Excluir
              </Button>
            </span>
          </li>
        ))}
      </ul>
    </div>
  );
}
