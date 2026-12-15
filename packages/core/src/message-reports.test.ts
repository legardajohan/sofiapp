import { describe, expect, it } from 'vitest';
import { formatReportDate, MESSAGE_REPORT_REASON_LABEL, reportAuthorLine } from './message-reports.js';

const AT = '2026-12-03T15:15:00.000Z';

describe('message reports', () => {
  it('labels each reason', () => {
    expect(MESSAGE_REPORT_REASON_LABEL).toEqual({ offensive: 'Ofensivo', incorrect: 'Incorrecto' });
  });

  it('says who reported an open report', () => {
    const line = reportAuthorLine({ status: 'open', reportedBy: { id: 'u1', nombre: 'Ana' }, reviewedBy: null, reviewedAt: null });
    expect(line).toBe('Reportado por Ana');
  });

  it('says who reviewed and when once reviewed', () => {
    const line = reportAuthorLine({
      status: 'reviewed',
      reportedBy: { id: 'u1', nombre: 'Ana' },
      reviewedBy: { id: 'u2', nombre: 'Juan' },
      reviewedAt: AT,
    });
    expect(line).toBe(`Revisado por Juan el ${formatReportDate(AT)}`);
  });

  it('falls back to «alguien del equipo» without a name', () => {
    expect(reportAuthorLine({ status: 'open', reportedBy: { id: 'u1', nombre: null }, reviewedBy: null, reviewedAt: null })).toBe(
      'Reportado por alguien del equipo',
    );
    expect(
      reportAuthorLine({ status: 'reviewed', reportedBy: { id: 'u1', nombre: 'Ana' }, reviewedBy: null, reviewedAt: AT }),
    ).toContain('Revisado por alguien del equipo el ');
  });

  it('formats the date with day, month and time', () => {
    expect(formatReportDate(AT)).toMatch(/2026/);
  });
});
