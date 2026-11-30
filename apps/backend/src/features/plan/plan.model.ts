import { Schema, model } from 'mongoose';
import { PERFILES_BASE } from '../admin-profile/admin-profile.constants.js';
import type { IPlanDocument } from './plan.types.js';

// NOTA multi-tenancy: `Plan` es un catálogo GLOBAL (sin `tenantId`), igual que `Tenant`.
// Lo referencian los tenants vía `tenants.planId`. Su gestión es exclusiva del superadmin.

const LimitesSchema = new Schema(
  {
    usuarios: { type: Number, required: true, min: 0 },
    administradores: { type: Number, required: true, min: 1 },
    mensajesMes: { type: Number, required: true, min: 0 },
    leads: { type: Number, required: true, min: 0 },
    campanasMes: { type: Number, required: true, min: 0 },
  },
  { _id: false },
);

// Snapshot financiero (dinero como string: registro inmutable). Reutilizado por `tenant` para
// congelar el precio contratado (no-retroactividad, ADR 0005 / CA-24).
const CostoSnapshotSchema = new Schema(
  {
    concepto: { type: String, required: true },
    currency: { type: String, enum: ['COP', 'USD'], required: true },
    valorOriginal: { type: String, required: true },
    tasaUsada: { type: String },
    valorConvertidoCop: { type: String, required: true },
  },
  { _id: false },
);

export const FotografiaFinancieraSchema = new Schema(
  {
    trmOficial: { type: String, required: true },
    fechaVigenciaTrm: { type: String, required: true },
    proteccionCambiariaPct: { type: Number, required: true },
    tasaEfectiva: { type: String, required: true },
    subtotalAdministradoresCop: { type: String, required: true },
    costosUnitarios: { type: [CostoSnapshotSchema], default: [] },
    costoOperativoCop: { type: String, required: true },
    utilidadPct: { type: Number, required: true },
    precioSugeridoCop: { type: String, required: true },
    precioSugeridoUsd: { type: String, required: true },
    precioFinalCop: { type: String, required: true },
    precioFinalUsd: { type: String, required: true },
  },
  { _id: false },
);

// Precios COP por periodo (ADR 0005: Decimal128). Todos opcionales: solo se cobran los periodos
// que tienen precio.
const PreciosPlanSchema = new Schema(
  {
    mensual: { type: Schema.Types.Decimal128 },
    trimestral: { type: Schema.Types.Decimal128 },
    semestral: { type: Schema.Types.Decimal128 },
    anual: { type: Schema.Types.Decimal128 },
  },
  { _id: false },
);

const PlanSchema = new Schema<IPlanDocument>(
  {
    nombre: { type: String, required: true, unique: true, trim: true },
    descripcion: { type: String, trim: true, maxlength: 500 },
    limites: { type: LimitesSchema, required: true },
    perfilesPermitidos: { type: [String], enum: [...PERFILES_BASE], default: [] },
    precio: { type: Number, required: true, min: 0 },
    precios: { type: PreciosPlanSchema, default: () => ({}) },
    costoEstimado: { type: Number, min: 0 },
    activo: { type: Boolean, default: true },
    numeroVersion: { type: Number, required: true, default: 1, min: 1 },
    fotografiaFinanciera: { type: FotografiaFinancieraSchema },
    // Not `required`: legacy plans lack it until `migrate:plan-catalog`; Zod enforces it on create.
    tier: { type: Number, min: 1, validate: Number.isInteger },
    featured: { type: Boolean, default: false },
  },
  { timestamps: true },
);

// Safety net for "only one featured plan" (ADR 0024 §2).
PlanSchema.index({ featured: 1 }, { unique: true, partialFilterExpression: { featured: true } });

export const Plan = model<IPlanDocument>('Plan', PlanSchema);
