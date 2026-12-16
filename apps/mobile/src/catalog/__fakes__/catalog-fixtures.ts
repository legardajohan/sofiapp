import type { ManagedStageDTO, TagDTO } from '@sofiapp/shared/catalog';

// MOB-15: a small funnel and a few tags, in the shape `GET /estados?uso=true` and `GET /tags` send.

export function stage(over: Partial<ManagedStageDTO> = {}): ManagedStageDTO {
  return {
    id: 'e1',
    key: 'nuevo',
    label: 'Nuevo',
    color: '#475569',
    orden: 0,
    activo: true,
    esDefecto: true,
    esSalida: false,
    esConversion: false,
    leads: 0,
    ...over,
  };
}

/** Nuevo (entry), Visita agendada (empty), En gestión (2 leads), and Viejo (archived). */
export function stages(): ManagedStageDTO[] {
  return [
    stage(),
    stage({ id: 'e2', key: 'visita', label: 'Visita agendada', color: '#2563EB', orden: 1, esDefecto: false }),
    stage({ id: 'e3', key: 'gestion', label: 'En gestión', color: '#D97706', orden: 2, esDefecto: false, leads: 2 }),
    stage({ id: 'e4', key: 'viejo', label: 'Viejo', color: '#64748B', orden: 3, activo: false, esDefecto: false }),
  ];
}

export function tag(over: Partial<TagDTO> = {}): TagDTO {
  return { id: 't1', nombre: 'Interesado', color: '#16A34A', semaforo: null, ...over };
}

export function tags(): TagDTO[] {
  return [
    tag(),
    tag({ id: 't2', nombre: 'Avanza', color: '#16A34A', semaforo: 'verde' }),
    tag({ id: 't3', nombre: 'Becado', color: '#7C3AED' }),
  ];
}
