import { Injectable, PipeTransform, UnprocessableEntityException } from '@nestjs/common';
import type { ZodTypeAny } from 'zod';

/**
 * Valida e **transforma** o payload com o mesmo schema que o frontend usa.
 * Devolve 422 com a lista de campos — diferente de 400, que indica requisição
 * malformada; aqui a requisição está bem formada, só não é válida.
 */
@Injectable()
export class ZodValidationPipe implements PipeTransform {
  constructor(private readonly schema: ZodTypeAny) {}

  transform(value: unknown): unknown {
    const result = this.schema.safeParse(value);

    if (!result.success) {
      throw new UnprocessableEntityException({
        code: 'VALIDATION_ERROR',
        title: 'Dados inválidos',
        errors: result.error.issues.map((issue) => ({
          path: issue.path.join('.') || '(raiz)',
          message: issue.message,
        })),
      });
    }

    return result.data;
  }
}
