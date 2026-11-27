import {
  useMutation,
  useQuery,
  useQueryClient,
  type UseMutationResult,
  type UseQueryResult,
} from '@tanstack/react-query';
import { toast } from 'sonner';
import { motivo } from '@/features/leads/lib/errors';
import {
  crearIntento,
  fetchEstadoIntento,
  fetchPagos,
  fetchPerfilFiscal,
  fetchPlanes,
  fetchSuscripcion,
  fetchTerminos,
  updatePerfilFiscal,
} from '../api.js';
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
} from '../types/index.js';

export const BILLING_KEYS = {
  suscripcion: ['billing', 'suscripcion'],
  planes: ['billing', 'planes'],
  perfil: ['billing', 'perfil-fiscal'],
  terminos: ['billing', 'terminos'],
  intento: (ref: string) => ['billing', 'intento', ref],
  pagos: (page: number) => ['billing', 'pagos', page],
} as const;

/** Estados de los que un pago ya no sale (el polling se detiene). */
const TERMINALES: ReadonlySet<string> = new Set(['APROBADO', 'RECHAZADO', 'ANULADO', 'ERROR', 'EXPIRADO']);

export const POLL_RAPIDO_MS = 3_000;
export const POLL_LENTO_MS = 15_000;
/** A los 2 min el polling deja de ser agresivo y la pantalla avisa que seguimos verificando. */
export const UMBRAL_LENTO_MS = 120_000;

export function useSuscripcion(): UseQueryResult<ISuscripcion> {
  return useQuery({ queryKey: BILLING_KEYS.suscripcion, queryFn: fetchSuscripcion, staleTime: 30_000 });
}

export function usePlanesPagables(): UseQueryResult<IPlanCatalogo[]> {
  return useQuery({ queryKey: BILLING_KEYS.planes, queryFn: fetchPlanes, staleTime: 60_000 });
}

export function usePerfilFiscal(): UseQueryResult<IPerfilFiscalEstado> {
  return useQuery({ queryKey: BILLING_KEYS.perfil, queryFn: fetchPerfilFiscal });
}

export function useGuardarPerfilFiscal(): UseMutationResult<IPerfilFiscalEstado, unknown, PerfilFiscalForm> {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: updatePerfilFiscal,
    onSuccess: (estado) => {
      qc.setQueryData(BILLING_KEYS.perfil, estado);
      toast.success('Datos de facturación guardados');
    },
    onError: (error) => toast.error(motivo(error, 'No se pudieron guardar los datos de facturación.')),
  });
}

export function useTerminos(): UseQueryResult<ITerminos> {
  // Los tokens de Wompi rotan: se piden frescos cada vez que se abre la pantalla.
  return useQuery({ queryKey: BILLING_KEYS.terminos, queryFn: fetchTerminos, staleTime: 0 });
}

export function useCrearIntento(): UseMutationResult<IDatosCheckout, unknown, CrearIntentoPayload> {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: crearIntento,
    onError: (error) => {
      toast.error(motivo(error, 'No pudimos iniciar el pago. Intenta de nuevo.'));
      // Un 409 por términos vencidos exige volver a pedirlos.
      void qc.invalidateQueries({ queryKey: BILLING_KEYS.terminos });
    },
  });
}

/**
 * Estado real del pago. Polling cada 3 s mientras esté pendiente y cada 15 s pasados 2 minutos;
 * se detiene en cualquier estado terminal. `iniciadoEn` es el instante en que se abrió la pantalla.
 */
export function useEstadoIntento(reference: string | null, iniciadoEn: number): UseQueryResult<IIntentoEstado> {
  return useQuery({
    queryKey: BILLING_KEYS.intento(reference ?? ''),
    queryFn: () => fetchEstadoIntento(reference ?? ''),
    enabled: !!reference,
    retry: 1,
    refetchInterval: (query) => {
      const estado = query.state.data?.estado;
      if (estado && TERMINALES.has(estado)) return false;
      return Date.now() - iniciadoEn > UMBRAL_LENTO_MS ? POLL_LENTO_MS : POLL_RAPIDO_MS;
    },
  });
}

export function usePagos(page: number): UseQueryResult<IPagosPaginados> {
  return useQuery({ queryKey: BILLING_KEYS.pagos(page), queryFn: () => fetchPagos(page, 10), placeholderData: (prev) => prev });
}
