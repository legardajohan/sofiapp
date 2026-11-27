import { Schema, model } from 'mongoose';
import { RESPONSABILIDADES_FISCALES, TIPOS_DOCUMENTO_FISCAL } from '@sofiapp/shared';
import { FotografiaFinancieraSchema } from '../plan/plan.model.js';
import { ZONA_HORARIA_DEFAULT, type ITenantDocument } from './tenant.types.js';

const CampoCapturaSchema = new Schema(
  {
    key: { type: String, required: true },
    label: { type: String, required: true },
    tipo: { type: String, enum: ['string', 'number', 'enum'], required: true },
    opciones: [String],
  },
  { _id: false }
);

// HU-FLOW-02 — política del tenant sobre TODAS sus conversaciones (no un paso de flujo). Arranca
// `activo: false`: nadie empieza a enviar mensajes automáticos a sus clientes sin haberlo pedido.
const RecordatorioSchema = new Schema(
  {
    activo: { type: Boolean, required: true, default: false },
    antelacionMinutos: { type: Number, required: true, default: 120 },
    texto: { type: String },
    templateId: { type: Schema.Types.ObjectId, ref: 'WhatsAppTemplate' },
  },
  { _id: false },
);

// HU-OMNI-07 — límite de las notas de voz. Sin defaults en el schema A PROPÓSITO: un campo ausente
// significa "usa `NOTAS_DE_VOZ_DEFAULT`", y así cambiar el default no exige migrar documentos.
const NotasDeVozSchema = new Schema(
  {
    maxDuracionSegundos: { type: Number },
    maxBytes: { type: Number },
  },
  { _id: false },
);

// HU-BILL-02 — datos reutilizables para facturar. Subdocumento opcional: sin `default`.
export const PerfilFiscalSchema = new Schema(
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
    responsabilidadesFiscales: {
      type: [{ type: String, enum: RESPONSABILIDADES_FISCALES }],
      default: ['R-99-PN'],
    },
    actualizadoEn: { type: Date, required: true },
  },
  { _id: false },
);

const TenantSchema = new Schema<ITenantDocument>(
  {
    nombre: { type: String, required: true },
    slug: { type: String, required: true, unique: true, lowercase: true, trim: true },
    nit: { type: String },
    contacto: {
      email: { type: String, required: true },
      telefono: { type: String, required: true },
    },
    estado: {
      type: String,
      enum: ['activo', 'suspendido', 'prueba'],
      default: 'prueba',
      required: true,
    },
    planId: { type: Schema.Types.ObjectId, ref: 'Plan' },
    camposCaptura: { type: [CampoCapturaSchema], default: [] },
    // Precio contratado congelado al asignar el plan (no-retroactividad — CA-24).
    fotografiaFinancieraContratada: { type: FotografiaFinancieraSchema },
    planContratadoVersion: { type: Number },
    fechaContratacion: { type: Date },
    semaforoTagsSeeded: { type: Boolean, default: false },
    opcionesContactoSeeded: { type: Boolean, default: false },
    estadosSeeded: { type: Boolean, default: false },
    semaforosSeeded: { type: Boolean, default: false },
    kbVersion: { type: Number, default: 1 },
    recordatorio: { type: RecordatorioSchema, default: () => ({}) },
    notasDeVoz: { type: NotasDeVozSchema },
    // HU-MARK-07. Ausente en tenants anteriores: se lee con `ZONA_HORARIA_DEFAULT`.
    zonaHoraria: { type: String, trim: true, default: ZONA_HORARIA_DEFAULT },
    perfilFiscal: { type: PerfilFiscalSchema },
  },
  { timestamps: true }
);

export const Tenant = model<ITenantDocument>('Tenant', TenantSchema);
export const TenantModel = Tenant;
