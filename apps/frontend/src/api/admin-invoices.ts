import { apiClient } from './apiClient.js';
import type {
  IAdminInvoiceDetail,
  IPaginatedAdminInvoices,
  IssueInvoicePayload,
} from '../features/admin-invoices/types/index.js';

/** Two 5 MB files do not fit in the default 10 s timeout. */
const UPLOAD_TIMEOUT_MS = 60_000;

export const fetchPendingInvoices = async (
  page: number,
  limit = 20,
): Promise<IPaginatedAdminInvoices> => {
  const res = await apiClient.get<IPaginatedAdminInvoices>('/admin/invoices', {
    params: { page, limit },
  });
  return res.data;
};

export const fetchInvoiceDetail = async (
  tenantId: string,
  invoiceId: string,
): Promise<IAdminInvoiceDetail> => {
  const res = await apiClient.get<IAdminInvoiceDetail>(`/admin/invoices/${tenantId}/${invoiceId}`);
  return res.data;
};

export const issueInvoice = async (
  tenantId: string,
  invoiceId: string,
  payload: IssueInvoicePayload,
): Promise<IAdminInvoiceDetail> => {
  const form = new FormData();
  form.append('number', payload.number);
  form.append('cufe', payload.cufe);
  form.append('pdf', payload.pdf);
  form.append('xml', payload.xml);
  const res = await apiClient.post<IAdminInvoiceDetail>(
    `/admin/invoices/${tenantId}/${invoiceId}/issue`,
    form,
    { timeout: UPLOAD_TIMEOUT_MS },
  );
  return res.data;
};
