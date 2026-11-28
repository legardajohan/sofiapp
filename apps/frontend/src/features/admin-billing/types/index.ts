// Espejo de `billing-admin.types.ts` del backend (HU-BILL-01). Nunca trae una llave completa.
export type NombreLlave =
  | 'WOMPI_PUBLIC_KEY'
  | 'WOMPI_PRIVATE_KEY'
  | 'WOMPI_EVENTS_SECRET'
  | 'WOMPI_INTEGRITY_SECRET';

export interface IEstadoLlave {
  nombre: NombreLlave;
  presente: boolean;
  formatoValido: boolean;
  mascara: string | null;
}

export interface IEstadoIntegracion {
  proveedor: 'wompi' | 'stub';
  entorno: 'sandbox' | 'production';
  llaves: IEstadoLlave[];
  urlEventos: string | null;
  redirectUrl: string | null;
}

export interface IResultadoSonda {
  ok: boolean;
  latenciaMs: number;
  mensaje: string;
}
