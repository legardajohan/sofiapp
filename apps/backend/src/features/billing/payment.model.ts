import { Schema, model } from 'mongoose';
import {
  ESTADOS_PAGO,
  PERIODOS_COBRO,
  RESPONSABILIDADES_FISCALES,
  TIPOS_DOCUMENTO_FISCAL,
} from '@sofiapp/shared';
import type { IPaymentDocument } from './billing.types.js';

const AceptacionesSchema = new Schema(
  {
    tokenAceptacionWompi: { type: String, required: true },
    tokenDatosPersonalesWompi: { type: String, required: true },
    versionTerminosSofi: { type: String, required: true },
    versionPoliticaDatos: { type: String, required: true },
    aceptadoEn: { type: Date, required: true },
    ip: { type: String, required: true },
  },
  { _id: false },
);

// Snapshot del perfil fiscal al crear el intento (HU-BILL-02): lo que se factura no cambia si el
// tenant edita su perfil después.
const DatosFiscalesSchema = new Schema(
  {
    tipoDocumento: { type: String, enum: TIPOS_DOCUMENTO_FISCAL, required: true },
    numeroDocumento: { type: String, required: true },
    dv: { type: String, default: null },
    razonSocial: { type: String, required: true },
    correoFacturacion: { type: String, required: true },
    telefono: { type: String, required: true },
    direccion: { type: String, required: true },
    departamento: { type: String, required: true },
    municipio: { type: String, required: true },
    responsabilidadesFiscales: [{ type: String, enum: RESPONSABILIDADES_FISCALES }],
  },
  { _id: false },
);

const PrecioSchema = new Schema(
  {
    totalCop: { type: Schema.Types.Decimal128, required: true },
    baseCop: { type: Schema.Types.Decimal128, required: true },
    ivaCop: { type: Schema.Types.Decimal128, required: true },
    ivaPct: { type: String, required: true },
  },
  { _id: false },
);

const PaymentSchema = new Schema<IPaymentDocument>(
  {
    tenantId: { type: Schema.Types.ObjectId, ref: 'Tenant', required: true, index: true },
    reference: { type: String, required: true },
    providerTransactionId: { type: String, default: null },
    amountInCents: {
      type: Number,
      required: true,
      min: 1,
      validate: { validator: Number.isSafeInteger, message: 'amountInCents debe ser entero' },
    },
    currency: { type: String, enum: ['COP'], default: 'COP', required: true },
    planId: { type: Schema.Types.ObjectId, ref: 'Plan', required: true },
    planVersion: { type: Number, required: true },
    periodo: { type: String, enum: PERIODOS_COBRO, required: true },
    precio: { type: PrecioSchema, required: true },
    estado: { type: String, enum: ESTADOS_PAGO, default: 'PENDIENTE', required: true },
    metodo: { type: String, default: null },
    detalleProveedor: { type: String, default: null, maxlength: 500 },
    aceptaciones: { type: AceptacionesSchema, required: true },
    // Opcional en el schema: los pagos previos a HU-BILL-02 no lo traen. `crearIntento` siempre lo fija.
    datosFiscales: { type: DatosFiscalesSchema },
    expiraEn: { type: Date, required: true },
    intentadoPor: { type: Schema.Types.ObjectId, ref: 'User', required: true },
    finalizadoEn: { type: Date, default: null },
    origenTransicion: {
      type: String,
      enum: ['webhook', 'conciliacion', 'consulta', null],
      default: null,
    },
  },
  { timestamps: true, collection: 'payments' },
);

// `reference` y `providerTransactionId` son únicos GLOBALES, no por tenant: cumplen el papel que
// `phoneNumberId` cumple en el webhook de Meta (ADR 0022).
PaymentSchema.index({ reference: 1 }, { unique: true });
PaymentSchema.index(
  { providerTransactionId: 1 },
  { unique: true, partialFilterExpression: { providerTransactionId: { $type: 'string' } } },
);
PaymentSchema.index({ tenantId: 1, createdAt: -1 });
// Un solo intento PENDIENTE por tenant: la base de datos lo garantiza aunque dos peticiones corran
// a la vez. HU-BILL-02 decide si reutiliza o expira el anterior.
PaymentSchema.index(
  { tenantId: 1, estado: 1 },
  { unique: true, partialFilterExpression: { estado: 'PENDIENTE' } },
);
// Barrido de HT-PAY-03 (PENDIENTE vencidos): cross-tenant por naturaleza, por eso NO empieza por
// `tenantId`. Solo proyectará identificadores (multi-tenancy.md §5).
PaymentSchema.index({ estado: 1, expiraEn: 1 });

export const Payment = model<IPaymentDocument>('Payment', PaymentSchema);
