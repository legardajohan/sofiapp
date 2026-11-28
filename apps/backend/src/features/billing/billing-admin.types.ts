import type { ClaveWompi } from '../../config/payments-env.js';

/** Panel de la integración con Wompi (HU-BILL-01). Solo superadmin. Nunca lleva una llave completa. */
export type NombreLlave = ClaveWompi;

export interface IEstadoLlave {
  nombre: NombreLlave;
  presente: boolean;
  /** Empieza por el prefijo que corresponde al entorno (`PREFIJOS_WOMPI`). */
  formatoValido: boolean;
  /** `pub_test_…a1B2`; los secretos solo llevan el prefijo. `null` si falta o el formato no cuadra. */
  mascara: string | null;
}

export interface IEstadoIntegracion {
  proveedor: 'wompi' | 'stub';
  entorno: 'sandbox' | 'production';
  llaves: IEstadoLlave[];
  /** `${API_PUBLIC_URL}/api/webhooks/wompi`, o `null` si falta `API_PUBLIC_URL`. */
  urlEventos: string | null;
  redirectUrl: string | null;
}

export interface IResultadoSonda {
  ok: boolean;
  latenciaMs: number;
  mensaje: string;
}
