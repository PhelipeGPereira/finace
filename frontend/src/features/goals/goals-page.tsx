import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useState, type FormEvent } from 'react';
import { createGoalSchema, formatCents, todayCivil, toISO, type GoalDto } from '@finace/shared';
import { PageHeader } from '@/components/layout/page-header';
import { Button } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { MoneyInput } from '@/components/ui/money-input';
import { api } from '@/lib/api';

const EMPTY = { name: '', targetCents: 0, targetDate: '' };

export function GoalsPage() {
  const queryClient = useQueryClient();
  const goals = useQuery({ queryKey: ['goals'], queryFn: api.goals.list });
  const [form, setForm] = useState(EMPTY);
  const [error, setError] = useState('');
  const [open, setOpen] = useState(false);
  const done = () => queryClient.invalidateQueries({ queryKey: ['goals'] });
  const create = useMutation({
    mutationFn: api.goals.create,
    onSuccess: () => {
      setForm(EMPTY);
      setOpen(false);
      void done();
    },
    onError: (e) => setError(e.message),
  });

  function submit(event: FormEvent): void {
    event.preventDefault();
    const parsed = createGoalSchema.safeParse({ ...form, targetDate: form.targetDate || null });
    setError(parsed.success ? '' : 'Informe o nome e o valor que quer juntar.');
    if (parsed.success) create.mutate(parsed.data);
  }

  return (
    <div className="space-y-6">
      <PageHeader
        title="Metas"
        description="Acompanhe quanto já juntou para uma viagem ou reserva. Registrar aqui não move dinheiro entre contas."
        actions={<Button onClick={() => setOpen(true)}>Nova meta</Button>}
      />
      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent className="max-h-[90dvh] overflow-y-auto">
          <DialogHeader>
            <DialogTitle>Nova meta</DialogTitle>
            <DialogDescription>Dê um nome e diga quanto quer juntar.</DialogDescription>
          </DialogHeader>
          <form onSubmit={submit} className="grid items-start gap-3 sm:grid-cols-2">
            <label className="flex flex-col gap-1.5 text-[13px] text-fg-muted">
              Para o que é?
              <Input
                placeholder="Ex.: Viagem"
                value={form.name}
                onChange={(e) => setForm({ ...form, name: e.target.value })}
              />
            </label>
            <label className="flex flex-col gap-1.5 text-[13px] text-fg-muted">
              Quanto quer juntar?
              <MoneyInput
                value={form.targetCents}
                onChange={(targetCents) => setForm((f) => ({ ...f, targetCents }))}
              />
            </label>
            <label className="flex flex-col gap-1.5 text-[13px] text-fg-muted">
              Até quando? (opcional)
              <Input
                type="date"
                value={form.targetDate}
                onChange={(e) => setForm({ ...form, targetDate: e.target.value })}
              />
            </label>
            <Button type="submit" className="mt-2 sm:col-span-2" loading={create.isPending}>
              Criar meta
            </Button>
          </form>
          {error && <p className="text-[13px] text-danger">{error}</p>}
        </DialogContent>
      </Dialog>
      {goals.isError && <p className="text-danger">Não foi possível carregar as metas.</p>}
      {goals.data?.length === 0 && (
        <div className="space-y-2 rounded-lg border border-dashed p-8 text-center text-sm text-fg-muted">
          <p>Nenhuma meta ainda. Exemplo: “Viagem”, R$ 3.000.</p>
          <Button size="sm" variant="secondary" onClick={() => setOpen(true)}>
            Criar a primeira
          </Button>
        </div>
      )}
      <div className="grid gap-3 sm:grid-cols-2">
        {goals.data?.map((goal) => (
          <GoalCard key={goal.id} goal={goal} onChange={done} />
        ))}
      </div>
    </div>
  );
}

/** Quanto guardar por mês para chegar na data, contando o mês atual. */
function perMonth(goal: GoalDto): number | null {
  if (!goal.targetDate) return null;
  const [year, month] = goal.targetDate.split('-').map(Number);
  const [nowYear, nowMonth] = toISO(todayCivil()).split('-').map(Number);
  const months = (year - nowYear) * 12 + (month - nowMonth) + 1;
  const missing = goal.targetCents - goal.savedCents;
  return months > 0 && missing > 0 ? Math.ceil(missing / months) : null;
}

function GoalCard({ goal, onChange }: { goal: GoalDto; onChange: () => Promise<void> }) {
  const [amount, setAmount] = useState(0);
  const add = useMutation({
    mutationFn: (amountCents: number) => api.goals.addEntry(goal.id, { amountCents }),
    onSuccess: () => {
      setAmount(0);
      void onChange();
    },
  });
  const remove = useMutation({ mutationFn: api.goals.remove, onSuccess: onChange });
  const percent = Math.max(0, Math.min(100, (goal.savedCents / goal.targetCents) * 100));
  const monthly = perMonth(goal);

  return (
    <Card>
      <CardContent className="space-y-3 p-4">
        <p className="font-medium text-fg">{goal.name}</p>
        <p className="text-2xl font-semibold tabular-nums text-fg">
          {formatCents(goal.savedCents)}
        </p>
        <div className="h-2 overflow-hidden rounded-full bg-surface-2">
          <div className="h-full bg-accent" style={{ width: `${percent}%` }} />
        </div>
        <p className="text-[13px] text-fg-muted">
          {Math.floor(percent)}% de {formatCents(goal.targetCents)}
          {goal.targetDate && `, até ${goal.targetDate.split('-').reverse().join('/')}`}
          {monthly && `. Guarde ${formatCents(monthly)} por mês.`}
        </p>
        <div className="flex flex-wrap items-center gap-2">
          <MoneyInput value={amount} onChange={setAmount} />
          <Button size="sm" disabled={!amount || add.isPending} onClick={() => add.mutate(amount)}>
            Guardei
          </Button>
          <Button
            size="sm"
            variant="secondary"
            disabled={!amount || amount > goal.savedCents || add.isPending}
            onClick={() => add.mutate(-amount)}
          >
            Retirei
          </Button>
          <Button
            size="sm"
            variant="ghost"
            onClick={() => {
              if (window.confirm(`Excluir a meta “${goal.name}”?`)) remove.mutate(goal.id);
            }}
          >
            Excluir
          </Button>
        </div>
      </CardContent>
    </Card>
  );
}
