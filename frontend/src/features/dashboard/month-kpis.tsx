import { useQuery } from '@tanstack/react-query';
import { formatCents } from '@finace/shared';
import { Card, CardContent } from '@/components/ui/card';
import { api } from '@/lib/api';

export function MonthKpis() {
  const { data, isError } = useQuery({
    queryKey: ['dashboard'],
    queryFn: api.dashboard,
    staleTime: 0,
  });

  if (isError) return <p className="text-danger">Não foi possível carregar os números do mês.</p>;

  const items = [
    ['Saldo em contas', data?.balanceCents],
    ['Receitas do mês', data?.incomeCents],
    ['Despesas do mês', data?.expenseCents],
    ['Resultado do mês', data && data.incomeCents - data.expenseCents],
    ['A pagar até o fim do mês', data?.pendingCents],
    ['Dívida nos cartões', data?.cardDebtCents],
    ['Patrimônio', data && data.balanceCents - data.cardDebtCents],
  ] as const;

  return (
    <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
      {items.map(([label, cents]) => (
        <Card key={label}>
          <CardContent className="p-4">
            <p className="text-xs text-fg-muted">{label}</p>
            <p className="text-lg font-semibold text-fg">
              {cents === undefined ? '…' : formatCents(cents)}
            </p>
          </CardContent>
        </Card>
      ))}
    </div>
  );
}
