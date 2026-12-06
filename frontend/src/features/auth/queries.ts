import { queryOptions } from '@tanstack/react-query';
import type { AuthResponse } from '@finace/shared';
import { api } from '@/lib/api';

export const meQueryKey = ['auth', 'me'] as const;

export const meQueryOptions = () =>
  queryOptions<AuthResponse>({
    queryKey: meQueryKey,
    queryFn: () => api.auth.me(),
    staleTime: 60_000,
    retry: false,
  });
