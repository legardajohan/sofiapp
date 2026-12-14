import type { PendienteDTO } from '@/features/pipeline/types';
import {
  ORGANIZER_STATE_LABEL,
  PENDING_EVENT_LABEL,
  localInstant,
  manageableFromOrganizer,
  overdueSince,
  pendingClientName,
  reminderMoment,
  tomorrow,
} from '@sofiapp/core';
import type { PendienteGestionable } from '../types.js';

// MOB-13: the labels and time phrases live in `@sofiapp/core`, shared with the mobile app. The web
// keeps its names; what only the web needs (pipeline rows, its own routes) stays here.

export const ETIQUETA_ESTADO = ORGANIZER_STATE_LABEL;
export const ETIQUETA_EVENTO = PENDING_EVENT_LABEL;
export const nombreCliente = pendingClientName;
export const desdeOrganizador = manageableFromOrganizer;
export const instanteLocal = localInstant;
export const manana = tomorrow;
export const momentoAviso = reminderMoment;
export const vencioHace = overdueSince;

export function desdeEmbudo(p: PendienteDTO): PendienteGestionable {
  return {
    id: p.id,
    clienteId: p.clienteId,
    clienteNombre: p.lead.nombre || p.lead.telefono || 'Sin nombre',
    descripcion: p.descripcion,
    programadoDia: p.programadoDia,
    programadoHora: p.programadoHora,
    version: p.recordatorioAt ?? null,
  };
}

/** Enlace a la conversación del cliente, volviendo a donde estaba el usuario. */
export function rutaConversacion(clienteId: string, volverA: string): string {
  return `/inbox?conversacion=${clienteId}&volverA=${encodeURIComponent(volverA)}`;
}
