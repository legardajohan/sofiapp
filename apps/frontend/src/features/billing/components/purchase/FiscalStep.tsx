import { useState } from 'react';
import { Skeleton } from '@/components/ui/skeleton';
import { useFiscalProfile, useSaveFiscalProfile } from '../../hooks/useBilling.js';
import { FiscalProfileForm } from '../FiscalProfileForm.js';
import { FiscalProfileSummary } from '../FiscalProfileSummary.js';
import type { FiscalProfileForm as ProfileForm } from '../../types/index.js';

interface Props {
  /** `purchase` offers «Continuar» on a complete profile; `edit-fiscal` always shows the form. */
  mode: 'purchase' | 'edit-fiscal';
  /** Called after the profile is saved (advance to the summary, or close the modal). */
  onSaved: () => void;
}

/** Step 2: the saved billing data as a summary, or the simplified form when it is missing or being edited. */
export function FiscalStep({ mode, onSaved }: Props): React.ReactElement {
  const profile = useFiscalProfile();
  const save = useSaveFiscalProfile();
  const [editing, setEditing] = useState(false);

  if (!profile.data) return <Skeleton className="h-64 w-full" aria-label="Cargando tus datos" />;

  const showSummary = mode === 'purchase' && profile.data.complete && !editing;
  if (showSummary) {
    return (
      <FiscalProfileSummary variant="step" profile={profile.data.profile} onEdit={() => setEditing(true)} />
    );
  }

  const handleSave = (values: ProfileForm): void => {
    save.mutate(values, {
      onSuccess: () => {
        setEditing(false);
        onSaved();
      },
    });
  };
  return (
    <FiscalProfileForm
      key={profile.data.profile.updatedAt ?? 'new'}
      state={profile.data}
      saving={save.isPending}
      onSave={handleSave}
      submitLabel={mode === 'purchase' ? 'Guardar y continuar' : 'Guardar datos'}
    />
  );
}
