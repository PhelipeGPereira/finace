import { Body, Param, Query } from '@nestjs/common';
import type { ZodTypeAny } from 'zod';
import { ZodValidationPipe } from './zod-validation.pipe';

/** `@ZBody(schema)` — valida o corpo da requisição com Zod. */
export const ZBody = (schema: ZodTypeAny): ParameterDecorator =>
  Body(new ZodValidationPipe(schema));

/** `@ZQuery(schema)` — valida e converte query params (string → número, etc.). */
export const ZQuery = (schema: ZodTypeAny): ParameterDecorator =>
  Query(new ZodValidationPipe(schema));

/** `@ZParam(schema)` — valida path params. */
export const ZParam = (schema: ZodTypeAny): ParameterDecorator =>
  Param(new ZodValidationPipe(schema));
