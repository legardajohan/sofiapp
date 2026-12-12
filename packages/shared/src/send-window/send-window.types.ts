// Send-window status (HU-CONF-01), shared since MOB-11: the web and the mobile app read it to warn
// before writing outside the tenant's sending hours. Field names are the legacy ones of the API.

export const SEND_CATEGORIES = [
  'asesor',
  'plantilla_manual',
  'ia',
  'flujo',
  'recordatorio',
  'campana',
] as const;
export type SendCategory = (typeof SEND_CATEGORIES)[number];

/** Whether a category may send right now and when that changes. */
export interface SendCategoryStatusDTO {
  permitido: boolean;
  /** ISO instant; `null` when there is no opening in the horizon (or it is open). */
  siguienteApertura: string | null;
  siguienteCierre: string | null;
}

/** `GET /api/send-window/status`. */
export interface SendWindowStatusDTO {
  /** `false` = the tenant sends at any time. */
  activo: boolean;
  /** IANA zone of the policy: openings are worded in this zone, not the device's. */
  zonaHoraria: string;
  ahora: string;
  categorias: Record<SendCategory, SendCategoryStatusDTO>;
}

/** HTTP status the API uses to reject a send outside the window. */
export const SEND_WINDOW_CLOSED_STATUS = 423;
