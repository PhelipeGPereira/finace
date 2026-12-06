import { Toaster as Sonner } from 'sonner';
import { useTheme } from '@/components/theme/theme-provider';

export function Toaster() {
  const { resolved } = useTheme();

  return (
    <Sonner
      theme={resolved}
      position="bottom-right"
      closeButton
      toastOptions={{
        classNames: {
          toast: 'border border-border bg-surface text-fg shadow-xl',
          description: 'text-fg-muted',
          actionButton: 'bg-accent text-accent-fg',
          cancelButton: 'bg-surface-2 text-fg',
        },
      }}
    />
  );
}
