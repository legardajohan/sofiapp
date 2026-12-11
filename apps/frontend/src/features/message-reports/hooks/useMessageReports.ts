import { keepPreviousData, useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { toast } from 'sonner';
import type { MessageReportStatusDTO } from '@sofiapp/shared/inbox';
import { apiErrorMessage } from '@sofiapp/api-client';
import { listMessageReports, reviewMessageReport } from '../api.js';

export const messageReportKeys = {
  root: ['message-reports'] as const,
  list: (status: MessageReportStatusDTO, page: number) => ['message-reports', status, page] as const,
};

export function useMessageReports(status: MessageReportStatusDTO, page: number) {
  return useQuery({
    queryKey: messageReportKeys.list(status, page),
    queryFn: () => listMessageReports(status, page),
    placeholderData: keepPreviousData,
  });
}

export function useReviewMessageReport() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (reportId: string) => reviewMessageReport(reportId),
    onSuccess: () => {
      toast.success('Reporte marcado como revisado');
      void queryClient.invalidateQueries({ queryKey: messageReportKeys.root });
    },
    onError: (error: unknown) => {
      toast.error('No se pudo marcar el reporte', { description: apiErrorMessage(error, 'Inténtalo de nuevo.') });
    },
  });
}
