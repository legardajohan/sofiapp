import { createHash, timingSafeEqual } from 'node:crypto';

export interface EntradaFirma {
  reference: string;
  amountInCents: number;
  currency: string;
  /** Omitted for API transactions such as a payment-source charge (HU-BILL-04). */
  expirationTime?: string;
  integritySecret: string;
}

const sha256Hex = (texto: string): string => createHash('sha256').update(texto).digest('hex');

/**
 * Firma de integridad: SHA256(reference + monto + moneda + [expiración] + secreto). Without
 * `expirationTime` the expiry is simply left out of the chain.
 */
export function firmarIntegridad(i: EntradaFirma): string {
  return sha256Hex(
    `${i.reference}${i.amountInCents}${i.currency}${i.expirationTime ?? ''}${i.integritySecret}`,
  );
}

/** Checksum de un evento: SHA256(valores en orden + timestamp + secreto de eventos). */
export function calcularChecksumEvento(
  valores: readonly string[],
  timestamp: number,
  eventsSecret: string,
): string {
  return sha256Hex(`${valores.join('')}${timestamp}${eventsSecret}`);
}

/** Comparación en tiempo constante, sin distinguir mayúsculas; longitudes distintas → `false`. */
export function checksumsIguales(a: string, b: string): boolean {
  const x = Buffer.from(a.toLowerCase());
  const y = Buffer.from(b.toLowerCase());
  if (x.length !== y.length) return false;
  return timingSafeEqual(x, y);
}
