import { describe, expect, it } from 'vitest';
import { DELETE_REASONS, type LeadListItemDTO, type PipelineDTO } from '@sofiapp/shared/leads';
import {
  DELETE_REASON_LABEL,
  activeLeadFilters,
  countActiveFilters,
  isInvertedRange,
  leadFormToPayload,
  validateLeadForm,
  moveCardBetweenColumns,
  nextPageOf,
  stageHasMore,
  withLeadFirst,
  withoutLead,
} from './leads.js';

function card(id: string, estado: string): LeadListItemDTO {
  return {
    id,
    nombre: `Lead ${id}`,
    telefono: '573000000000',
    correo: null,
    estado,
    responsable: null,
    conversacionId: `c-${id}`,
    semaforo: null,
    resumen: null,
    etiquetas: [],
    ultimoMensajeAt: null,
    createdAt: '2026-12-01T00:00:00.000Z',
  };
}

function stage(key: string, orden: number) {
  return { id: key, key, label: key, color: '#000000', orden, activo: true, esDefecto: false, esSalida: false, esConversion: false };
}

const board: PipelineDTO = {
  limit: 20,
  columnas: [
    { etapa: stage('nuevo', 1), total: 3, leads: [card('a', 'nuevo'), card('b', 'nuevo')] },
    { etapa: stage('pagado', 2), total: 1, leads: [card('c', 'pagado')] },
  ],
};

describe('DELETE_REASON_LABEL', () => {
  it('labels every reason', () => {
    for (const reason of DELETE_REASONS) expect(DELETE_REASON_LABEL[reason]).toBeTruthy();
  });
});

describe('activeLeadFilters / countActiveFilters', () => {
  it('drops empty values and keeps the rest', () => {
    expect(activeLeadFilters({ q: '  ', estado: 'nuevo', semaforo: '' })).toEqual({ estado: 'nuevo' });
  });

  it('counts filters without the text, and a range as one', () => {
    expect(countActiveFilters({ q: 'ana', estado: 'nuevo', desde: '2026-01-01', hasta: '2026-02-01' })).toBe(2);
    expect(countActiveFilters({})).toBe(0);
  });
});

describe('isInvertedRange', () => {
  it('flags a start after the end only', () => {
    expect(isInvertedRange('2026-02-01', '2026-01-01')).toBe(true);
    expect(isInvertedRange('2026-01-01', '2026-01-01')).toBe(false);
    expect(isInvertedRange(undefined, '2026-01-01')).toBe(false);
  });
});

describe('paging', () => {
  it('stageHasMore compares the real total', () => {
    expect(stageHasMore(3, 2)).toBe(true);
    expect(stageHasMore(2, 2)).toBe(false);
  });

  it('nextPageOf stops at the last page', () => {
    expect(nextPageOf({ data: [], page: 1, limit: 20, total: 21 })).toBe(2);
    expect(nextPageOf({ data: [], page: 2, limit: 20, total: 40 })).toBeUndefined();
  });
});

describe('moveCardBetweenColumns', () => {
  it('moves the card first into the target and adjusts both totals', () => {
    const next = moveCardBetweenColumns(board, 'b', 'pagado');
    expect(next.columnas[0]).toMatchObject({ total: 2 });
    expect(next.columnas[0].leads.map((l) => l.id)).toEqual(['a']);
    expect(next.columnas[1].total).toBe(2);
    expect(next.columnas[1].leads.map((l) => [l.id, l.estado])).toEqual([
      ['b', 'pagado'],
      ['c', 'pagado'],
    ]);
  });

  it('leaves the board untouched for the same stage or an unknown lead', () => {
    expect(moveCardBetweenColumns(board, 'a', 'nuevo')).toBe(board);
    expect(moveCardBetweenColumns(board, 'zzz', 'pagado')).toBe(board);
  });

  it('moves a lead loaded beyond the first page when the card is given', () => {
    const next = moveCardBetweenColumns(board, 'x', 'pagado', card('x', 'nuevo'));
    expect(next.columnas[0].total).toBe(2);
    expect(next.columnas[1].leads[0].id).toBe('x');
  });
});

describe('withoutLead / withLeadFirst', () => {
  const pages = [{ data: [card('a', 'nuevo'), card('b', 'nuevo')], page: 1, limit: 2, total: 3 }];

  it('removes a lead and lowers the total', () => {
    expect(withoutLead(pages, 'a')[0]).toMatchObject({ total: 2, data: [{ id: 'b' }] });
    expect(withoutLead(pages, 'zzz')[0]).toBe(pages[0]);
  });

  it('adds a lead first, once', () => {
    expect(withLeadFirst(pages, card('n', 'nuevo'))[0].data.map((l) => l.id)).toEqual(['n', 'a', 'b']);
    expect(withLeadFirst(pages, card('a', 'nuevo'))[0].data).toHaveLength(2);
  });
});

describe('validateLeadForm / leadFormToPayload', () => {
  it('accepts a valid form and normalises the payload', () => {
    const values = { nombre: ' Ana ', telefono: '+57 300-111 2233', correo: '' };
    expect(validateLeadForm(values)).toEqual({});
    expect(leadFormToPayload(values, 'c1')).toEqual({ clienteId: 'c1', nombre: 'Ana', telefono: '573001112233' });
  });

  it('flags what the API would reject', () => {
    const errors = validateLeadForm({ nombre: ' ', telefono: '123', correo: 'ana@' });
    expect(Object.keys(errors).sort()).toEqual(['correo', 'nombre', 'telefono']);
  });
});
