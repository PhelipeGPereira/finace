import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useState, type FormEvent } from 'react';
import { createCardSchema, formatCents } from '@finace/shared';
import { PageHeader } from '@/components/layout/page-header';
import { Button } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { MoneyInput } from '@/components/ui/money-input';
import { api } from '@/lib/api';

const EMPTY = { name: '', limitCents: 0, closingDay: '', dueDay: '' };

export function CardsPage() {
  const queryClient = useQueryClient();
  const cards = useQuery({ queryKey: ['cards'], queryFn: api.cards.list });
  const [form, setForm] = useState(EMPTY);
  const [error, setError] = useState('');
  const create = useMutation({
    mutationFn: api.cards.create,
    onSuccess: () => {
      setForm(EMPTY);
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
    if (parsed.success) create.mutate(parsed.data);
  }

  return (
    <div className="space-y-6">
      <PageHeader title="Cartões" description="Limite, fechamento e vencimento de cada cartão." />

      <form onSubmit={submit} className="grid items-end gap-3 sm:grid-cols-5">
        <label className="text-xs text-fg-muted">
          Nome
          <Input value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} />
        </label>
        <label className="text-xs text-fg-muted">
          Limite
          <MoneyInput
            value={form.limitCents}
            onChange={(limitCents) => setForm((f) => ({ ...f, limitCents }))}
          />
        </label>
        {(['closingDay', 'dueDay'] as const).map((key) => (
          <label key={key} className="text-xs text-fg-muted">
            {key === 'closingDay' ? 'Dia do fechamento' : 'Dia do vencimento'}
            <Input
              inputMode="numeric"
              value={form[key]}
              onChange={(e) => setForm({ ...form, [key]: e.target.value })}
            />
          </label>
        ))}
        <Button type="submit" loading={create.isPending}>
          Adicionar
        </Button>
      </form>
      {error && <p className="text-[13px] text-danger">{error}</p>}

      {cards.isPending && <p className="text-fg-muted">Carregando…</p>}
      {cards.isError && <p className="text-danger">Não foi possível carregar os cartões.</p>}
      {cards.data?.length === 0 && <p className="text-fg-muted">Nenhum cartão cadastrado.</p>}
      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
        {cards.data?.map((card) => (
          <Card key={card.id}>
            <CardContent className="space-y-1 p-4">
              <p className="font-medium text-fg">{card.name}</p>
              <p className="text-[13px] text-fg-muted">
                Disponível {formatCents(card.availableCents)} de {formatCents(card.limitCents)}
              </p>
              <p className="text-xs text-fg-muted">
                Fecha dia {card.closingDay} · vence dia {card.dueDay}
              </p>
            </CardContent>
          </Card>
        ))}
      </div>
    </div>
  );
}
