/**
 * Prisma devolve `BigInt` para colunas `BIGINT`. `JSON.stringify` não sabe
 * serializar `BigInt` e lança `TypeError` — matando a resposta inteira.
 *
 * Este shim converte para `number` (seguro até 2^53 centavos, muito além do
 * domínio) e lança se um valor realmente ameaçar essa faixa, para nunca
 * devolver um número silenciosamente errado.
 */
export function installBigIntSerialization(): void {
  const proto = BigInt.prototype as unknown as { toJSON?: () => number };

  if (proto.toJSON) return;

  proto.toJSON = function toJSON(this: bigint): number {
    if (this > BigInt(Number.MAX_SAFE_INTEGER) || this < BigInt(Number.MIN_SAFE_INTEGER)) {
      throw new RangeError(`BigInt ${this.toString()} excede a faixa segura de serialização.`);
    }
    return Number(this);
  };
}
