import type { LucideIcon } from 'lucide-react';
import { ArrowRight } from 'lucide-react';
import { PageHeader } from '@/components/layout/page-header';
import { Button } from '@/components/ui/button';
import { EmptyState } from '@/components/ui/empty-state';

export interface PlaceholderPageProps {
  title: string;
  description: string;
  icon: LucideIcon;
  phase: string;
  planned: string[];
}

/**
 * Página honesta de módulo ainda não implementado. Não simula dados:
 * diz o que está por vir e em qual fase entra.
 */
export function PlaceholderPage({
  title,
  description,
  icon,
  phase,
  planned,
}: PlaceholderPageProps) {
  return (
    <div className="space-y-6">
      <PageHeader
        title={title}
        description={description}
        actions={
          <Button variant="secondary" disabled title={`Disponível na ${phase}`}>
            Em breve
            <ArrowRight aria-hidden />
          </Button>
        }
      />

      <div className="rounded-lg border bg-surface">
        <EmptyState
          icon={icon}
          title={`${title} chega na ${phase}`}
          description={`A fundação já está pronta. Este módulo entra no plano de execução com dados reais e testes.`}
        />

        <div className="border-t px-6 py-4">
          <p className="text-xs font-medium uppercase tracking-wide text-fg-muted">
            O que está planejado
          </p>
          <ul className="mt-2 grid gap-1.5 sm:grid-cols-2">
            {planned.map((item) => (
              <li key={item} className="flex items-start gap-2 text-[13px] leading-5 text-fg-muted">
                <span className="mt-2 size-1 shrink-0 rounded-full bg-accent" aria-hidden />
                {item}
              </li>
            ))}
          </ul>
        </div>
      </div>
    </div>
  );
}
