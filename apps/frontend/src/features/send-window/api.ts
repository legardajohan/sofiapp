import { apiClient } from '../../api/apiClient.js';
import { sendWindowApi } from '../../api/inbox-client.js';
import type { Festivo, PoliticaVentana, SendWindowConfig, SendWindowStatus } from './types.js';

// Las rutas NO llevan el prefijo `/api`: lo aporta el baseURL del apiClient.

export const fetchSendWindowConfig = async (): Promise<SendWindowConfig> => {
  const res = await apiClient.get<SendWindowConfig>('/send-window');
  return res.data;
};

export const saveSendWindowConfig = async (payload: PoliticaVentana): Promise<SendWindowConfig> => {
  const res = await apiClient.put<SendWindowConfig>('/send-window', payload);
  return res.data;
};

/** MOB-11: through `@sofiapp/api-client`, the same call the mobile app makes. */
export const fetchSendWindowStatus = (): Promise<SendWindowStatus> => sendWindowApi.getStatus();

export const previewFestivos = async (anio: number): Promise<Festivo[]> => {
  const res = await apiClient.post<Festivo[]>('/send-window/holidays/preview', { anio });
  return res.data;
};
