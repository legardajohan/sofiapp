import { esReferenciaValida } from '../../features/billing/payment.reference.js';
import { AppError } from '../../utils/AppError.js';
import type {
  ChargePaymentSourceParams,
  IPaymentProvider,
  PaymentSourceStatus,
  ProviderPaymentSource,
  TransaccionProveedor,
} from './payment-provider.interface.js';
import { mapearEstadoWompi } from './wompi.estado.js';
import { verificarEventoWompi } from './wompi.event.js';
import { calcularChecksumEvento, firmarIntegridad } from './wompi.signature.js';

export const STUB_INTEGRITY_SECRET = 'stub_integrity_secret';
export const STUB_EVENTS_SECRET = 'stub_events_secret';

const PROPIEDADES_EVENTO = [
  'transaction.id',
  'transaction.status',
  'transaction.amount_in_cents',
] as const;

/** Outcome of the next `chargePaymentSource`: a Wompi status, or a failed POST. */
export type StubChargeOutcome = 'APPROVED' | 'DECLINED' | 'ERROR' | 'VOIDED' | 'PENDING' | 'throw' | 'reject';

/**
 * Special test tokens (HU-BILL-04): `tok_test_declined…` → DECLINED, `tok_test_pending…` → PENDING,
 * `tok_test_amex…` → an American Express BIN, `tok_test_invalid…` → Wompi 422. Anything else is an
 * AVAILABLE Visa ending in 4242, expiring 12/2030.
 */
export interface StubPaymentProvider extends IPaymentProvider {
  setPaymentSourceStatus(id: string, status: PaymentSourceStatus): void;
  setNextChargeOutcome(outcome: StubChargeOutcome): void;
  /** Every `chargePaymentSource` call, in order. */
  readonly chargeCalls: ChargePaymentSourceParams[];
  /** Every `createPaymentSource` call (token and e-mail only, for assertions). */
  readonly createSourceCalls: { token: string; customerEmail: string }[];
  resetPaymentSources(): void;
  sembrarTransaccion(t: TransaccionProveedor): void;
  construirEventoFirmado(
    t: TransaccionProveedor,
    opciones?: { timestamp?: number },
  ): { body: unknown; checksum: string };
}

/** Determinista y sin red. Reutiliza las funciones puras de Wompi: las firmas son reales. */
export function createStubPaymentProvider(): StubPaymentProvider {
  const transacciones = new Map<string, TransaccionProveedor>();
  const sources = new Map<string, ProviderPaymentSource>();
  const chargeCalls: ChargePaymentSourceParams[] = [];
  const createSourceCalls: { token: string; customerEmail: string }[] = [];
  let nextSourceId = 1000;
  let nextTxId = 1;
  let nextOutcome: StubChargeOutcome = 'PENDING';

  function sourceFor(token: string): ProviderPaymentSource {
    nextSourceId += 1;
    const id = String(nextSourceId);
    const status: PaymentSourceStatus = token.startsWith('tok_test_declined')
      ? 'DECLINED'
      : token.startsWith('tok_test_pending')
        ? 'PENDING'
        : 'AVAILABLE';
    const bin = token.startsWith('tok_test_amex') ? '378282' : '424242';
    const last4 = token.startsWith('tok_test_amex') ? '0005' : '4242';
    return {
      id,
      status,
      providerStatus: status,
      card: { bin, last4, expMonth: 12, expYear: 2030, brand: null },
    };
  }

  return {
    nombre: 'stub',

    crearIntento(p) {
      if (!esReferenciaValida(p.reference)) {
        return Promise.reject(new AppError('Referencia de pago inválida', 400));
      }
      if (!Number.isSafeInteger(p.amountInCents) || p.amountInCents < 1) {
        return Promise.reject(new AppError('Monto inválido', 400));
      }
      const expirationTime = p.expiraEn.toISOString();
      return Promise.resolve({
        publicKey: 'pub_test_stub',
        currency: 'COP' as const,
        amountInCents: p.amountInCents,
        reference: p.reference,
        expirationTime,
        signatureIntegrity: firmarIntegridad({
          reference: p.reference,
          amountInCents: p.amountInCents,
          currency: 'COP',
          expirationTime,
          integritySecret: STUB_INTEGRITY_SECRET,
        }),
        redirectUrl: p.redirectUrl ?? 'http://localhost/stub-redirect',
      });
    },

    obtenerTokensAceptacion() {
      return Promise.resolve({
        aceptacion: { token: 'stub_acceptance_token', urlTerminos: 'http://localhost/stub-terminos' },
        datosPersonales: {
          token: 'stub_personal_data_token',
          urlPolitica: 'http://localhost/stub-politica',
        },
      });
    },

    consultarTransaccion(id) {
      const t = transacciones.get(id);
      if (!t) return Promise.reject(new AppError('Recurso no encontrado en la pasarela', 404));
      return Promise.resolve(t);
    },

    buscarPorReferencia(reference) {
      for (const t of transacciones.values()) {
        if (t.reference === reference) return Promise.resolve(t);
      }
      return Promise.resolve(null);
    },

    verificarEvento(body, checksumCabecera) {
      return verificarEventoWompi(body, checksumCabecera, STUB_EVENTS_SECRET);
    },

    createPaymentSource(token, customerEmail) {
      createSourceCalls.push({ token, customerEmail });
      if (!token.startsWith('tok_test_')) {
        return Promise.reject(new AppError('Token de tarjeta inválido', 400));
      }
      if (token.startsWith('tok_test_invalid')) {
        return Promise.reject(new AppError('La pasarela rechazó la operación', 422));
      }
      const source = sourceFor(token);
      sources.set(source.id, source);
      // Like Wompi: the POST response carries no card data, only the status.
      return Promise.resolve({ ...source, card: null });
    },

    getPaymentSource(id) {
      const source = sources.get(id);
      if (!source) return Promise.reject(new AppError('Recurso no encontrado en la pasarela', 404));
      return Promise.resolve(source);
    },

    chargePaymentSource(p) {
      chargeCalls.push({ ...p });
      if (!esReferenciaValida(p.reference)) {
        return Promise.reject(new AppError('Referencia de pago inválida', 400));
      }
      if (nextOutcome === 'throw') {
        return Promise.reject(new AppError('La pasarela de pagos no respondió a tiempo', 504));
      }
      if (nextOutcome === 'reject') {
        return Promise.reject(new AppError('La pasarela rechazó la operación', 422));
      }
      const tx: TransaccionProveedor = {
        id: `stub-charge-${nextTxId++}`,
        reference: p.reference,
        estado: mapearEstadoWompi(nextOutcome),
        estadoProveedor: nextOutcome,
        amountInCents: p.amountInCents,
        currency: p.currency,
        metodo: 'CARD',
        detalle: null,
      };
      transacciones.set(tx.id, tx);
      return Promise.resolve(tx);
    },

    setPaymentSourceStatus(id, status) {
      const source = sources.get(id);
      if (source) sources.set(id, { ...source, status, providerStatus: status });
    },

    setNextChargeOutcome(outcome) {
      nextOutcome = outcome;
    },

    chargeCalls,
    createSourceCalls,

    resetPaymentSources() {
      sources.clear();
      chargeCalls.length = 0;
      createSourceCalls.length = 0;
      nextOutcome = 'PENDING';
    },

    sembrarTransaccion(t) {
      transacciones.set(t.id, t);
    },

    construirEventoFirmado(t, opciones = {}) {
      const timestamp = opciones.timestamp ?? Math.floor(Date.now() / 1000);
      const estadoProveedor = t.estadoProveedor;
      const checksum = calcularChecksumEvento(
        [t.id, estadoProveedor, String(t.amountInCents)],
        timestamp,
        STUB_EVENTS_SECRET,
      );
      const body = {
        event: 'transaction.updated',
        data: {
          transaction: {
            id: t.id,
            status: estadoProveedor,
            amount_in_cents: t.amountInCents,
            currency: t.currency,
            reference: t.reference,
          },
        },
        environment: 'test',
        timestamp,
        signature: { properties: [...PROPIEDADES_EVENTO], checksum },
      };
      return { body, checksum };
    },
  };
}
