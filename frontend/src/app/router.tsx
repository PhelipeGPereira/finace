import {
  createRootRouteWithContext,
  createRoute,
  createRouter,
  Link,
  Outlet,
  redirect,
} from '@tanstack/react-router';
import { FileQuestion, TriangleAlert } from 'lucide-react';
import type { ReactElement } from 'react';
import type { AuthResponse } from '@finace/shared';
import { queryClient } from '@/app/query-client';
import { AppShell } from '@/components/layout/app-shell';
import { buttonVariants } from '@/components/ui/button';
import { EmptyState } from '@/components/ui/empty-state';
import { AuthLayout } from '@/features/auth/auth-layout';
import { LoginPage } from '@/features/auth/login-page';
import { RegisterPage } from '@/features/auth/register-page';
import { meQueryOptions } from '@/features/auth/queries';
import { isUnauthorized } from '@/lib/api';
import { cn } from '@/lib/cn';
import {
  validateDashboardSearch,
  validateSpreadsheetSearch,
  validateTransactionsSearch,
} from '@/lib/search';
import { DashboardPage } from '@/pages/dashboard-page';
import { BudgetsPage, GoalsPage, ReportsPage } from '@/pages/module-pages';
import { SpreadsheetPage } from '@/features/spreadsheet/spreadsheet-page';
import { AccountsPage } from '@/features/accounts/accounts-page';
import { CardsPage } from '@/features/cards/cards-page';
import { RecurringPage } from '@/features/recurring/recurring-page';
import { TransactionsPage } from '@/features/transactions/transactions-page';
import { SettingsPage } from '@/pages/settings-page';
import type { QueryClient } from '@tanstack/react-query';

export interface RouterContext {
  queryClient: QueryClient;
  auth?: AuthResponse;
}

function RootComponent() {
  return <Outlet />;
}

function NotFoundPage() {
  return (
    <div className="grid min-h-screen place-items-center px-6">
      <EmptyState
        icon={FileQuestion}
        title="Página não encontrada"
        description="O endereço não existe ou foi movido. Volte para o painel para continuar."
        action={
          <Link to="/" className={cn(buttonVariants({ variant: 'secondary', size: 'sm' }))}>
            Ir para o painel
          </Link>
        }
      />
    </div>
  );
}

function RouteError({ reset }: { error: unknown; reset: () => void }) {
  return (
    <div className="grid min-h-screen place-items-center px-6">
      <EmptyState
        icon={TriangleAlert}
        title="Algo saiu do previsto"
        description="A tela não carregou. Tente de novo; se persistir, verifique a API e o banco."
        action={
          <button
            type="button"
            onClick={reset}
            className={cn(buttonVariants({ variant: 'secondary', size: 'sm' }))}
          >
            Tentar novamente
          </button>
        }
      />
    </div>
  );
}

const rootRoute = createRootRouteWithContext<RouterContext>()({
  component: RootComponent,
  notFoundComponent: NotFoundPage,
  errorComponent: RouteError,
});

const authLayoutRoute = createRoute({
  getParentRoute: () => rootRoute,
  id: 'auth',
  component: AuthLayout,
});

async function redirectIfAuthenticated(queryClient: QueryClient): Promise<void> {
  try {
    await queryClient.ensureQueryData(meQueryOptions());
  } catch {
    // Sem sessão: é exatamente onde a pessoa deve estar.
    return;
  }
  throw redirect({ to: '/' });
}

const loginRoute = createRoute({
  getParentRoute: () => authLayoutRoute,
  path: '/login',
  component: LoginPage,
  beforeLoad: ({ context }) => redirectIfAuthenticated(context.queryClient),
});

const registerRoute = createRoute({
  getParentRoute: () => authLayoutRoute,
  path: '/register',
  component: RegisterPage,
  beforeLoad: ({ context }) => redirectIfAuthenticated(context.queryClient),
});

const appLayoutRoute = createRoute({
  getParentRoute: () => rootRoute,
  id: 'app',
  component: AppShell,
  beforeLoad: async ({ context }) => {
    try {
      const auth = await context.queryClient.ensureQueryData(meQueryOptions());
      return { auth };
    } catch (error) {
      if (isUnauthorized(error)) {
        throw redirect({ to: '/login', replace: true });
      }
      // API indisponível: deixa a página renderizar e mostrar o estado real.
      return { auth: undefined };
    }
  },
});

function makeAppRoute<const TPath extends string>(path: TPath, component: () => ReactElement) {
  return createRoute({
    getParentRoute: () => appLayoutRoute,
    path,
    component,
  });
}

const indexRoute = createRoute({
  getParentRoute: () => appLayoutRoute,
  path: '/',
  component: DashboardPage,
  validateSearch: validateDashboardSearch,
});
const transactionsRoute = createRoute({
  getParentRoute: () => appLayoutRoute,
  path: '/lancamentos',
  component: TransactionsPage,
  validateSearch: validateTransactionsSearch,
});
const spreadsheetRoute = createRoute({
  getParentRoute: () => appLayoutRoute,
  path: '/planilha',
  component: SpreadsheetPage,
  validateSearch: validateSpreadsheetSearch,
});
const accountsRoute = makeAppRoute('/contas', AccountsPage);
const cardsRoute = makeAppRoute('/cartoes', CardsPage);
const budgetsRoute = makeAppRoute('/orcamentos', BudgetsPage);
const goalsRoute = makeAppRoute('/metas', GoalsPage);
const reportsRoute = makeAppRoute('/relatorios', ReportsPage);
const recurringRoute = makeAppRoute('/recorrencias', RecurringPage);
const settingsRoute = makeAppRoute('/config', SettingsPage);

const routeTree = rootRoute.addChildren([
  authLayoutRoute.addChildren([loginRoute, registerRoute]),
  appLayoutRoute.addChildren([
    indexRoute,
    transactionsRoute,
    spreadsheetRoute,
    accountsRoute,
    cardsRoute,
    budgetsRoute,
    goalsRoute,
    reportsRoute,
    recurringRoute,
    settingsRoute,
  ]),
]);

export const router = createRouter({
  routeTree,
  context: { queryClient },
  defaultPreload: 'intent',
  defaultPreloadStaleTime: 0,
  scrollRestoration: true,
});

declare module '@tanstack/react-router' {
  interface Register {
    router: typeof router;
  }
}
