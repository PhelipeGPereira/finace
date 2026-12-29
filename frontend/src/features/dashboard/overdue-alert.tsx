import { useQuery } from '@tanstack/react-query';
import { Link } from '@tanstack/react-router';
import { api } from '@/lib/api';

export function OverdueAlert() {
  const { data } = useQuery({
    queryKey: ['transactions', 'overdue'],
    queryFn: () => api.transactions.list({ status: 'OVERDUE', limit: 100 }),
  });
  // Compra no cartão não atrasa sozinha: quem vence é a fatura.
  const count = data?.items.filter((tx) => tx.account.type !== 'CREDIT_CARD').length ?? 0;
  if (!count) return null;

  return (
    <p role="alert" className="rounded-lg border border-expense/40 px-4 py-3 text-sm text-fg">
      {count === 1 ? 'Há 1 conta atrasada.' : `Há ${count} contas atrasadas.`}{' '}
      <Link to="/lancamentos" search={{ status: 'OVERDUE' }} className="underline">
        Ver e marcar como paga
      </Link>
    </p>
  );
}
