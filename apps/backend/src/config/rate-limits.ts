// Ventanas y prefijos de Redis de los limitadores de pagos (HT-PAY-05). El máximo sale de `env`;
// ventana y prefijo son constantes: cambiarlos es una decisión de código, no de despliegue.

export const LIMITE_WEBHOOK_PAGOS = { ventanaMs: 60_000, prefijo: 'rl:pagos:webhook:' } as const;

// Mobile login (MOB-01): per IP + email hash, so users behind the same carrier NAT do not block
// each other.
export const LIMITE_LOGIN_MOVIL = {
  ventanaMs: 15 * 60_000,
  prefijo: 'rl:auth:mobile-login:',
} as const;

export const LIMITE_INTENTOS_PAGO = {
  ventanaMs: 10 * 60_000,
  prefijo: 'rl:pagos:intentos:',
} as const;

// HU-BILL-04 — saving a card (POST /api/billing/payment-method): per tenant of the token.
export const PAYMENT_METHOD_LIMIT = {
  ventanaMs: 10 * 60_000,
  prefijo: 'rl:billing:payment-method:',
} as const;
