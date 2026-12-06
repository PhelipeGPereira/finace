import 'fastify';
import type { AuthContext } from '../core/auth/auth.types';

declare module 'fastify' {
  interface FastifyRequest {
    auth?: AuthContext;
  }
}
