import { Readable } from 'node:stream';
import jwt from 'jsonwebtoken';
import { vi } from 'vitest';
import { Types } from 'mongoose';
import type { IMediaStorage } from '../../integrations/storage/index.js';
import { createPayablePlan, SECRET, validProfile } from '../billing/billing.test-helpers.js';
import { dtoPago } from '../billing/billing.fixtures.js';
import { crearPagoPendiente } from '../billing/payment.service.js';
import { aplicarTransaccionProveedor } from '../billing/payment.aplicacion.js';
import type { IFiscalData } from '../billing/billing.types.js';
import { Invoice } from './invoice.model.js';
import type { IInvoice } from './invoice.types.js';

// HU-BILL-07 test utilities. Not a test.

export const SUPERADMIN_ID = '507f1f77bcf86cd799439011';

export function superadminToken(): string {
  return jwt.sign(
    { sub: SUPERADMIN_ID, tenantId: null, email: 's@s.com', nombre: 'S', rol: 'superadmin', activo: true },
    SECRET,
    { expiresIn: '1h' },
  );
}

/** Non-principal company admin. */
export function plainAdminToken(tenantId: string): string {
  return jwt.sign(
    {
      sub: new Types.ObjectId().toHexString(),
      tenantId,
      email: 'x@x.com',
      nombre: 'X',
      rol: 'admin',
      rolEmpresa: 'asesor',
      activo: true,
    },
    SECRET,
    { expiresIn: '1h' },
  );
}

export interface IStorageDouble {
  storage: IMediaStorage;
  objects: Map<string, Buffer>;
  guardar: ReturnType<typeof vi.fn>;
  leer: ReturnType<typeof vi.fn>;
  urlFirmada: ReturnType<typeof vi.fn>;
  eliminar: ReturnType<typeof vi.fn>;
}

/** In-memory storage. `signed: true` behaves like Spaces (signed URLs), `false` like local disk. */
export function makeStorageDouble(signed: boolean): IStorageDouble {
  const objects = new Map<string, Buffer>();
  const guardar = vi.fn(
    async ({ key, contenido, mimeType }: { key: string; contenido: Buffer; mimeType: string }) => {
      objects.set(key, contenido);
      return { key, mimeType, tamanoBytes: contenido.byteLength };
    },
  );
  const leer = vi.fn(async (key: string) => {
    const buf = objects.get(key) ?? Buffer.from('');
    return { stream: Readable.from(buf), mimeType: 'application/octet-stream', tamanoBytes: buf.byteLength };
  });
  const urlFirmada = vi.fn(async (key: string, ttl?: number) =>
    signed ? `https://spaces.test/${key}?ttl=${ttl ?? 0}` : null,
  );
  const eliminar = vi.fn(async (key: string) => {
    objects.delete(key);
  });
  return {
    storage: { driver: signed ? 'spaces' : 'local', guardar, leer, urlFirmada, eliminar } as unknown as IMediaStorage,
    objects,
    guardar,
    leer,
    urlFirmada,
    eliminar,
  };
}

export const PDF_BYTES = Buffer.from('%PDF-1.7 fake invoice');
export const XML_BYTES = Buffer.from('<?xml version="1.0"?><Invoice/>');
export const VALID_CUFE = 'a'.repeat(96);

/** Approves a fresh payment of the tenant through the real flow and returns its invoice. */
export async function createPendingInvoiceFor(
  tenantId: string,
  options: { fiscalData?: IFiscalData | null; total?: string } = {},
): Promise<IInvoice & { _id: Types.ObjectId }> {
  const planId = await createPayablePlan();
  const fiscalData = options.fiscalData === null ? undefined : (options.fiscalData ?? validProfile());
  const payment = await crearPagoPendiente(
    tenantId,
    dtoPago({
      planId,
      precioTotalCop: options.total ?? '119000.00',
      ...(fiscalData ? { fiscalData } : {}),
    }),
  );
  await aplicarTransaccionProveedor(
    tenantId,
    payment._id,
    {
      id: `tx-${payment._id}`,
      reference: payment.reference,
      estado: 'APROBADO',
      estadoProveedor: 'APPROVED',
      amountInCents: payment.amountInCents,
      currency: 'COP',
      metodo: 'CARD',
      detalle: null,
    },
    'webhook',
  );
  const invoice = await Invoice.findOne({ paymentId: payment._id }).lean();
  if (!invoice) throw new Error('test helper: the invoice was not created');
  return invoice;
}
