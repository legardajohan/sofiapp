import type {
  CreateStageBody,
  ManagedStageDTO,
  UpdateStageBody,
} from '@sofiapp/shared/catalog';

/**
 * A stage of the lead pipeline, as the management screen sees it. Since MOB-15 it is the shared
 * contract (`@sofiapp/shared/catalog`); the Spanish names stay for the screens that use them.
 */
export type EstadoDTO = ManagedStageDTO;
export type CreateEstadoPayload = CreateStageBody;
/** `key` is not editable: it is the link with the leads that already have it. */
export type UpdateEstadoPayload = UpdateStageBody;

/**
 * Por qué el backend rechazó un borrado, tal como viaja en `AppError.details`.
 *
 * - `en_uso`: hay leads en la etapa; se ofrece archivar en su lugar.
 * - `entrada`: es la etapa donde nacen los leads convertidos; no se puede ni borrar ni archivar.
 */
export type MotivoBloqueo = 'en_uso' | 'entrada';

export interface BloqueoBorrado {
  motivo: MotivoBloqueo;
  /** Solo con `motivo: 'en_uso'`. Cuántos leads están en la etapa según el servidor. */
  enUso: number;
}

/** Key of the stage where converted leads are born (`@sofiapp/shared/catalog`). */
export { ENTRY_STAGE_KEY as KEY_ETAPA_ENTRADA } from '@sofiapp/shared/catalog';

/** Color of a stage created without one (`@sofiapp/shared/catalog`). */
export { DEFAULT_STAGE_COLOR as COLOR_ETAPA_DEFECTO } from '@sofiapp/shared/catalog';
