import { useMutation, useQueryClient } from '@tanstack/react-query';
import { toast } from 'sonner';
import { moveCardBetweenColumns } from '@sofiapp/core';
import { motivo } from '../../leads/lib/errors.js';
import { moveLeadStage } from '../api.js';
import { pipelineKey } from './usePipeline.js';
import type { PipelineDTO, PipelineFiltros } from '../types.js';

interface Variables {
  id: string;
  estado: string;
}

/**
 * Mueve la tarjeta entre columnas en la caché, ajustando **los dos `total`**. Desde MOB-14 es la
 * misma función que usa el móvil (`moveCardBetweenColumns` de `@sofiapp/core`).
 */
export function moverEnCache(pipeline: PipelineDTO, id: string, destino: string): PipelineDTO {
  return moveCardBetweenColumns(pipeline, id, destino);
}

/**
 * Cambia la etapa de un lead desde el tablero (HU-PIPE-01).
 *
 * **Es optimista, a diferencia de `useUpdateLeadEstado`.** En el `Sheet` basta con invalidar al
 * responder: el usuario eligió en un desplegable y espera. Aquí acaba de arrastrar una tarjeta con
 * el ratón, y verla volver a su columna durante el round-trip se lee como un fallo. La tarjeta
 * aterriza donde se soltó y solo vuelve si el backend dice que no.
 */
export function useMoveLeadStage(filtros: PipelineFiltros) {
  const qc = useQueryClient();
  const clave = pipelineKey(filtros);

  return useMutation({
    mutationFn: ({ id, estado }: Variables) => moveLeadStage(id, estado),

    onMutate: async ({ id, estado }) => {
      // Sin cancelar, un refetch ya en vuelo aterriza después del parche optimista y lo pisa: la
      // tarjeta volvería sola a su columna con el movimiento aún en curso.
      await qc.cancelQueries({ queryKey: clave });

      const previo = qc.getQueryData<PipelineDTO>(clave);
      if (previo) qc.setQueryData<PipelineDTO>(clave, moverEnCache(previo, id, estado));

      return { previo };
    },

    onError: (error, _vars, context) => {
      if (context?.previo) qc.setQueryData(clave, context.previo);
      // El mensaje del backend, no un genérico: "esa etapa está archivada" explica por qué la
      // tarjeta volvió; "no se pudo mover" deja al usuario sin saber qué hacer.
      toast.error(motivo(error, 'No se pudo mover la oportunidad.'));
    },

    onSettled: () => {
      void qc.invalidateQueries({ queryKey: ['pipeline'] });
      // La tabla comparte los datos y también se queda vieja.
      void qc.invalidateQueries({ queryKey: ['leads'] });
    },
  });
}
