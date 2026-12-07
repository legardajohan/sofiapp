import { describe, expect, it } from 'vitest';
import type { TransaccionProveedor } from './payment-provider.interface.js';
import {
  STUB_INTEGRITY_SECRET,
  createStubPaymentProvider,
} from './stub-payment.provider.js';
import { firmarIntegridad } from './wompi.signature.js';

const REF = 'SOFI-AAAAAAAAAAAAAAAAAAAAAAAA';
const TX: TransaccionProveedor = {
  id: 'stub-tx-1',
  reference: REF,
  estado: 'APROBADO',
  estadoProveedor: 'APPROVED',
  amountInCents: 5000000,
  currency: 'COP',
  metodo: 'CARD',
  detalle: null,
};

describe('stub payment provider', () => {
  it('crearIntento honors redirectUrl and falls back to the default without it', async () => {
    const p = createStubPaymentProvider();
    const expiraEn = new Date(Date.now() + 3_600_000);
    const con = await p.crearIntento({
      reference: REF,
      amountInCents: 1000,
      expiraEn,
      redirectUrl: 'http://localhost/retorno?ref=X',
    });
    const sin = await p.crearIntento({ reference: REF, amountInCents: 1000, expiraEn });
    expect(con.redirectUrl).toBe('http://localhost/retorno?ref=X');
    expect(sin.redirectUrl).toBe('http://localhost/stub-redirect');
  });

  it('crearIntento firma con STUB_INTEGRITY_SECRET', async () => {
    const p = createStubPaymentProvider();
    const expiraEn = new Date(Date.now() + 3_600_000);
    const r = await p.crearIntento({ reference: REF, amountInCents: 1000, expiraEn });
    expect(r.signatureIntegrity).toBe(
      firmarIntegridad({
        reference: REF,
        amountInCents: 1000,
        currency: 'COP',
        expirationTime: expiraEn.toISOString(),
        integritySecret: STUB_INTEGRITY_SECRET,
      }),
    );
  });

  it('transacción sembrada se consulta por id y por referencia', async () => {
    const p = createStubPaymentProvider();
    p.sembrarTransaccion(TX);
    await expect(p.consultarTransaccion(TX.id)).resolves.toEqual(TX);
    await expect(p.buscarPorReferencia(REF)).resolves.toEqual(TX);
  });

  it('no sembrada → 404 / null', async () => {
    const p = createStubPaymentProvider();
    await expect(p.consultarTransaccion('nada')).rejects.toMatchObject({ statusCode: 404 });
    await expect(p.buscarPorReferencia(REF)).resolves.toBeNull();
  });

  it('obtenerTokensAceptacion devuelve tokens reconocibles', async () => {
    const t = await createStubPaymentProvider().obtenerTokensAceptacion();
    expect(t.aceptacion.token).toContain('stub');
    expect(t.datosPersonales.token).toContain('stub');
  });

  it('construirEventoFirmado → verificarEvento válido; con monto cambiado → inválido', () => {
    const p = createStubPaymentProvider();
    const { body, checksum } = p.construirEventoFirmado(TX);
    const ok = p.verificarEvento(body, checksum);
    expect(ok.valido).toBe(true);
    if (ok.valido) expect(ok.evento).toMatchObject({ transaccionId: TX.id, estado: 'APROBADO', reference: REF });

    const alterado = structuredClone(body) as { data: { transaction: { amount_in_cents: number } } };
    alterado.data.transaction.amount_in_cents = 1;
    expect(p.verificarEvento(alterado, checksum)).toEqual({ valido: false });
  });
});

describe('stub payment sources (HU-BILL-04)', () => {
  const ACC = { acceptanceToken: 'a', personalDataAuthToken: 'b' };

  it('special tokens give DECLINED, PENDING and an Amex BIN; others an AVAILABLE Visa', async () => {
    const p = createStubPaymentProvider();
    expect((await p.createPaymentSource('tok_test_declined_1', 'a@a.co', ACC)).status).toBe('DECLINED');
    const pending = await p.createPaymentSource('tok_test_pending_1', 'a@a.co', ACC);
    expect(pending.status).toBe('PENDING');
    p.setPaymentSourceStatus(pending.id, 'AVAILABLE');
    expect((await p.getPaymentSource(pending.id)).status).toBe('AVAILABLE');
    const amex = await p.createPaymentSource('tok_test_amex_1', 'a@a.co', ACC);
    expect((await p.getPaymentSource(amex.id)).card?.bin).toBe('378282');
    const visa = await p.createPaymentSource('tok_test_ok', 'a@a.co', ACC);
    expect(visa.card).toBeNull(); // like Wompi's POST
    expect((await p.getPaymentSource(visa.id)).card).toMatchObject({ last4: '4242', expYear: 2030 });
    await expect(p.createPaymentSource('tok_test_invalid', 'a@a.co', ACC)).rejects.toMatchObject({
      statusCode: 422,
    });
  });

  it('charge outcomes are configurable and every call is recorded', async () => {
    const p = createStubPaymentProvider();
    const params = {
      paymentSourceId: '1001',
      reference: REF,
      amountInCents: 1000,
      currency: 'COP' as const,
      customerEmail: 'a@a.co',
      recurrent: true,
    };
    expect((await p.chargePaymentSource(params)).estado).toBe('PENDIENTE');
    p.setNextChargeOutcome('APPROVED');
    const approved = await p.chargePaymentSource(params);
    expect(approved.estado).toBe('APROBADO');
    expect(await p.consultarTransaccion(approved.id)).toEqual(approved);
    p.setNextChargeOutcome('throw');
    await expect(p.chargePaymentSource(params)).rejects.toMatchObject({ statusCode: 504 });
    expect(p.chargeCalls).toHaveLength(3);
  });
});
