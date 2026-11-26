import { useMutation, useQuery, type UseMutationResult, type UseQueryResult } from '@tanstack/react-query';
import { getEstadoIntegracion, probarConexionPagos } from '../../../api/admin-billing.js';
import type { IEstadoIntegracion, IResultadoSonda } from '../types/index.js';

export const ESTADO_INTEGRACION_KEY = ['admin-billing-integracion'] as const;

/** Estado de la integración con Wompi. La configuración cambia con un despliegue, no a diario. */
export function useEstadoIntegracion(): UseQueryResult<IEstadoIntegracion> {
  return useQuery({
    queryKey: ESTADO_INTEGRACION_KEY,
    queryFn: getEstadoIntegracion,
    staleTime: 60_000,
  });
}

/** Sonda de conectividad. El resultado se muestra en línea, no en un toast. */
export function useProbarConexion(): UseMutationResult<IResultadoSonda, Error, void> {
  return useMutation({ mutationFn: probarConexionPagos });
}
