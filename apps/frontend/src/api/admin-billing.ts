import { apiClient } from './apiClient.js';
import type {
  IEstadoIntegracion,
  IResultadoSonda,
} from '../features/admin-billing/types/index.js';

export const getEstadoIntegracion = async (): Promise<IEstadoIntegracion> => {
  const res = await apiClient.get<IEstadoIntegracion>('/admin/billing/integracion');
  return res.data;
};

export const probarConexionPagos = async (): Promise<IResultadoSonda> => {
  const res = await apiClient.post<IResultadoSonda>('/admin/billing/integracion/prueba', {});
  return res.data;
};
