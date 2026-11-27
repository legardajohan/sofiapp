import { apiClient } from '../../api/apiClient.js';
import type {
  CrearIntentoPayload,
  IDatosCheckout,
  IIntentoEstado,
  IPagosPaginados,
  IPerfilFiscalEstado,
  IPlanCatalogo,
  ISuscripcion,
  ITerminos,
  PerfilFiscalForm,
} from './types/index.js';

// Rutas SIN el prefijo `/api`: lo aporta el `baseURL` del apiClient. Solo las usa el usuario
// principal; el backend lo exige (`requirePrincipal`).

export async function fetchSuscripcion(): Promise<ISuscripcion> {
  return (await apiClient.get<ISuscripcion>('/billing/suscripcion')).data;
}

export async function fetchPlanes(): Promise<IPlanCatalogo[]> {
  return (await apiClient.get<IPlanCatalogo[]>('/billing/planes')).data;
}

export async function fetchPerfilFiscal(): Promise<IPerfilFiscalEstado> {
  return (await apiClient.get<IPerfilFiscalEstado>('/billing/perfil-fiscal')).data;
}

export async function updatePerfilFiscal(payload: PerfilFiscalForm): Promise<IPerfilFiscalEstado> {
  return (await apiClient.put<IPerfilFiscalEstado>('/billing/perfil-fiscal', payload)).data;
}

export async function fetchTerminos(): Promise<ITerminos> {
  return (await apiClient.get<ITerminos>('/billing/terminos')).data;
}

export async function crearIntento(payload: CrearIntentoPayload): Promise<IDatosCheckout> {
  return (await apiClient.post<IDatosCheckout>('/billing/intentos', payload)).data;
}

export async function fetchEstadoIntento(reference: string): Promise<IIntentoEstado> {
  return (await apiClient.get<IIntentoEstado>(`/billing/intentos/${encodeURIComponent(reference)}`)).data;
}

export async function fetchPagos(page: number, limit: number): Promise<IPagosPaginados> {
  return (await apiClient.get<IPagosPaginados>('/billing/pagos', { params: { page, limit } })).data;
}
