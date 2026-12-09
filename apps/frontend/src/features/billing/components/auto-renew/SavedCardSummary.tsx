import { CreditCard } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Tooltip, TooltipContent, TooltipProvider, TooltipTrigger } from '@/components/ui/tooltip';
import { CARD_BRAND_LABEL, formatCardExpiry } from '../../lib/format.js';
import type { ISavedCard } from '../../types/index.js';

export const NO_PUBLIC_KEY_TEXT = 'El pago con tarjeta no está configurado';

interface Props {
  card: ISavedCard | null;
  /** Whether the Wompi public key is configured: without it the card cannot be added or changed. */
  canTokenize: boolean;
  onAdd: () => void;
  onChange: () => void;
  onRemove: () => void;
}

/** Wraps a disabled button in a focusable span so the tooltip can explain why (disabled controls get no pointer events). */
function WithReason({ reason, children }: { reason: string | null; children: React.ReactNode }): React.ReactElement {
  if (!reason) return <>{children}</>;
  return (
    <TooltipProvider delayDuration={150}>
      <Tooltip>
        <TooltipTrigger asChild>
          <span tabIndex={0} className="inline-flex rounded-md focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring">
            {children}
          </span>
        </TooltipTrigger>
        <TooltipContent>{reason}</TooltipContent>
      </Tooltip>
    </TooltipProvider>
  );
}

export function SavedCardSummary({ card, canTokenize, onAdd, onChange, onRemove }: Props): React.ReactElement {
  const reason = canTokenize ? null : NO_PUBLIC_KEY_TEXT;
  if (!card) {
    return (
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-dashed p-4">
        <p className="text-sm text-muted-foreground">Aún no tienes una tarjeta guardada</p>
        <WithReason reason={reason}>
          <Button variant="outline" size="sm" onClick={onAdd} disabled={!canTokenize}>
            <CreditCard className="size-3.5" aria-hidden="true" />
            Agregar tarjeta
          </Button>
        </WithReason>
      </div>
    );
  }
  const expiry = formatCardExpiry(card.expMonth, card.expYear);
  return (
    <div className="flex flex-wrap items-center justify-between gap-3 rounded-lg border bg-card p-4">
      <div className="flex items-center gap-3">
        <span className="flex size-9 items-center justify-center rounded-md bg-muted text-muted-foreground">
          <CreditCard className="size-4" aria-hidden="true" />
        </span>
        <div>
          <p className="text-sm font-medium tabular-nums text-foreground">
            {CARD_BRAND_LABEL[card.brand]} •••• {card.last4}
          </p>
          {expiry && <p className="text-xs tabular-nums text-muted-foreground">Vence {expiry}</p>}
        </div>
      </div>
      <div className="flex gap-2">
        <WithReason reason={reason}>
          <Button variant="outline" size="sm" onClick={onChange} disabled={!canTokenize}>
            Cambiar
          </Button>
        </WithReason>
        <Button
          variant="ghost"
          size="sm"
          onClick={onRemove}
          className="text-destructive hover:bg-destructive-subtle hover:text-destructive"
        >
          Eliminar
        </Button>
      </div>
    </div>
  );
}
