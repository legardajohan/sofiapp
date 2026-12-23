import { describe, expect, it } from 'vitest';
import type { OrganizerItemDTO } from '@sofiapp/shared/organizer';
import {
  localInstant,
  manageableFromOrganizer,
  overdueSince,
  pendingClientName,
  reminderMoment,
  remindersCountLabel,
  tomorrow,
} from './organizer.js';

const now = new Date('2026-12-14T15:00:00Z');
const minutesAgo = (m: number): string => new Date(now.getTime() - m * 60_000).toISOString();

describe('pendingClientName', () => {
  it('prefers the name, then the phone', () => {
    expect(pendingClientName({ nombre: 'Ana', telefono: '573001' })).toBe('Ana');
    expect(pendingClientName({ nombre: null, telefono: '573001' })).toBe('573001');
    expect(pendingClientName({ nombre: null, telefono: '' })).toBe('Sin nombre');
    expect(pendingClientName(null)).toBe('Contacto eliminado');
  });
});

describe('manageableFromOrganizer', () => {
  it('keeps the fields the forms need, with the version', () => {
    const item: OrganizerItemDTO = {
      id: 'n1',
      clienteId: 'c1',
      cliente: { nombre: null, telefono: '573001' },
      descripcion: 'Llamar',
      programadoDia: '2026-12-14',
      programadoHora: '10:00',
      recordatorioAt: '2026-12-14T15:00:00.000Z',
      avisoAt: null,
      avisoAntesMin: 0,
      estado: 'vencido',
      vecesPospuesto: 0,
      responsable: { id: 'u1', nombre: 'Bea' },
      cerradoAt: null,
      cerradoPor: null,
      version: '2026-12-14T15:00:00.000Z',
    };
    expect(manageableFromOrganizer(item)).toEqual({
      id: 'n1',
      clienteId: 'c1',
      clienteNombre: '573001',
      descripcion: 'Llamar',
      programadoDia: '2026-12-14',
      programadoHora: '10:00',
      version: '2026-12-14T15:00:00.000Z',
    });
  });
});

describe('localInstant and tomorrow', () => {
  it('reads a wall-clock day and time', () => {
    const d = localInstant('2026-12-14', '09:30');
    expect([d.getFullYear(), d.getMonth(), d.getDate(), d.getHours(), d.getMinutes()]).toEqual([2026, 11, 14, 9, 30]);
  });

  it('gives the next civil day, across a month end', () => {
    expect(tomorrow(new Date(2026, 11, 31, 12))).toBe('2027-01-01');
  });
});

describe('overdueSince and reminderMoment', () => {
  it('phrases how long ago it fell due', () => {
    expect(overdueSince(null, now)).toBe('Vencido');
    expect(overdueSince(minutesAgo(0), now)).toBe('Venció ahora');
    expect(overdueSince(minutesAgo(5), now)).toBe('Venció hace 5 min');
    expect(overdueSince(minutesAgo(120), now)).toBe('Venció hace 2 h');
    expect(overdueSince(minutesAgo(3 * 24 * 60), now)).toBe('Venció hace 3 d');
  });

  it('counts down while the lead time runs', () => {
    expect(reminderMoment(minutesAgo(-8), now)).toBe('Vence en 8 min');
    expect(reminderMoment(minutesAgo(5), now)).toBe('Venció hace 5 min');
  });
});

describe('remindersCountLabel', () => {
  it('agrees in number', () => {
    expect(remindersCountLabel(1)).toBe('1 recordatorio pendiente');
    expect(remindersCountLabel(3)).toBe('3 recordatorios pendientes');
  });
});
