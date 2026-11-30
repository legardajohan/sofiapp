import {
  keepPreviousData,
  useMutation,
  useQuery,
  useQueryClient,
  type UseMutationResult,
  type UseQueryResult,
} from '@tanstack/react-query';
import { fetchInvoiceDetail, fetchPendingInvoices, issueInvoice } from '../../../api/admin-invoices.js';
import type {
  IAdminInvoiceDetail,
  IPaginatedAdminInvoices,
  IssueInvoicePayload,
} from '../types/index.js';

export const ADMIN_INVOICES_KEY = 'admin-invoices';

export function usePendingInvoices(page: number): UseQueryResult<IPaginatedAdminInvoices> {
  return useQuery({
    queryKey: [ADMIN_INVOICES_KEY, page],
    queryFn: () => fetchPendingInvoices(page),
    placeholderData: keepPreviousData,
  });
}

export function useInvoiceDetail(
  tenantId: string | null,
  invoiceId: string | null,
): UseQueryResult<IAdminInvoiceDetail> {
  return useQuery({
    queryKey: [ADMIN_INVOICES_KEY, tenantId, invoiceId],
    queryFn: () => fetchInvoiceDetail(tenantId as string, invoiceId as string),
    enabled: tenantId !== null && invoiceId !== null,
  });
}

/** Registers the issued invoice. Success refreshes the whole pending queue. */
export function useIssueInvoice(
  tenantId: string,
  invoiceId: string,
): UseMutationResult<IAdminInvoiceDetail, Error, IssueInvoicePayload> {
  const client = useQueryClient();
  return useMutation({
    mutationFn: (payload: IssueInvoicePayload) => issueInvoice(tenantId, invoiceId, payload),
    onSuccess: () => client.invalidateQueries({ queryKey: [ADMIN_INVOICES_KEY] }),
  });
}
