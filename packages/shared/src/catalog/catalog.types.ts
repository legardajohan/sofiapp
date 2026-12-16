import type { StageDTO, TagDTO } from '../inbox/inbox.types.js';

// MOB-15: the tenant's pipeline stages and tags as the management screens see them. The reading
// shapes (`StageDTO`, `TagDTO`) stay in `inbox`, where the selectors already use them; this module
// only adds what managing them needs. Legacy Spanish field names are the API's contract (rule 8).

export type { StageDTO, TagDTO };

/** A stage as `GET /api/estados` returns it in full. */
export interface ManagedStageDTO extends StageDTO {
  /** It came with the tenant (seeded), not created by the company. */
  esDefecto: boolean;
  /** A terminal stage of the funnel (HU-PIPE-01). Descriptive only. */
  esSalida: boolean;
  /** Counts as a sale in the campaign metrics (HU-MARK-04). */
  esConversion: boolean;
  /**
   * How many leads have it. Only with `GET /api/estados?uso=true`. `undefined` means it was not
   * asked, which is not the same as zero.
   */
  leads?: number;
}

export interface CreateStageBody {
  label: string;
  color?: string;
}

/** `key` is never editable: it is what the leads keep in `estado`. */
export interface UpdateStageBody {
  label?: string;
  color?: string;
  orden?: number;
  /** `false` archives the stage (it leaves the board and the selectors); `true` brings it back. */
  activo?: boolean;
  esSalida?: boolean;
  esConversion?: boolean;
}

/** The whole funnel order: the ids of **every** stage of the tenant, in the wanted order. */
export interface ReorderStagesBody {
  ids: string[];
}

/** `DELETE /api/estados/:id` options (MOB-15 D1). */
export interface DeleteStageOptions {
  /** Id of an active stage of the tenant where the stage's leads go before it is deleted. */
  moveTo?: string;
}

/**
 * Why the API refused to delete a stage (`409`, in the error details as `motivo`):
 * - `en_uso`: it still has leads and no destination was given;
 * - `entrada`: it is where converted leads are born; it can be neither deleted nor archived.
 */
export type DeleteStageReason = 'en_uso' | 'entrada';

export interface DeleteStageBlock {
  reason: DeleteStageReason;
  /** Leads in the stage according to the server. Only meaningful with `en_uso`. */
  inUse: number;
}

export interface CreateTagBody {
  nombre: string;
  color: string;
}

export interface UpdateTagBody {
  nombre?: string;
  color?: string;
}

/** Longest tag name the API accepts (HU-MARK-07). */
export const TAG_NAME_MAX = 60;

/** Longest stage name the API accepts. */
export const STAGE_NAME_MAX = 60;

/** Key of the stage where converted leads are born. Twin of the API's `KEY_ESTADO_ENTRADA`. */
export const ENTRY_STAGE_KEY = 'nuevo';

/** Color of a stage created without one. Twin of the API's `COLOR_ESTADO_DEFECTO`. */
export const DEFAULT_STAGE_COLOR = '#475569';

/** `GET /api/tags` alias kept with the catalog for readers that only import this module. */
export type ManagedTagDTO = TagDTO;
