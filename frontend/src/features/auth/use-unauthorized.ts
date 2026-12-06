import { useEffect } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import { useNavigate } from '@tanstack/react-router';
import { meQueryKey } from './queries';

/**
 * A sessão pode expirar com a aba aberta. Em vez de telas vazias e erros
 * soltos, qualquer 401 derruba o cache de identidade e volta ao login.
 */
export function useUnauthorizedRedirect(): void {
  const queryClient = useQueryClient();
  const navigate = useNavigate();

  useEffect(() => {
    function handleUnauthorized(): void {
      queryClient.removeQueries({ queryKey: meQueryKey });
      void navigate({ to: '/login', replace: true });
    }

    window.addEventListener('finace:unauthorized', handleUnauthorized);
    return () => window.removeEventListener('finace:unauthorized', handleUnauthorized);
  }, [navigate, queryClient]);
}
