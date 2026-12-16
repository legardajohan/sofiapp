import { pendingItem } from '@/organizer/__fakes__/organizer-fixtures';
import { AGENDA_COLOR, agendaDayTitle, groupAgenda } from './agenda';

// The board's «Pendientes» page: the open reminders of the leads' notes in time order.
const NOW = new Date(2026, 11, 16, 8, 0);

describe('groupAgenda', () => {
  it('puts overdue first, then one section per day in time order', () => {
    const sections = groupAgenda(
      [
        pendingItem({ id: 'a', programadoDia: '2026-12-18', programadoHora: '15:00' }),
        pendingItem({ id: 'b', programadoDia: '2026-12-16', programadoHora: null }),
        pendingItem({ id: 'c', programadoDia: '2026-12-16', programadoHora: '10:00', estado: 'pospuesto' }),
        pendingItem({ id: 'd', programadoDia: '2026-12-14', programadoHora: '09:00', estado: 'vencido' }),
        pendingItem({ id: 'e', programadoDia: '2026-12-18', programadoHora: '08:30' }),
      ],
      NOW,
    );

    expect(sections.map((s) => [s.title, s.items.map((i) => i.id)])).toEqual([
      ['Vencidos', ['d']],
      ['Hoy', ['c', 'b']],
      ['Viernes, 18 de diciembre', ['e', 'a']],
    ]);
    expect(sections[0]!.overdue).toBe(true);
  });

  it('keeps a note once even if two pages return it', () => {
    const sections = groupAgenda([pendingItem({ id: 'x' }), pendingItem({ id: 'x' })], NOW);
    expect(sections.flatMap((s) => s.items)).toHaveLength(1);
  });

  it('is empty without reminders', () => {
    expect(groupAgenda([], NOW)).toEqual([]);
  });
});

describe('agendaDayTitle', () => {
  it('says today and tomorrow, and adds the year only when it changes', () => {
    expect(agendaDayTitle('2026-12-16', NOW)).toBe('Hoy');
    expect(agendaDayTitle('2026-12-17', NOW)).toBe('Mañana');
    expect(agendaDayTitle('2027-01-05', NOW)).toMatch(/2027/);
  });
});

it('the page is gold: the «Ámbar» of the stage palette', () => {
  expect(AGENDA_COLOR).toBe('#CA8A04');
});
