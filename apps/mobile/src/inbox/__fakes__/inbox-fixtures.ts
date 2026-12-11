import type { ConversationDTO, MediaDTO, MessageDTO, Paginated } from '@sofiapp/shared/inbox';

export function conversation(overrides: Partial<ConversationDTO> = {}): ConversationDTO {
  return {
    id: 'c1',
    nombre: 'Laura Gómez',
    telefono: '+573001112233',
    canalOrigen: 'whatsapp',
    ultimoMensajeAt: '2026-12-10T15:30:00.000Z',
    preview: '¿A qué hora abren?',
    noLeidos: 2,
    asesorId: 'u1',
    asignadoA: 'u1',
    asignadoANombre: 'Ana Pérez',
    asignadoARol: 'asesor',
    iaHabilitada: true,
    ventana24hAbierta: true,
    estadoComercial: 'nuevo',
    tags: [],
    leadId: null,
    handoff: null,
    ...overrides,
  };
}

export function page<T>(data: T[], total = data.length, limit = 20): Paginated<T> {
  return { data, page: 1, limit, total };
}

export function media(overrides: Partial<MediaDTO> = {}): MediaDTO {
  return {
    estado: 'disponible',
    mimeType: 'image/jpeg',
    nombreArchivo: null,
    tamanoBytes: 1024,
    urlArchivo: '/media/m1?t=abc',
    error: null,
    duracionSegundos: null,
    esNotaDeVoz: false,
    ...overrides,
  };
}

export function message(overrides: Partial<MessageDTO> = {}): MessageDTO {
  return {
    id: 'm1',
    direccion: 'inbound',
    sender: 'user',
    tipo: 'texto',
    texto: 'Hola',
    media: null,
    previewEnlace: null,
    attachmentUrl: null,
    status: 'delivered',
    origen: null,
    campana: null,
    plantilla: null,
    createdAt: '2026-12-10T15:30:00.000Z',
    ...overrides,
  };
}
