export type EstadoTenant = 'activo' | 'suspendido' | 'prueba';

/** Subscription written by the activation (legacy field names, read as-is). */
export interface IAdminSubscription {
  estado: 'sin_plan' | 'activa' | 'vencida';
  planId: string | null;
  planVersion: number | null;
  periodo: 'mensual' | 'trimestral' | 'semestral' | 'anual' | null;
  vigenciaDesde: string | null;
  vigenciaHasta: string | null;
  origen: 'pago' | 'manual' | null;
  activatedBy: string | null;
  activatedAt: string | null;
  planChangedBy: string | null;
  planChangedAt: string | null;
}

export interface ITenant {
  _id: string;
  nombre: string;
  slug: string;
  nit?: string;
  contacto: { email: string; telefono: string };
  estado: EstadoTenant;
  planId?: string;
  /** Límite de las notas de voz de los asesores (HU-OMNI-07), ya resuelto con los defaults. */
  notasDeVoz?: { maxDuracionSegundos: number; maxBytes: number };
  createdAt: string;
  updatedAt: string;
}
