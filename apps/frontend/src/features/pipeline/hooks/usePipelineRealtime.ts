import { useEffect } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import { applyLeadEvent } from '@sofiapp/api-client';
import { LEAD_STAGE_CHANGED, type LeadStageChangedEvent } from '@sofiapp/shared/leads';
import { getSocket } from '../../../lib/socket.js';

/**
 * Suscribe el tablero al gateway Socket.IO: cuando otro administrador mueve una oportunidad, el
 * embudo se actualiza solo (criterio 11 y DoD de la historia).
 *
 * El evento llega **solo** al room `tenant:<id>`, así que si este cliente lo recibe es de su
 * empresa. No hace falta comprobar nada más.
 *
 * A diferencia de `useInboxRealtime`, **no** llama a `disconnectSocket()` al desmontar: el tablero
 * y la tabla son dos pestañas de la misma pantalla, y tirar el socket en cada cambio de pestaña
 * provocaría una reconexión por clic.
 */
export function usePipelineRealtime(): void {
  const qc = useQueryClient();

  useEffect(() => {
    const socket = getSocket();

    // MOB-14: the same refresh as the mobile app (`applyLeadEvent`).
    const onStageChanged = (event?: LeadStageChangedEvent): void => applyLeadEvent(qc, event);

    socket.on(LEAD_STAGE_CHANGED, onStageChanged);

    return () => {
      socket.off(LEAD_STAGE_CHANGED, onStageChanged);
    };
  }, [qc]);
}
