import type { PeriodoCobro, EstadoPago, EstadoSuscripcion } from '@sofiapp/shared';

export type { PeriodoCobro, EstadoPago, EstadoSuscripcion };

/** Espejo de `billing.types.ts` del backend (HU-BILL-02). El dinero siempre viaja como string. */

export type TipoDocumentoFiscal = 'NIT' | 'CC' | 'CE' | 'PP';
export type ResponsabilidadFiscal = 'O-13' | 'O-15' | 'O-23' | 'O-47' | 'R-99-PN';

export interface IPrecioCatalogo {
  totalCop: string;
  baseCop: string;
  ivaCop: string;
  equivalenteMensualCop: string;
}

export interface IPlanCatalogo {
  id: string;
  nombre: string;
  descripcion: string | null;
  limites: { usuarios: number; mensajesMes: number; leads: number; campanasMes: number };
  precios: Partial<Record<PeriodoCobro, IPrecioCatalogo>>;
}

export interface ISuscripcion {
  estado: EstadoSuscripcion;
  planId: string | null;
  planNombre: string | null;
  periodo: PeriodoCobro | null;
  vigenciaDesde: string | null;
  vigenciaHasta: string | null;
}

export interface IPerfilFiscal {
  tipoDocumento: TipoDocumentoFiscal;
  numeroDocumento: string;
  dv: string | null;
  razonSocial: string;
  correoFacturacion: string;
  telefono: string;
  direccion: string;
  departamento: string;
  municipio: string;
  responsabilidadesFiscales: ResponsabilidadFiscal[];
  actualizadoEn: string | null;
}

export type PerfilFiscalForm = Omit<IPerfilFiscal, 'actualizadoEn'>;

export interface IPerfilFiscalEstado {
  perfil: IPerfilFiscal;
  completo: boolean;
}

export interface IDocumentoLegal {
  tipo: 'terminos' | 'privacidad' | 'tratamiento';
  titulo: string;
  url: string;
  version: string;
}

export interface ITerminos {
  wompi: {
    aceptacion: { token: string; urlTerminos: string };
    datosPersonales: { token: string; urlPolitica: string };
  };
  sofiapp: IDocumentoLegal[];
}

export interface IAceptacionesEnvio {
  tokenAceptacionWompi: string;
  tokenDatosPersonalesWompi: string;
  versionTerminosSofi: string;
  versionPoliticaDatos: string;
}

export interface CrearIntentoPayload {
  planId: string;
  periodo: PeriodoCobro;
  aceptaciones: IAceptacionesEnvio;
}

export interface IDatosCheckout {
  publicKey: string;
  currency: 'COP';
  amountInCents: number;
  reference: string;
  expirationTime: string;
  signatureIntegrity: string;
  redirectUrl: string;
}

export interface IIntentoEstado {
  reference: string;
  estado: EstadoPago;
  periodo: PeriodoCobro;
  plan: { id: string; nombre: string };
  totalCop: string;
  finalizadoEn: string | null;
}

export interface IPagoHistorial {
  reference: string;
  estado: EstadoPago;
  periodo: PeriodoCobro;
  plan: { id: string; nombre: string };
  totalCop: string;
  metodo: string | null;
  createdAt: string;
  finalizadoEn: string | null;
}

export interface IPagosPaginados {
  data: IPagoHistorial[];
  page: number;
  limit: number;
  total: number;
}
