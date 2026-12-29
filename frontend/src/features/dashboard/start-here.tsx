import { useQuery } from '@tanstack/react-query';
import { Link } from '@tanstack/react-router';
import {
  ArrowLeftRight,
  Check,
  CreditCard,
  Plus,
  Repeat,
  Wallet,
  type LucideIcon,
} from 'lucide-react';
import { useState, type ReactNode } from 'react';
import { AccountDialog } from '@/features/accounts/account-dialog';
import {
  accountsQueryOptions,
  cardsQueryOptions,
  recurringQueryOptions,
} from '@/features/finance/queries';
import { Badge } from '@/components/ui/badge';
import { Button, buttonVariants } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Skeleton } from '@/components/ui/skeleton';
import { cn } from '@/lib/cn';

interface StepProps {
  icon: LucideIcon;
  title: string;
  description: string;
  done: boolean;
  optional?: boolean;
  action: ReactNode;
}

function Step({ icon: Icon, title, description, done, optional, action }: StepProps) {
  return (
    <li className="flex flex-col gap-3 py-4 first:pt-0 last:pb-0 sm:flex-row sm:items-center sm:justify-between">
      <div className="flex items-start gap-3">
        <span
          className={cn(
            'grid size-9 shrink-0 place-items-center rounded-full border',
            done ? 'border-income/40 bg-income/10 text-income' : 'bg-surface-2 text-fg-muted',
          )}
          aria-hidden
        >
          {done ? <Check className="size-4" /> : <Icon className="size-4" />}
        </span>
        <div className="space-y-1">
          <div className="flex flex-wrap items-center gap-2">
            <p className="text-sm font-medium text-fg">{title}</p>
            {done && <Badge variant="income">Feito</Badge>}
            {!done && optional && <Badge variant="outline">Opcional</Badge>}
          </div>
          <p className="text-[13px] leading-5 text-fg-muted">{description}</p>
        </div>
      </div>
      <div className="flex shrink-0 flex-col items-stretch gap-1 sm:items-end">{action}</div>
    </li>
  );
}

const ACTION_CLASS = cn(buttonVariants({ variant: 'secondary', size: 'sm' }), 'w-full sm:w-auto');

/**
 * Primeiro uso: aparece no lugar do painel enquanto o espaço ainda não tem
 * nenhum lançamento. Cada passo é marcado pelos dados reais, não por estado local.
 */
export function StartHereChecklist() {
  const [accountDialogOpen, setAccountDialogOpen] = useState(false);
  const accounts = useQuery(accountsQueryOptions(false));
  const cards = useQuery(cardsQueryOptions());
  const recurring = useQuery(recurringQueryOptions());

  const loading = accounts.isPending || cards.isPending || recurring.isPending;
  const hasAccount =
    accounts.data?.items.some((account) => account.type !== 'CREDIT_CARD') ?? false;
  const hasCard = (cards.data?.length ?? 0) > 0;
  const hasRecurring = (recurring.data?.length ?? 0) > 0;

  return (
    <>
      <Card>
        <CardHeader>
          <CardTitle>Comece por aqui</CardTitle>
          <CardDescription>
            Cadastre onde seu dinheiro fica e registre o primeiro lançamento. Cada passo é marcado
            sozinho conforme você usa o app.
          </CardDescription>
        </CardHeader>
        <CardContent>
          {loading ? (
            <div className="space-y-4" aria-busy="true">
              {Array.from({ length: 4 }).map((_, index) => (
                <div key={index} className="flex items-center gap-3">
                  <Skeleton className="size-9 rounded-full" />
                  <div className="flex-1 space-y-1.5">
                    <Skeleton className="h-4 w-48" />
                    <Skeleton className="h-3 w-64 max-w-full" />
                  </div>
                </div>
              ))}
            </div>
          ) : (
            <ol className="divide-y" aria-label="Passos para começar">
              <Step
                icon={Wallet}
                title="Crie sua primeira conta"
                description="Conta do banco, carteira ou dinheiro. É onde o dinheiro fica guardado."
                done={hasAccount}
                action={
                  hasAccount ? (
                    <Link to="/contas" className={ACTION_CLASS}>
                      Ver contas
                    </Link>
                  ) : (
                    <Button
                      size="sm"
                      className="w-full sm:w-auto"
                      onClick={() => setAccountDialogOpen(true)}
                    >
                      <Plus aria-hidden />
                      Criar conta
                    </Button>
                  )
                }
              />

              <Step
                icon={ArrowLeftRight}
                title="Registre seu primeiro lançamento"
                description="Uma compra, um salário ou uma transferência. O painel aparece assim que você salvar o primeiro."
                done={false}
                action={
                  hasAccount ? (
                    <Link
                      to="/lancamentos"
                      search={{ novo: '1' }}
                      className={cn(buttonVariants({ size: 'sm' }), 'w-full sm:w-auto')}
                    >
                      <Plus aria-hidden />
                      Novo lançamento
                    </Link>
                  ) : (
                    <>
                      <Button size="sm" disabled className="w-full sm:w-auto">
                        <Plus aria-hidden />
                        Novo lançamento
                      </Button>
                      <p className="text-xs text-fg-muted">Depois de criar a conta.</p>
                    </>
                  )
                }
              />

              <Step
                icon={CreditCard}
                title="Adicione um cartão de crédito"
                description="As compras entram na fatura e o limite é descontado automaticamente."
                done={hasCard}
                optional
                action={
                  <Link to="/cartoes" className={ACTION_CLASS}>
                    {hasCard ? 'Ver cartões' : 'Adicionar cartão'}
                  </Link>
                }
              />

              <Step
                icon={Repeat}
                title="Cadastre uma recorrência"
                description="Aluguel, assinatura ou salário: cadastre uma vez e o app lança sozinho."
                done={hasRecurring}
                optional
                action={
                  <Link to="/recorrencias" className={ACTION_CLASS}>
                    {hasRecurring ? 'Ver recorrências' : 'Cadastrar recorrência'}
                  </Link>
                }
              />
            </ol>
          )}
        </CardContent>
      </Card>

      <AccountDialog open={accountDialogOpen} onOpenChange={setAccountDialogOpen} />
    </>
  );
}
