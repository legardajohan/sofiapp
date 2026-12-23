import type { EstadoComercial } from '@sofiapp/shared/inbox';

/**
 * Labels of the lead's commercial status (`estadoComercial`, legacy field), shared by the web and
 * the mobile inbox filters (MOB-06). "Pago pendiente" / "Pagado" describe whether the company's own
 * client has paid the company: CRM data, not a charge of SofiApp.
 */
export const COMMERCIAL_STATUS_LABEL: Readonly<Record<EstadoComercial, string>> = {
  nuevo: 'Nuevo',
  en_gestion: 'En gestión',
  pago_pendiente: 'Pago pendiente',
  pagado: 'Pagado',
  perdido: 'Perdido',
};
