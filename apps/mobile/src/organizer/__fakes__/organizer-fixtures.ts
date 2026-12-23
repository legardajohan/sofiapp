import type { OrganizerItemDTO, PendingEventDTO } from '@sofiapp/shared/organizer';

export function pendingItem(overrides: Partial<OrganizerItemDTO> = {}): OrganizerItemDTO {
  return {
    id: '64b000000000000000000001',
    clienteId: 'c1',
    cliente: { nombre: 'Laura Gómez', telefono: '573001112233' },
    descripcion: 'Llamar para confirmar la matrícula',
    programadoDia: '2026-12-20',
    programadoHora: '09:30',
    recordatorioAt: '2026-12-20T14:30:00.000Z',
    avisoAt: '2026-12-20T14:30:00.000Z',
    avisoAntesMin: 0,
    estado: 'pendiente',
    vecesPospuesto: 0,
    responsable: { id: 'u1', nombre: 'Ana' },
    cerradoAt: null,
    cerradoPor: null,
    version: '2026-12-20T14:30:00.000Z',
    ...overrides,
  };
}

export function pendingEvent(overrides: Partial<PendingEventDTO> = {}): PendingEventDTO {
  return {
    id: 'e1',
    notaId: '64b000000000000000000001',
    clienteId: 'c1',
    cliente: { nombre: 'Laura Gómez', telefono: '573001112233' },
    tipo: 'programado',
    actor: { id: 'u1', nombre: 'Ana' },
    responsable: { id: 'u1', nombre: 'Ana' },
    at: '2026-12-14T15:00:00.000Z',
    antes: null,
    despues: { dia: '2026-12-20', hora: '09:30', recordatorioAt: '2026-12-20T14:30:00.000Z' },
    motivo: null,
    motivos: [],
    otroMotivo: null,
    comentario: null,
    tags: [],
    origen: 'nota',
    ...overrides,
  };
}

export const CLOSE_REASONS = {
  predefinidos: [
    { key: 'contactado' as const, nombre: 'Contactado' },
    { key: 'no-respondio' as const, nombre: 'No respondió' },
  ],
  personalizados: [{ id: 'r1', nombre: 'Agendó visita' }],
};
