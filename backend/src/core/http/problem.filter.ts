import {
  ArgumentsHost,
  Catch,
  ExceptionFilter,
  HttpException,
  HttpStatus,
  Logger,
} from '@nestjs/common';
import { Prisma } from '@prisma/client';
import type { FastifyReply, FastifyRequest } from 'fastify';
import type { ApiProblem } from '@finace/shared';

/**
 * Todo erro sai no mesmo formato (RFC 7807-ish), com `code` estável e
 * `requestId` para correlacionar com o log. O frontend nunca precisa
 * adivinhar a forma do erro.
 */
@Catch()
export class ProblemFilter implements ExceptionFilter {
  private readonly logger = new Logger(ProblemFilter.name);

  catch(exception: unknown, host: ArgumentsHost): void {
    const ctx = host.switchToHttp();
    const reply = ctx.getResponse<FastifyReply>();
    const request = ctx.getRequest<FastifyRequest>();
    const requestId = typeof request.id === 'string' ? request.id : undefined;

    const problem = this.toProblem(exception, requestId);

    if (problem.status >= 500) {
      this.logger.error(
        `${request.method} ${request.url} → ${problem.status} [${problem.code}]`,
        exception instanceof Error ? exception.stack : String(exception),
      );
    } else {
      this.logger.warn(`${request.method} ${request.url} → ${problem.status} [${problem.code}]`);
    }

    void reply
      .status(problem.status)
      .header('content-type', 'application/problem+json; charset=utf-8')
      .send(problem);
  }

  private toProblem(exception: unknown, requestId?: string): ApiProblem {
    if (exception instanceof HttpException) {
      const status = exception.getStatus();
      const response = exception.getResponse();
      const base = typeof response === 'object' && response !== null ? (response as any) : {};

      return {
        type: `https://finace.app/errors/${base.code ?? 'http-error'}`,
        title: base.title ?? (typeof response === 'string' ? response : exception.message),
        status,
        code: base.code ?? defaultCode(status),
        detail: base.detail ?? (typeof response === 'string' ? response : undefined),
        requestId,
        errors: base.errors,
      };
    }

    if (exception instanceof Prisma.PrismaClientKnownRequestError) {
      const mapped = mapPrismaError(exception);
      return { ...mapped, requestId };
    }

    if (exception instanceof Prisma.PrismaClientValidationError) {
      return {
        type: 'https://finace.app/errors/data-layer',
        title: 'Requisição inválida para o banco de dados',
        status: HttpStatus.BAD_REQUEST,
        code: 'DATA_LAYER_VALIDATION',
        requestId,
      };
    }

    return {
      type: 'https://finace.app/errors/internal',
      title: 'Erro interno inesperado',
      status: HttpStatus.INTERNAL_SERVER_ERROR,
      code: 'INTERNAL_ERROR',
      detail: 'Nossa equipe foi notificada. Tente novamente em instantes.',
      requestId,
    };
  }
}

function defaultCode(status: number): string {
  switch (status) {
    case 400:
      return 'BAD_REQUEST';
    case 401:
      return 'UNAUTHENTICATED';
    case 403:
      return 'FORBIDDEN';
    case 404:
      return 'NOT_FOUND';
    case 409:
      return 'CONFLICT';
    case 422:
      return 'VALIDATION_ERROR';
    case 429:
      return 'RATE_LIMITED';
    default:
      return 'ERROR';
  }
}

function mapPrismaError(error: Prisma.PrismaClientKnownRequestError): ApiProblem {
  switch (error.code) {
    case 'P2002': {
      const target = Array.isArray(error.meta?.target)
        ? error.meta?.target.join(', ')
        : 'campo único';
      return {
        type: 'https://finace.app/errors/conflict',
        title: 'Registro já existe',
        status: HttpStatus.CONFLICT,
        code: 'UNIQUE_CONSTRAINT',
        detail: `Já existe um registro com este valor (${target}).`,
      };
    }
    case 'P2025':
      return {
        type: 'https://finace.app/errors/not-found',
        title: 'Registro não encontrado',
        status: HttpStatus.NOT_FOUND,
        code: 'NOT_FOUND',
      };
    case 'P2003':
      return {
        type: 'https://finace.app/errors/conflict',
        title: 'Registro referenciado não existe',
        status: HttpStatus.CONFLICT,
        code: 'FOREIGN_KEY',
      };
    default:
      return {
        type: 'https://finace.app/errors/data-layer',
        title: 'Falha ao acessar o banco de dados',
        status: HttpStatus.INTERNAL_SERVER_ERROR,
        code: `PRISMA_${error.code}`,
      };
  }
}
