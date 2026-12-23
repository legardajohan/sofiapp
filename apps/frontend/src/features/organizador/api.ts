import { organizerApi } from '../../api/inbox-client.js';
import type {
  ActividadPage,
  ActivosDTO,
  CerrarPendienteInput,
  ConteosDTO,
  EstadoOrganizador,
  FiltrosOrganizador,
  MotivosCierreDTO,
  OrganizadorPage,
  OrganizadorPendienteDTO,
  PendienteEventoDTO,
  PosponerPendienteInput,
} from './types.js';

// MOB-13: every call delegates to `@sofiapp/api-client`, the same functions the mobile app uses.
// Same names and signatures as before, so screens and tests do not change.

export function fetchPreferencia(): Promise<{ activo: boolean }> {
  return organizerApi.getPreference();
}

export function guardarPreferencia(activo: boolean): Promise<{ activo: boolean }> {
  return organizerApi.setPreference(activo);
}

export function fetchOrganizador(
  estado: EstadoOrganizador,
  filtros: FiltrosOrganizador,
  page: number,
  limit = 20,
): Promise<OrganizadorPage> {
  return organizerApi.list(estado, filtros, page, limit);
}

export function fetchConteos(filtros: FiltrosOrganizador): Promise<ConteosDTO> {
  return organizerApi.counts(filtros);
}

/** Los vencidos sin gestionar del usuario: la pila de recordatorios y la campana. */
export function fetchActivos(): Promise<ActivosDTO> {
  return organizerApi.active();
}

export function fetchHistorialPendiente(id: string): Promise<PendienteEventoDTO[]> {
  return organizerApi.history(id);
}

export function fetchActividad(
  filtros: Pick<FiltrosOrganizador, 'clienteId' | 'responsableId'>,
  page: number,
  limit = 20,
): Promise<ActividadPage> {
  return organizerApi.activity(filtros, page, limit);
}

export function cerrarConMotivo(id: string, input: CerrarPendienteInput): Promise<OrganizadorPendienteDTO> {
  return organizerApi.close(id, input);
}

/** La nueva fecha y hora viajan como reloj del navegador más su zona: el backend las pasa a UTC. */
export function posponerPendiente(id: string, input: PosponerPendienteInput): Promise<OrganizadorPendienteDTO> {
  return organizerApi.postpone(id, input);
}

export function fetchMotivos(): Promise<MotivosCierreDTO> {
  return organizerApi.listCloseReasons();
}

export function crearMotivo(nombre: string): Promise<{ id: string; nombre: string }> {
  return organizerApi.createCloseReason(nombre);
}
