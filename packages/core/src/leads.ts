// MOB-14: lead and pipeline logic, the same for web and mobile. Pure: no DOM, no React Native.
import type { Paginated } from '@sofiapp/shared/inbox';
import type {
  DeleteReason,
  LeadListItemDTO,
  LeadsFilters,
  PipelineDTO,
  PipelineFilters,
} from '@sofiapp/shared/leads';

/**
 * Labels of the delete reasons, in the order the picker shows them: obvious junk first (duplicate,
 * spam, test), then the two real customers that went nowhere.
 */
export const DELETE_REASON_LABEL: Readonly<Record<DeleteReason, string>> = {
  duplicado: 'Contacto duplicado',
  spam: 'Spam',
  prueba: 'Conversación de prueba',
  sin_respuesta: 'El cliente no respondió',
  no_interesado: 'No está interesado',
};

const FILTER_KEYS = ['q', 'estado', 'asesor', 'semaforo', 'etiqueta', 'desde', 'hasta'] as const;

/** The filters with empty values removed, so they never travel as `?estado=`. */
export function activeLeadFilters<T extends LeadsFilters | PipelineFilters>(filters: T): T {
  const result: Partial<Record<(typeof FILTER_KEYS)[number], string>> = {};
  const source = filters as Partial<Record<(typeof FILTER_KEYS)[number], string | undefined>>;
  for (const key of FILTER_KEYS) {
    const value = source[key]?.trim();
    if (value) result[key] = value;
  }
  return result as T;
}

/** How many filters are applied, without the free text (it has its own field). */
export function countActiveFilters(filters: LeadsFilters | PipelineFilters): number {
  const active: LeadsFilters = activeLeadFilters(filters);
  // A date range counts as one filter, as the user sees it.
  const range = active.desde !== undefined || active.hasta !== undefined ? 1 : 0;
  return (
    [active.estado, active.asesor, active.semaforo, active.etiqueta].filter((v) => v !== undefined).length + range
  );
}

/** A custom range where the start is after the end: shown as an error and never sent. */
export function isInvertedRange(desde: string | undefined, hasta: string | undefined): boolean {
  return desde !== undefined && hasta !== undefined && desde > hasta;
}

/** Whether a stage has more leads than the ones already loaded. */
export function stageHasMore(total: number, loaded: number): boolean {
  return loaded < total;
}

/** Next page of a `Paginated` list, or `undefined` when it was the last one. */
export function nextPageOf(page: Paginated<unknown>): number | undefined {
  return page.page * page.limit < page.total ? page.page + 1 : undefined;
}

function findCard(board: PipelineDTO, leadId: string): LeadListItemDTO | undefined {
  for (const column of board.columnas) {
    const card = column.leads.find((l) => l.id === leadId);
    if (card) return card;
  }
  return undefined;
}

/**
 * The board after moving a card to another stage: it leaves its column, goes first in the target
 * one (the newest-first order is by creation, so first is where the user looks) and both totals
 * change. The same stage, or a card that is not on the board, returns the board untouched.
 *
 * `card` is needed when the lead is not in the board's first page (it was loaded with "load more").
 */
export function moveCardBetweenColumns(
  board: PipelineDTO,
  leadId: string,
  to: string,
  card?: LeadListItemDTO,
): PipelineDTO {
  const moving = findCard(board, leadId) ?? card;
  if (!moving || moving.estado === to) return board;
  const from = moving.estado;
  if (!board.columnas.some((c) => c.etapa.key === to)) return board;

  return {
    ...board,
    columnas: board.columnas.map((column) => {
      if (column.etapa.key === from) {
        return {
          ...column,
          total: Math.max(0, column.total - 1),
          leads: column.leads.filter((l) => l.id !== leadId),
        };
      }
      if (column.etapa.key === to) {
        return { ...column, total: column.total + 1, leads: [{ ...moving, estado: to }, ...column.leads] };
      }
      return column;
    }),
  };
}

/** Paged lists without one lead (it moved to another stage or was deleted). */
export function withoutLead(
  pages: readonly Paginated<LeadListItemDTO>[],
  leadId: string,
): Paginated<LeadListItemDTO>[] {
  return pages.map((page) => {
    const data = page.data.filter((l) => l.id !== leadId);
    return data.length === page.data.length ? page : { ...page, data, total: Math.max(0, page.total - 1) };
  });
}

/** Paged lists with one lead added first (it arrived at this stage). */
export function withLeadFirst(
  pages: readonly Paginated<LeadListItemDTO>[],
  lead: LeadListItemDTO,
): Paginated<LeadListItemDTO>[] {
  if (pages.some((p) => p.data.some((l) => l.id === lead.id))) return [...pages];
  return pages.map((page, index) =>
    index === 0 ? { ...page, data: [lead, ...page.data], total: page.total + 1 } : { ...page, total: page.total + 1 },
  );
}

export interface LeadFormValues {
  nombre: string;
  telefono: string;
  correo: string;
}

export type LeadFormErrors = Partial<Record<keyof LeadFormValues, string>>;

/** Loose on purpose: the API has the final word; this only catches the obvious typo. */
const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

/**
 * The lead form, checked with the same rules as `POST /leads` (name 1–120, phone 7–20 digits in any
 * format, optional email), so the user sees the problem before sending. Messages in Spanish (UI).
 */
export function validateLeadForm(values: LeadFormValues): LeadFormErrors {
  const errors: LeadFormErrors = {};
  const name = values.nombre.trim();
  if (name === '') errors.nombre = 'Escribe el nombre del lead.';
  else if (name.length > 120) errors.nombre = 'El nombre no puede superar los 120 caracteres.';
  const digits = values.telefono.replace(/\D/g, '');
  if (digits.length < 7 || digits.length > 20) errors.telefono = 'El teléfono debe tener entre 7 y 20 dígitos.';
  const email = values.correo.trim();
  if (email !== '' && !EMAIL.test(email)) errors.correo = 'Revisa el correo: no parece válido.';
  return errors;
}

/** What `POST /leads` receives from the form: phone as digits, no empty email. */
export function leadFormToPayload(values: LeadFormValues, clienteId: string): {
  clienteId: string;
  nombre: string;
  telefono: string;
  correo?: string;
} {
  const correo = values.correo.trim();
  return {
    clienteId,
    nombre: values.nombre.trim(),
    telefono: values.telefono.replace(/\D/g, ''),
    ...(correo ? { correo } : {}),
  };
}
