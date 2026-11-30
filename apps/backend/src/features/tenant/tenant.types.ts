import type { Document, Types } from 'mongoose';
import type { FiscalDocumentType, PeriodoCobro, TaxResponsibility } from '@sofiapp/shared';
import { z } from 'zod';
import type { IFotografiaFinanciera } from '../plan/plan.types.js';
import type { IAdminSubscriptionResponse } from '../billing/billing.types.js';
import {
  createTenantSchema,
  updateTenantSchema,
  updateTenantStatusSchema,
  updateReminderSchema,
} from './tenant.validation.js';

export type EstadoTenant = 'activo' | 'suspendido' | 'prueba';

export interface ICampoCaptura {
  key: string;
  label: string;
  tipo: 'string' | 'number' | 'enum';
  opciones?: string[];
}

/** Data for the DIAN invoice (HU-BILL-02). Edited through `PUT /api/billing/fiscal-profile`. */
export interface IFiscalProfile {
  documentType: FiscalDocumentType;
  /** Digits only for NIT/CC; alphanumeric for CE/PP. */
  documentNumber: string;
  /** One digit; NIT only. */
  checkDigit: string | null;
  legalName: string;
  billingEmail: string;
  phone: string;
  address: string;
  /** Colombian department, free text (no DIVIPOLA code). */
  state: string;
  city: string;
  taxResponsibilities: TaxResponsibility[];
  updatedAt: Date;
}

export interface ITenant {
  nombre: string;
  slug: string;
  nit?: string;
  contacto: { email: string; telefono: string };
  estado: EstadoTenant;
  planId?: Types.ObjectId;
  camposCaptura: ICampoCaptura[];
  // Precio contratado CONGELADO al asignar el plan (no-retroactividad — CA-24).
  fotografiaFinancieraContratada?: IFotografiaFinanciera;
  planContratadoVersion?: number;
  fechaContratacion?: Date;
  /**
   * Marca que las etiquetas de semaforización ya se sembraron en este tenant. Existe para que el
   * backfill de arranque no vuelva a crearlas: desde HU-OMNI-04 el administrador puede borrarlas,
   * y sin esta marca el `upsert` las resucitaría en el siguiente despliegue.
   */
  semaforoTagsSeeded?: boolean;
  /**
   * Lo mismo para los catálogos de interés / objeción / rol de la ficha del contacto (HU-CRM-02):
   * distingue "este tenant nunca los tuvo" de "el administrador borró esa opción a propósito".
   */
  opcionesContactoSeeded?: boolean;
  /** Pipeline de leads sembrado (HU-CRM-03). */
  estadosSeeded?: boolean;
  /** Catalogo de semaforizacion comercial sembrado (HU-CRM-04). */
  semaforosSeeded?: boolean;
  /** Contador de cambios de contenido en la KB; invalida la caché exacta de respuestas de IA (HU-KB-03). */
  kbVersion?: number;
  /**
   * Recordatorio de inactividad antes de que expire la ventana de 24 h (HU-FLOW-02). Es una
   * política de la empresa sobre TODAS sus conversaciones, no un paso de un flujo concreto — así
   * también cubre las conversaciones que nunca entraron a un flujo. `activo` arranca en `false`:
   * nadie empieza a enviar mensajes automáticos a sus clientes sin haberlo pedido.
   */
  recordatorio?: IReminderConfig;
  /**
   * Límite de las notas de voz que graban los asesores (HU-OMNI-07). Opcional: un tenant que nunca
   * lo configuró usa `NOTAS_DE_VOZ_DEFAULT`. Lo edita el superadmin desde el CRUD de empresas.
   */
  notasDeVoz?: Partial<INotasDeVozConfig>;
  /**
   * Zona horaria IANA de la empresa (HU-MARK-07). Es la única fuente para resolver fechas de
   * calendario del tenant (p. ej. el rango personalizado de una audiencia): dos administradores en
   * zonas distintas tienen que ver la misma audiencia.
   */
  zonaHoraria?: string;
  /** Fiscal profile used to invoice payments (HU-BILL-02). Absent until the principal user saves it. */
  fiscalProfile?: IFiscalProfile;
}

/** Zona por defecto: la del primer cliente y la de la mayoría de empresas del producto. */
export const ZONA_HORARIA_DEFAULT = 'America/Bogota';

export interface INotasDeVozConfig {
  /** Tope de la grabación. El frontend corta al llegar; el servidor lo vuelve a medir. */
  maxDuracionSegundos: number;
  /** Tope del archivo grabado, antes de transcodificar. Nunca supera el de Meta (16 MB). */
  maxBytes: number;
}

/** Cinco minutos y 16 MB: una nota de voz larga de WhatsApp cabe holgada en ambos. */
export const NOTAS_DE_VOZ_DEFAULT: Readonly<INotasDeVozConfig> = {
  maxDuracionSegundos: 300,
  maxBytes: 16 * 1024 * 1024,
};

export interface IReminderConfig {
  activo: boolean;
  /** Minutos de antelación antes de `Cliente.ventana24hExpiraEn` para disparar el recordatorio. */
  antelacionMinutos: number;
  texto?: string;
  templateId?: Types.ObjectId;
}

export interface ITenantDocument extends ITenant, Document {}

// DTOs de ajustes del propio tenant (HU-MARK-07), editados por su `admin`
export interface UpdateAjustesTenantDTO {
  zonaHoraria: string;
}

export interface IAjustesTenantResponse {
  zonaHoraria: string;
}

// DTOs para HU-SAAS-01

export interface IAdminUserDTO {
  nombre: string;
  email: string;
  password: string;
}

/** HU-SAAS-05: creating with a plan always carries its billing period (create = activate). */
export interface PlanSelectionDTO {
  planId: string;
  period: PeriodoCobro;
}

export interface CreateTenantDTO {
  nombre: string;
  slug: string;
  nit?: string;
  contacto: { email: string; telefono: string };
  plan?: PlanSelectionDTO;
  adminUser?: IAdminUserDTO;
}

export interface UpdateTenantDTO {
  nombre?: string;
  nit?: string;
  contacto?: { email?: string; telefono?: string };
  notasDeVoz?: Partial<INotasDeVozConfig>;
}

/** HU-BILL-03: manual activation always carries a plan and a billing period. */
export interface AssignPlanDTO {
  planId: string;
  period: PeriodoCobro;
}

export type IAssignPlanResponse = ITenantResponse & { subscription: IAdminSubscriptionResponse };

export type ICreateTenantResponse = ITenantResponse & {
  subscription: IAdminSubscriptionResponse | null;
};

/** HU-SAAS-05 «Cambiar plan» (ADR 0024 §4): only the plan; period and validity are untouched. */
export interface ChangePlanDTO {
  planId: string;
}

export type IChangePlanResponse = IAssignPlanResponse;

/** Plan data written to the tenant on activation; built outside any transaction. */
export interface IPlanAssignment {
  planId: string;
  planVersion: number;
  fotografiaFinancieraContratada: IFotografiaFinanciera | null;
}

export interface UpdateTenantStatusDTO {
  estado: 'activo' | 'suspendido';
}

// DTOs para HU-FLOW-02 — recordatorio de inactividad, configurado por el `admin` de su propio tenant
export interface UpdateReminderDTO {
  activo: boolean;
  antelacionMinutos: number;
  texto: string;
  templateId?: string;
}

export interface IReminderResponse {
  activo: boolean;
  antelacionMinutos: number;
  texto: string;
  templateId: string | null;
}

export interface ITenantResponse {
  _id: string;
  nombre: string;
  slug: string;
  nit?: string;
  contacto: { email: string; telefono: string };
  estado: EstadoTenant;
  planId?: string;
  fotografiaFinancieraContratada?: IFotografiaFinanciera;
  planContratadoVersion?: number;
  fechaContratacion?: string;
  /** Ya resuelto con los defaults: el formulario siempre tiene un valor que mostrar. */
  notasDeVoz: INotasDeVozConfig;
  createdAt: string;
  updatedAt: string;
}

export interface ListTenantsQuery {
  search?: string;
  page: number;
  limit: number;
}

export interface TenantsListResponse {
  data: ITenantResponse[];
  total: number;
  page: number;
  limit: number;
}

// Tipos Zod-inferidos para validación de entrada (fuente única de verdad)
export type CreateTenantInput = z.infer<typeof createTenantSchema.shape.body>;
export type UpdateTenantInput = z.infer<typeof updateTenantSchema.shape.body>;
export type UpdateTenantStatusInput = z.infer<typeof updateTenantStatusSchema.shape.body>;
export type UpdateReminderInput = z.infer<typeof updateReminderSchema.shape.body>;
