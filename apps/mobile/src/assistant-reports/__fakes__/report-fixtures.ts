import type { MessageReportDTO, Paginated } from '@sofiapp/shared/inbox';

export function report(over: Partial<MessageReportDTO> & { id: string }): MessageReportDTO {
  return {
    messageId: `m-${over.id}`,
    clienteId: 'c1',
    contactName: 'Laura Gómez',
    messageText: 'El curso empieza cuando diga tu asesor.',
    reason: 'incorrect',
    comment: 'La fecha de inicio no es esa.',
    status: 'open',
    reportedBy: { id: 'u2', nombre: 'Pedro' },
    reviewedBy: null,
    reviewedAt: null,
    createdAt: '2026-12-10T15:00:00.000Z',
    ...over,
  };
}

export function page(data: MessageReportDTO[], pageNumber = 1, total = data.length): Paginated<MessageReportDTO> {
  return { data, page: pageNumber, limit: 20, total };
}
