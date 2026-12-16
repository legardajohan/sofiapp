import type { StageDTO } from '@sofiapp/shared/inbox';
import type {
  LeadDTO,
  LeadListItemDTO,
  PipelineDTO,
  PipelineStageDTO,
  TrafficLightDTO,
} from '@sofiapp/shared/leads';

export const STAGES: StageDTO[] = [
  { id: 'e1', key: 'nuevo', label: 'Nuevo', color: '#64748B', orden: 0, activo: true },
  { id: 'e2', key: 'pagado', label: 'Pagado', color: '#16A34A', orden: 1, activo: true },
];

export const LIGHTS: TrafficLightDTO[] = [
  { id: 's1', key: 'verde', label: 'Caliente', color: '#16A34A', orden: 0, activo: true, esDefecto: true },
  { id: 's2', key: 'rojo', label: 'Frío', color: '#DC2626', orden: 1, activo: true, esDefecto: true },
];

export function listItem(overrides: Partial<LeadListItemDTO> = {}): LeadListItemDTO {
  return {
    id: 'l1',
    nombre: 'Laura Gómez',
    telefono: '573001112233',
    correo: null,
    estado: 'nuevo',
    responsable: { id: 'u1', nombre: 'Ana Pérez' },
    conversacionId: 'c1',
    semaforo: null,
    resumen: null,
    etiquetas: [],
    ultimoMensajeAt: '2026-12-10T15:30:00.000Z',
    createdAt: '2026-12-01T15:30:00.000Z',
    ...overrides,
  };
}

export function lead(overrides: Partial<LeadDTO> = {}): LeadDTO {
  return {
    id: 'l1',
    nombre: 'Laura Gómez',
    telefono: '573001112233',
    correo: 'laura@correo.co',
    estado: 'nuevo',
    semaforo: null,
    contacto: { id: 'c1', nombre: 'Laura Gómez', telefono: '573001112233' },
    responsable: { id: 'u1', nombre: 'Ana Pérez' },
    origen: { conversacionId: 'c1', convertidoPor: { id: 'u1', nombre: 'Ana Pérez' }, convertidoAt: '2026-12-01T15:30:00.000Z' },
    etiquetas: [{ id: 't1', nombre: 'Promo', color: '#7c3aed', semaforo: null, origen: 'campana', campaignId: 'k1' }],
    campanas: [{ id: 'k1', nombre: 'Promo diciembre', estado: 'entregado', enviadoAt: '2026-12-05T15:30:00.000Z', etiqueta: null }],
    createdAt: '2026-12-01T15:30:00.000Z',
    ...overrides,
  };
}

function pipelineStage(stage: StageDTO): PipelineStageDTO {
  return { ...stage, esDefecto: true, esSalida: false, esConversion: stage.key === 'pagado' };
}

export function board(): PipelineDTO {
  return {
    limit: 20,
    columnas: [
      { etapa: pipelineStage(STAGES[0]!), total: 2, leads: [listItem(), listItem({ id: 'l2', nombre: 'Pedro Ruiz' })] },
      { etapa: pipelineStage(STAGES[1]!), total: 0, leads: [] },
    ],
  };
}
