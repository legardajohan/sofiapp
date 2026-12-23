import { describe, it, expect, vi } from 'vitest';
import { act, renderHook } from '@testing-library/react';
import { QueryClient, QueryClientProvider, type InfiniteData } from '@tanstack/react-query';
import type { MessageDTO, Paginated, RealtimeMessageUpdatedEvent } from '../types.js';

type Handler = (evt: unknown) => void;
const handlers = new Map<string, Handler>();

vi.mock('../../../lib/socket.js', () => ({
  getSocket: () => ({
    on: (evento: string, fn: Handler) => handlers.set(evento, fn),
    off: (evento: string) => handlers.delete(evento),
  }),
}));

import { useInboxRealtime } from './useInboxRealtime.js';

function mensaje(parcial: Partial<MessageDTO> = {}): MessageDTO {
  return {
    id: 'm-1',
    direccion: 'outbound',
    sender: 'bot',
    tipo: 'plantilla',
    texto: 'Hola Ana',
    media: null,
    previewEnlace: null,
    attachmentUrl: null,
    status: 'sent',
    origen: 'campana',
    campana: { id: 'c-1', nombre: 'Promo' },
    plantilla: { nombre: 'promo' },
    createdAt: '2026-10-01T10:00:00.000Z',
    ...parcial,
  };
}

describe('useInboxRealtime — ticks de entrega en vivo (HU-MARK-05)', () => {
  it('message:updated reemplaza el mensaje en el hilo sin recargarlo', () => {
    const qc = new QueryClient();
    // MOB-06: the thread is an infinite query (pages paged backwards with `before`).
    qc.setQueryData<InfiniteData<Paginated<MessageDTO>>>(['thread', 'cli-1'], {
      pages: [
        {
          data: [mensaje(), mensaje({ id: 'm-2', texto: 'Otro', origen: null, campana: null })],
          page: 1,
          limit: 50,
          total: 2,
        },
      ],
      pageParams: [null],
    });

    renderHook(() => useInboxRealtime(), {
      wrapper: ({ children }) => <QueryClientProvider client={qc}>{children}</QueryClientProvider>,
    });

    const evento: RealtimeMessageUpdatedEvent = {
      tenantId: 't-1',
      conversationId: 'cli-1',
      message: mensaje({ status: 'read' }),
    };
    act(() => handlers.get('message:updated')?.(evento));

    const hilo = qc.getQueryData<InfiniteData<Paginated<MessageDTO>>>(['thread', 'cli-1'])?.pages[0];
    expect(hilo?.data[0]).toMatchObject({ id: 'm-1', status: 'read', origen: 'campana' });
    expect(hilo?.data[1]).toMatchObject({ id: 'm-2', status: 'sent' });
    expect(qc.getQueryState(['thread', 'cli-1'])?.isInvalidated).toBe(false);
  });

  it('message:new invalidates the list and that thread', () => {
    const qc = new QueryClient();
    qc.setQueryData(['conversations', { filtro: 'todos' }], { pages: [], pageParams: [] });
    qc.setQueryData(['thread', 'cli-1'], { pages: [], pageParams: [] });

    renderHook(() => useInboxRealtime(), {
      wrapper: ({ children }) => <QueryClientProvider client={qc}>{children}</QueryClientProvider>,
    });
    act(() => handlers.get('message:new')?.({ tenantId: 't-1', conversationId: 'cli-1', message: mensaje() }));

    expect(qc.getQueryState(['conversations', { filtro: 'todos' }])?.isInvalidated).toBe(true);
    expect(qc.getQueryState(['thread', 'cli-1'])?.isInvalidated).toBe(true);
  });
});
