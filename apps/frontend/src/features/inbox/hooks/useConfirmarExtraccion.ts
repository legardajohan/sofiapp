import { useMutation, useQueryClient, type UseMutationResult } from '@tanstack/react-query';
import { toast } from 'sonner';
import { confirmarDatosExtraidos } from '../api.js';
import { confirmationNotice } from '@sofiapp/core';
import { errorMessage } from '../../contacts/lib/errors.js';
import type { CampoExtraido, ConfirmarExtraccionDTO } from '../types.js';

/**
 * Confirma los datos extraídos y refresca las dos vistas donde se ven: la ficha del contacto y la
 * lista de la bandeja, que pinta el nombre.
 *
 * El aviso distingue lo aplicado de lo omitido a propósito: un campo omitido lo fue porque ya había
 * un dato guardado, y decirlo es más útil que un éxito genérico que oculta que no pasó nada.
 */
export function useConfirmarExtraccion(
  clienteId: string | null,
): UseMutationResult<ConfirmarExtraccionDTO, unknown, CampoExtraido[]> {
  const qc = useQueryClient();

  return useMutation({
    mutationFn: (campos: CampoExtraido[]) =>
      confirmarDatosExtraidos(clienteId as string, campos),
    onSuccess: (result) => {
      void qc.invalidateQueries({ queryKey: ['contact-history', clienteId] });
      // El nombre confirmado se pinta también en la lista de conversaciones.
      void qc.invalidateQueries({ queryKey: ['conversations'] });

      // MOB-12: the wording lives in `@sofiapp/core`, the same sentence the mobile app shows. A
      // single notice for every skipped field: four toasts in a row would be noise.
      const notice = confirmationNotice(result);
      if (notice.applied) toast.success(notice.applied);
      if (notice.skipped) toast.info(notice.skipped);
    },
    onError: (error) => {
      toast.error(errorMessage(error, 'No se pudieron confirmar los datos.'));
    },
  });
}
