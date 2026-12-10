import type { FieldValues, Path, UseFormSetError } from 'react-hook-form';
import { toast } from 'sonner';
import { ApiError } from '@/lib/api';

/**
 * Converte um problema da API em erros de campo + toast.
 *
 * A validação do formulário é a mesma do servidor (Zod compartilhado), mas
 * regras de negócio — conta arquivada, escrita concorrente, conflito — só o
 * servidor conhece. Elas precisam chegar no lugar certo.
 */
export function applyApiError<T extends FieldValues>(
  error: unknown,
  setError: UseFormSetError<T>,
): void {
  if (error instanceof ApiError) {
    for (const [field, message] of Object.entries(error.fieldErrors())) {
      setError(field as Path<T>, { message });
    }
    toast.error(error.problem.detail ?? error.problem.title ?? error.message);
    return;
  }

  toast.error('Não foi possível salvar agora. Verifique a conexão e tente de novo.');
}
