import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { toast } from 'sonner';
import { invalidateCatalog } from '@sofiapp/api-client';
import { createTag, deleteTag, fetchTags, updateTag } from '../api.js';
// The same reader of the API message as the leads screens: it understands the shared `ApiError`.
import { motivo } from '../../leads/lib/errors.js';
import type { CreateTagPayload, TagDTO, UpdateTagPayload } from '../types.js';

export function useTags() {
  return useQuery<TagDTO[]>({ queryKey: ['tags'], queryFn: fetchTags });
}

/** Las etiquetas viajan dentro de cada conversación, así que un cambio invalida también la bandeja. */
function useInvalidarEtiquetas(): () => void {
  const qc = useQueryClient();
  return () => {
    // MOB-15: tags, stages, the board and leads, as in the mobile app; and the inbox.
    invalidateCatalog(qc);
    void qc.invalidateQueries({ queryKey: ['conversations'] });
  };
}

export function useCreateTag() {
  const invalidar = useInvalidarEtiquetas();
  return useMutation({
    mutationFn: (payload: CreateTagPayload) => createTag(payload),
    onSuccess: (tag) => {
      invalidar();
      toast.success(`Etiqueta "${tag.nombre}" creada`);
    },
    onError: (error) => toast.error(motivo(error, 'No se pudo crear la etiqueta.')),
  });
}

export function useUpdateTag() {
  const invalidar = useInvalidarEtiquetas();
  return useMutation({
    mutationFn: ({ id, payload }: { id: string; payload: UpdateTagPayload }) =>
      updateTag(id, payload),
    onSuccess: () => {
      invalidar();
      toast.success('Etiqueta actualizada');
    },
    onError: (error) => toast.error(motivo(error, 'No se pudo actualizar la etiqueta.')),
  });
}

export function useDeleteTag() {
  const invalidar = useInvalidarEtiquetas();
  return useMutation({
    mutationFn: (id: string) => deleteTag(id),
    onSuccess: () => {
      invalidar();
      toast.success('Etiqueta eliminada');
    },
    onError: (error) => toast.error(motivo(error, 'No se pudo eliminar la etiqueta.')),
  });
}
