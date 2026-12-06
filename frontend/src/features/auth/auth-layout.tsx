import { Link, Outlet } from '@tanstack/react-router';
import { CheckCircle2 } from 'lucide-react';
import { Brand } from '@/components/brand';
import { ThemeToggle } from '@/components/theme/theme-toggle';

const HIGHLIGHTS = [
  'Lançamentos, cartões e faturas que fecham no centavo.',
  'Orçamentos e metas ligados ao dinheiro que realmente saiu.',
  'Planilha editável — sem fórmula quebrada, sem retrabalho.',
];

export function AuthLayout() {
  return (
    <div className="grid min-h-screen lg:grid-cols-[minmax(0,0.95fr)_minmax(0,1.05fr)]">
      <aside className="relative hidden overflow-hidden border-r bg-surface lg:flex lg:flex-col lg:justify-between lg:p-10">
        <div
          aria-hidden
          className="pointer-events-none absolute -left-32 -top-32 size-[420px] rounded-full opacity-40 blur-3xl"
          style={{ background: 'radial-gradient(circle, var(--accent-subtle), transparent 70%)' }}
        />
        <Brand asLink={false} className="relative" />

        <div className="relative max-w-md space-y-6">
          <div className="space-y-3">
            <h1 className="text-display font-semibold tracking-tight text-fg">
              Suas finanças, sem planilha quebrada.
            </h1>
            <p className="text-sm leading-6 text-fg-muted">
              O Finace junta lançamentos, contas, cartões e planejamento em um só lugar — com as
              contas batendo e o mês fazendo sentido.
            </p>
          </div>

          <ul className="space-y-2.5">
            {HIGHLIGHTS.map((item) => (
              <li key={item} className="flex items-start gap-2 text-[13px] leading-5 text-fg-muted">
                <CheckCircle2 className="mt-0.5 size-4 shrink-0 text-income" aria-hidden />
                {item}
              </li>
            ))}
          </ul>
        </div>

        <p className="relative text-xs text-fg-muted">
          Valores em reais, datas do calendário brasileiro, dados no seu banco.
        </p>
      </aside>

      <div className="flex flex-col">
        <div className="flex items-center justify-between px-5 py-4 lg:justify-end lg:px-8">
          <Brand className="lg:hidden" />
          <ThemeToggle />
        </div>

        <div className="flex flex-1 items-center justify-center px-5 pb-16 pt-4 lg:px-8">
          <div className="w-full max-w-sm">
            <Outlet />
          </div>
        </div>

        <p className="px-5 pb-6 text-center text-xs text-fg-muted lg:hidden">
          Feito para o dia a dia financeiro no Brasil.
        </p>
      </div>
    </div>
  );
}

export function AuthFooterLink({
  prompt,
  label,
  to,
}: {
  prompt: string;
  label: string;
  to: '/login' | '/register';
}) {
  return (
    <p className="text-center text-[13px] text-fg-muted">
      {prompt}{' '}
      <Link to={to} className="font-medium text-accent hover:underline">
        {label}
      </Link>
    </p>
  );
}
