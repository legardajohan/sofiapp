import { Checkbox } from '@/components/ui/checkbox';
import { Label } from '@/components/ui/label';
import { Skeleton } from '@/components/ui/skeleton';
import { useCheckoutStore, type Acceptances } from '../useCheckoutStore.js';
import type { ITerms } from '../types/index.js';

function DocLink({ href, children }: { href: string; children: React.ReactNode }): React.ReactElement {
  return (
    <a
      href={href}
      target="_blank"
      rel="noopener noreferrer"
      className="font-medium text-primary underline underline-offset-2 hover:text-primary/80"
    >
      {children}
    </a>
  );
}

function AcceptanceRow({
  id,
  name,
  children,
}: {
  id: string;
  name: keyof Acceptances;
  children: React.ReactNode;
}): React.ReactElement {
  const checked = useCheckoutStore((s) => s.acceptances[name]);
  const accept = useCheckoutStore((s) => s.accept);
  return (
    <div className="flex items-start gap-3">
      <Checkbox id={id} checked={checked} onCheckedChange={(v) => accept(name, v === true)} className="mt-0.5" />
      <Label htmlFor={id} className="text-sm font-normal leading-relaxed text-foreground">
        {children}
      </Label>
    </div>
  );
}

/**
 * Two acceptances, both mandatory: SofiApp terms and SofiApp privacy / data policies (versioned).
 * Wompi's own acceptance is collected by its widget (ADR 0024 §6).
 */
export function LegalAcceptance({ terms }: { terms: ITerms | undefined }): React.ReactElement {
  if (!terms) return <Skeleton className="h-20 w-full" aria-label="Cargando los términos" />;
  const urlOf = (type: 'terms' | 'privacy' | 'data-policy'): string =>
    terms.sofiapp.find((d) => d.type === type)?.url ?? '#';
  return (
    <div className="space-y-3">
      <AcceptanceRow id="accept-terms" name="terms">
        Acepto los <DocLink href={urlOf('terms')}>Términos y Condiciones</DocLink> de SofiApp.
      </AcceptanceRow>
      <AcceptanceRow id="accept-policy" name="policy">
        Acepto la <DocLink href={urlOf('privacy')}>Política de Privacidad</DocLink> y la{' '}
        <DocLink href={urlOf('data-policy')}>Política de Tratamiento de Datos</DocLink> (Habeas Data) de SofiApp.
      </AcceptanceRow>
    </div>
  );
}
