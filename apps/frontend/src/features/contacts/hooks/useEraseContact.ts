import { useMutation, useQueryClient } from '@tanstack/react-query';
import { toast } from 'sonner';
import { eraseContact } from '../api.js';

export function useEraseContact() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (contactId: string) => eraseContact(contactId),
    onSuccess: (_report, contactId) => {
      // Removed, not invalidated: refetching the card of an erased contact would only return a 404.
      qc.removeQueries({ queryKey: ['contact-history', contactId] });
      void qc.invalidateQueries({ queryKey: ['conversations'] });
      void qc.invalidateQueries({ queryKey: ['leads'] });
      toast.success('Datos del contacto eliminados');
    },
  });
}
