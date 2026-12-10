import { BadRequestException } from '@nestjs/common';

/**
 * Cursor de paginação keyset.
 *
 * Guardamos o valor da última linha no campo de ordenação + o `id` como
 * desempate. É opaco para o cliente: ele só devolve o que recebeu. Isso evita
 * `OFFSET`, que fica lento e pula/repete linhas quando algo é inserido no meio.
 */
export interface CursorPayload {
  /** Valor da coluna de ordenação na última linha (string ou número). */
  v: string | number;
  /** Desempate estável. */
  id: string;
}

export function encodeCursor(payload: CursorPayload): string {
  return Buffer.from(JSON.stringify(payload), 'utf8').toString('base64url');
}

export function decodeCursor(cursor: string | undefined): CursorPayload | null {
  if (!cursor) return null;

  try {
    const parsed: unknown = JSON.parse(Buffer.from(cursor, 'base64url').toString('utf8'));
    if (
      typeof parsed === 'object' &&
      parsed !== null &&
      typeof (parsed as CursorPayload).id === 'string' &&
      (typeof (parsed as CursorPayload).v === 'string' ||
        typeof (parsed as CursorPayload).v === 'number')
    ) {
      return parsed as CursorPayload;
    }
  } catch {
    // cai no erro padronizado abaixo
  }

  throw new BadRequestException({
    code: 'INVALID_CURSOR',
    title: 'Paginação inválida',
    detail: 'Recarregue a lista para continuar de onde parou.',
  });
}
