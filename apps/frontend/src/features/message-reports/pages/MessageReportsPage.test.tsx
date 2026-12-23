import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router-dom';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import type { MessageReportDTO } from '@sofiapp/shared/inbox';
import { MessageReportsPage } from './MessageReportsPage.js';
import { listMessageReports, reviewMessageReport } from '../api.js';

vi.mock('../api.js', () => ({
  MESSAGE_REPORTS_PAGE_SIZE: 20,
  listMessageReports: vi.fn(),
  reviewMessageReport: vi.fn(),
}));
vi.mock('sonner', () => ({ toast: { success: vi.fn(), error: vi.fn() } }));

const mockList = vi.mocked(listMessageReports);
const mockReview = vi.mocked(reviewMessageReport);

const report: MessageReportDTO = {
  id: 'r1',
  messageId: 'm1',
  clienteId: 'c1',
  contactName: 'Laura Gómez',
  messageText: 'El curso cuesta 10 pesos.',
  reason: 'incorrect',
  comment: 'El precio está mal',
  status: 'open',
  reportedBy: { id: 'u1', nombre: 'Ana' },
  reviewedBy: null,
  reviewedAt: null,
  createdAt: '2026-12-10T15:00:00.000Z',
};

function renderPage(): void {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  render(
    <QueryClientProvider client={client}>
      <MemoryRouter>
        <MessageReportsPage />
      </MemoryRouter>
    </QueryClientProvider>,
  );
}

describe('MessageReportsPage (MOB-07)', () => {
  beforeEach(() => vi.clearAllMocks());

  it('lists open reports with the quoted message and a link to the conversation', async () => {
    mockList.mockResolvedValue({ data: [report], page: 1, limit: 20, total: 1 });
    renderPage();

    expect(await screen.findByText('El curso cuesta 10 pesos.')).toBeInTheDocument();
    expect(screen.getByText('Incorrecto')).toBeInTheDocument();
    expect(screen.getByRole('link', { name: /Abrir conversación/ }).getAttribute('href')).toBe('/inbox?conversacion=c1');
    expect(mockList).toHaveBeenCalledWith('open', 1);
  });

  it('marks a report as reviewed', async () => {
    mockList.mockResolvedValue({ data: [report], page: 1, limit: 20, total: 1 });
    mockReview.mockResolvedValue({ ...report, status: 'reviewed' });
    renderPage();

    await userEvent.click(await screen.findByRole('button', { name: /Marcar como revisado/ }));
    await waitFor(() => expect(mockReview).toHaveBeenCalledWith('r1'));
  });

  it('switches to reviewed reports and shows the empty state', async () => {
    mockList.mockResolvedValue({ data: [], page: 1, limit: 20, total: 0 });
    renderPage();

    expect(await screen.findByText('No hay reportes pendientes')).toBeInTheDocument();
    await userEvent.click(screen.getByRole('tab', { name: 'Revisados' }));
    expect(await screen.findByText('Todavía no has revisado reportes')).toBeInTheDocument();
    expect(mockList).toHaveBeenLastCalledWith('reviewed', 1);
  });
});
