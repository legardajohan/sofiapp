import type { ContactCardDTO, ContactHistoryDTO, ContactOptionsByType, ExtractedDataDTO, NoteDTO } from '@sofiapp/shared/contacts';

export function contact(overrides: Partial<ContactCardDTO> = {}): ContactCardDTO {
  return {
    id: 'c1',
    nombre: 'Laura Gómez',
    telefono: '573001112233',
    canalOrigen: 'whatsapp',
    estadoComercial: 'nuevo',
    nivelInteres: 'alto',
    objecionPrincipal: null,
    rolContacto: null,
    tags: [{ id: 't1', nombre: 'Caliente', color: '#ef4444', semaforo: 'rojo' }],
    asesorId: 'u1',
    ultimoMensajeAt: '2026-12-10T15:30:00.000Z',
    createdAt: '2026-11-02T12:00:00.000Z',
    leadId: null,
    correo: 'laura@correo.com',
    documento: null,
    atributos: [{ key: 'ciudad', label: 'Ciudad', valor: 'Cali', sensible: false, oculto: false }],
    puedeVerSensibles: true,
    ...overrides,
  };
}

export function extracted(overrides: Partial<ExtractedDataDTO> = {}): ExtractedDataDTO {
  return {
    nombreCompleto: 'Laura Gómez Ruiz',
    correo: 'laura.gomez@correo.com',
    telefono: '573001112233',
    telefonoOrigen: 'whatsapp',
    interes: 'Curso de inglés',
    confirmados: [],
    extraidoAt: '2026-12-11T10:00:00.000Z',
    ...overrides,
  };
}

export function history(overrides: Partial<ContactHistoryDTO> = {}): ContactHistoryDTO {
  return {
    contacto: contact(),
    resumen: null,
    datosExtraidos: null,
    mensajes: { data: [], page: 1, limit: 1, total: 42 },
    ...overrides,
  };
}

export function note(overrides: Partial<NoteDTO> = {}): NoteDTO {
  return {
    id: 'n1',
    texto: 'Llamar el lunes',
    autor: { id: 'u1', nombre: 'Ana Pérez' },
    pendiente: false,
    programadoDia: null,
    programadoHora: null,
    estadoPendiente: null,
    cerradoAt: null,
    createdAt: '2026-12-10T15:30:00.000Z',
    updatedAt: '2026-12-10T15:30:00.000Z',
    ...overrides,
  };
}

export const OPTIONS: ContactOptionsByType = {
  interes: [
    { id: 'o1', tipo: 'interes', key: 'alto', label: 'Alto', color: '#22c55e', orden: 0, activo: true, esDefecto: true },
    { id: 'o2', tipo: 'interes', key: 'bajo', label: 'Bajo', color: '#64748b', orden: 1, activo: true, esDefecto: true },
  ],
  objecion: [{ id: 'o3', tipo: 'objecion', key: 'tiempo', label: 'Tiempo', color: '#f97316', orden: 0, activo: true, esDefecto: true }],
  rol: [],
};
