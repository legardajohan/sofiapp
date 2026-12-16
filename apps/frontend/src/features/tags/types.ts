/** Identificador estable de las etiquetas de semaforización; no cambia aunque se renombren. */
export type SemaforoSlug = 'azul' | 'rojo' | 'naranja' | 'verde';

export interface TagDTO {
  id: string;
  nombre: string;
  /** Hex `#RRGGBB` elegido por el administrador. Es dato, no un token de diseño. */
  color: string;
  semaforo: SemaforoSlug | null;
  /** HU-MARK-07. `campana` = la generó el envío de una campaña. Opcional: backend anterior. */
  origen?: 'manual' | 'campana';
  campaignId?: string | null;
}

/** Tope del nombre de una etiqueta (HU-MARK-07). Since MOB-15, from `@sofiapp/shared/catalog`. */
export { TAG_NAME_MAX as TAG_NOMBRE_MAX } from '@sofiapp/shared/catalog';

export type {
  CreateTagBody as CreateTagPayload,
  UpdateTagBody as UpdateTagPayload,
} from '@sofiapp/shared/catalog';
