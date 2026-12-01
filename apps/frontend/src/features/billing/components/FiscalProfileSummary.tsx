import { Button } from '@/components/ui/button';
import { cn } from '@/lib/utils';
import type { IFiscalProfile } from '../types/index.js';

interface Props {
  profile: IFiscalProfile;
  onEdit: () => void;
  /** `page` has its own border; `step` lives inside the purchase modal. */
  variant?: 'page' | 'step';
  editLabel?: string;
}

function documentText(p: IFiscalProfile): string {
  return p.documentType === 'NIT' && p.checkDigit
    ? `NIT ${p.documentNumber}-${p.checkDigit}`
    : `${p.documentType} ${p.documentNumber}`;
}

function Row({ label, value }: { label: string; value: string }): React.ReactElement {
  return (
    <div className="flex flex-col gap-0.5 sm:flex-row sm:gap-3">
      <dt className="text-sm text-muted-foreground sm:w-36 sm:shrink-0">{label}</dt>
      <dd className="min-w-0 break-words text-sm text-foreground">{value}</dd>
    </div>
  );
}

/** Read-only billing data (page and purchase step), with an «Editar» button. */
export function FiscalProfileSummary({
  profile,
  onEdit,
  variant = 'page',
  editLabel = 'Editar',
}: Props): React.ReactElement {
  return (
    <section
      aria-label="Datos de facturación"
      className={cn(
        'flex flex-wrap items-start justify-between gap-4',
        variant === 'page' && 'rounded-lg border bg-card p-4',
      )}
    >
      <dl className="min-w-0 flex-1 space-y-1.5">
        <Row label="Razón social" value={profile.legalName} />
        <Row label="Documento" value={documentText(profile)} />
        <Row label="Correo" value={profile.billingEmail} />
        <Row label="Teléfono" value={profile.phone} />
        <Row label="Ubicación" value={`${profile.city}, ${profile.state}`} />
      </dl>
      <Button type="button" variant="outline" size="sm" onClick={onEdit}>
        {editLabel}
      </Button>
    </section>
  );
}
