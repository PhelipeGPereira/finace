import { useMutation, useQueryClient } from '@tanstack/react-query';
import type {
  CreateAccountInput,
  CreateCategoryInput,
  CreateTransactionInput,
  DuplicateTransactionInput,
  UpdateAccountInput,
  UpdateCategoryInput,
  UpdateTransactionInput,
} from '@finace/shared';
import { api } from '@/lib/api';

/**
 * Invalidação centralizada.
 *
 * Contas e lançamentos se afetam mutuamente: criar uma despesa muda o saldo da
 * conta e o extrato. Por isso toda escrita em lançamento invalida também
 * `['accounts']` — o inverso não é verdadeiro.
 */
function useFinanceInvalidation() {
  const queryClient = useQueryClient();

  return {
    accounts: () => queryClient.invalidateQueries({ queryKey: ['accounts'] }),
    transactions: () => queryClient.invalidateQueries({ queryKey: ['transactions'] }),
    categories: () => queryClient.invalidateQueries({ queryKey: ['categories'] }),
    tags: () => queryClient.invalidateQueries({ queryKey: ['tags'] }),
    money: () =>
      Promise.all([
        queryClient.invalidateQueries({ queryKey: ['accounts'] }),
        queryClient.invalidateQueries({ queryKey: ['transactions'] }),
        queryClient.invalidateQueries({ queryKey: ['spreadsheet'] }),
        queryClient.invalidateQueries({ queryKey: ['dashboard'] }),
      ]),
  };
}

export function useCreateAccount() {
  const invalidate = useFinanceInvalidation();
  return useMutation({
    mutationFn: (input: CreateAccountInput) => api.accounts.create(input),
    onSuccess: () => void invalidate.accounts(),
  });
}

export function useUpdateAccount() {
  const invalidate = useFinanceInvalidation();
  return useMutation({
    mutationFn: ({ id, input }: { id: string; input: UpdateAccountInput }) =>
      api.accounts.update(id, input),
    onSuccess: () => void invalidate.accounts(),
  });
}

export function useArchiveAccount() {
  const invalidate = useFinanceInvalidation();
  return useMutation({
    mutationFn: ({ id, archived }: { id: string; archived: boolean }) =>
      archived ? api.accounts.archive(id) : api.accounts.unarchive(id),
    onSuccess: () => void invalidate.accounts(),
  });
}

export function useCreateCategory() {
  const invalidate = useFinanceInvalidation();
  return useMutation({
    mutationFn: (input: CreateCategoryInput) => api.categories.create(input),
    onSuccess: () => void invalidate.categories(),
  });
}

export function useUpdateCategory() {
  const invalidate = useFinanceInvalidation();
  return useMutation({
    mutationFn: ({ id, input }: { id: string; input: UpdateCategoryInput }) =>
      api.categories.update(id, input),
    onSuccess: () => void invalidate.categories(),
  });
}

export function useCreateTransaction() {
  const invalidate = useFinanceInvalidation();
  return useMutation({
    mutationFn: ({
      input,
      idempotencyKey,
    }: {
      input: CreateTransactionInput;
      idempotencyKey: string;
    }) => api.transactions.create(input, idempotencyKey),
    onSuccess: () => void invalidate.money(),
  });
}

export function useUpdateTransaction() {
  const invalidate = useFinanceInvalidation();
  return useMutation({
    mutationFn: ({ id, input }: { id: string; input: UpdateTransactionInput }) =>
      api.transactions.update(id, input),
    onSuccess: () => void invalidate.money(),
  });
}

export function useDeleteTransaction() {
  const invalidate = useFinanceInvalidation();
  return useMutation({
    mutationFn: (id: string) => api.transactions.remove(id),
    onSuccess: () => void invalidate.money(),
  });
}

export function useDeletePurchase() {
  const invalidate = useFinanceInvalidation();
  return useMutation({
    mutationFn: (id: string) => api.transactions.removePurchase(id),
    onSuccess: () => void invalidate.money(),
  });
}

export function useRestoreTransaction() {
  const invalidate = useFinanceInvalidation();
  return useMutation({
    mutationFn: (id: string) => api.transactions.restore(id),
    onSuccess: () => void invalidate.money(),
  });
}

export function useDuplicateTransaction() {
  const invalidate = useFinanceInvalidation();
  return useMutation({
    mutationFn: ({ id, input }: { id: string; input?: DuplicateTransactionInput }) =>
      api.transactions.duplicate(id, input),
    onSuccess: () => void invalidate.money(),
  });
}
