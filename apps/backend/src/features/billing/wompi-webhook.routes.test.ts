import { readFileSync } from 'node:fs';
import { describe, it, expect, vi, beforeEach } from 'vitest';
import request from 'supertest';

const { mockAdd } = vi.hoisted(() => ({ mockAdd: vi.fn() }));
vi.mock('../../config/queues.js', () => ({
  INBOUND_QUEUE_NAME: 'inbound-messages',
  KB_INDEX_QUEUE_NAME: 'kb-index',
  KB_INDEX_JOB_NAME: 'index-document',
  AI_REPLY_QUEUE_NAME: 'ai-reply',
  AI_REPLY_JOB_NAME: 'auto-reply',
  FLOW_RUNTIME_QUEUE_NAME: 'flow-runtime',
  FLOW_RESUME_JOB: 'resume',
  FLOW_REMINDER_JOB: 'reminder',
  REMINDER_SWEEP_JOB: 'sweep',
  REMINDER_SWEEP_SCHEDULER_ID: 'reminder-sweep',
  PAYMENT_EVENT_JOB: 'wompi-event',
  PAYMENT_EVENT_JOB_OPTS: { attempts: 5 },
  inboundQueue: { add: vi.fn() },
  aiReplyQueue: { add: vi.fn().mockResolvedValue(undefined) },
  kbIndexQueue: { add: vi.fn().mockResolvedValue(undefined) },
  flowRuntimeQueue: { add: vi.fn().mockResolvedValue(undefined), upsertJobScheduler: vi.fn() },
  paymentsQueue: { add: mockAdd },
}));

import app from '../../app.js';
import { getPaymentProvider } from '../../integrations/payments/payment-provider.factory.js';
import type { StubPaymentProvider } from '../../integrations/payments/stub-payment.provider.js';
import type { TransaccionProveedor } from '../../integrations/payments/payment-provider.interface.js';
import { PaymentEvent } from './payment-event.model.js';

const REF = 'SOFI-AAAAAAAAAAAAAAAAAAAAAAAA';

function tx(over: Partial<TransaccionProveedor> = {}): TransaccionProveedor {
  return {
    id: 'tx-100',
    reference: REF,
    estado: 'APROBADO',
    estadoProveedor: 'APPROVED',
    amountInCents: 11_900_000,
    currency: 'COP',
    metodo: 'CARD',
    detalle: null,
    ...over,
  };
}

const stub = (): StubPaymentProvider => getPaymentProvider() as StubPaymentProvider;
let ip = 0;
const post = (body: unknown, checksum?: string) => {
  const r = request(app)
    .post('/api/webhooks/wompi')
    .set('X-Forwarded-For', `198.51.100.${(ip = (ip % 250) + 1)}`);
  if (checksum !== undefined) r.set('X-Event-Checksum', checksum);
  return r.send(body as object);
};

describe('HT-PAY-02 — POST /api/webhooks/wompi', () => {
  beforeEach(() => {
    mockAdd.mockReset().mockResolvedValue(undefined);
  });

  it('checksum alterado, cabecera distinta, sin signature o JSON malformado → 401 sin encolar', async () => {
    const { body, checksum } = stub().construirEventoFirmado(tx());
    const b = body as { signature: { checksum: string } };

    const alterado = { ...b, signature: { ...b.signature, checksum: 'f'.repeat(64) } };
    expect((await post(alterado, 'f'.repeat(64))).status).toBe(401);
    expect((await post(body, 'a'.repeat(64))).status).toBe(401);
    expect((await post({ ...b, signature: undefined }, checksum)).status).toBe(401);
    const malo = await request(app)
      .post('/api/webhooks/wompi')
      .set('Content-Type', 'application/json')
      .set('X-Forwarded-For', '198.51.100.250')
      .send('{no es json');
    expect(malo.status).toBe(401);

    expect(mockAdd).not.toHaveBeenCalled();
    expect(await PaymentEvent.countDocuments({})).toBe(0);
  });

  it('evento válido → 200 y un job con jobId wompi-<sha256> y solo los campos del evento', async () => {
    const { body, checksum } = stub().construirEventoFirmado(tx());
    const res = await post(body, checksum);
    expect(res.status).toBe(200);
    expect(mockAdd).toHaveBeenCalledTimes(1);
    const [name, data, opts] = mockAdd.mock.calls[0] as [
      string,
      { claveIdempotencia: string; evento: Record<string, unknown> },
      { jobId: string },
    ];
    expect(name).toBe('wompi-event');
    expect(opts.jobId).toMatch(/^wompi-[0-9a-f]{64}$/);
    expect(Object.keys(data).sort()).toEqual(['claveIdempotencia', 'evento']);
    const serializado = JSON.stringify(data);
    expect(serializado).not.toContain(checksum);
    expect(serializado).not.toContain('signature');
  });

  it('el mismo evento con otro timestamp produce el mismo jobId', async () => {
    const a = stub().construirEventoFirmado(tx(), { timestamp: 1_700_000_000 });
    const b = stub().construirEventoFirmado(tx(), { timestamp: 1_700_000_999 });
    await post(a.body, a.checksum);
    await post(b.body, b.checksum);
    const ids = mockAdd.mock.calls.map((c) => (c[2] as { jobId: string }).jobId);
    expect(ids).toHaveLength(2);
    expect(ids[0]).toBe(ids[1]);
  });

  it('PENDING y APPROVED de la misma transacción son jobs distintos', async () => {
    const p = stub().construirEventoFirmado(tx({ estado: 'PENDIENTE', estadoProveedor: 'PENDING' }));
    const a = stub().construirEventoFirmado(tx());
    await post(p.body, p.checksum);
    await post(a.body, a.checksum);
    const ids = mockAdd.mock.calls.map((c) => (c[2] as { jobId: string }).jobId);
    expect(ids[0]).not.toBe(ids[1]);
  });

  it('si la cola lanza → 500', async () => {
    mockAdd.mockRejectedValue(new Error('redis caído'));
    const { body, checksum } = stub().construirEventoFirmado(tx());
    expect((await post(body, checksum)).status).toBe(500);
  });

  it('orden de montaje: limitador → rutas, antes de express.json, cookieParser y csrfGuard', () => {
    const src = readFileSync(new URL('../../app.ts', import.meta.url), 'utf8');
    const wompi = src.indexOf("app.use('/api/webhooks/wompi', crearLimitadorWebhookPagos(), wompiWebhookRoutes)");
    expect(wompi).toBeGreaterThan(-1);
    expect(wompi).toBeLessThan(src.indexOf('app.use(express.json())'));
    expect(wompi).toBeLessThan(src.indexOf('app.use(cookieParser())'));
    expect(wompi).toBeLessThan(src.indexOf('app.use(csrfGuard)'));
  });
});
