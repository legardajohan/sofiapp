import { Label } from '@/components/ui/label';
import { Switch } from '@/components/ui/switch';
import { Tooltip, TooltipContent, TooltipProvider, TooltipTrigger } from '@/components/ui/tooltip';
import { useSetAutoRenew } from '../../hooks/useBilling.js';
import { AUTO_RENEW_BLOCK_TEXT, getAutoRenewAvailability } from '../../lib/auto-renew.js';

interface Props {
  autoRenew: boolean;
  hasCard: boolean;
  fiscalComplete: boolean;
}

/** «Cobro automático» switch. No optimistic update: disabled while the request is in flight. */
export function AutoRenewSwitch({ autoRenew, hasCard, fiscalComplete }: Props): React.ReactElement {
  const setAutoRenew = useSetAutoRenew();
  const { canToggle, block } = getAutoRenewAvailability({ autoRenew, hasCard, fiscalComplete });
  const control = (
    <Switch
      id="auto-renew-switch"
      checked={autoRenew}
      disabled={!canToggle || setAutoRenew.isPending}
      aria-describedby="auto-renew-description"
      onCheckedChange={(value) => setAutoRenew.mutate(value)}
    />
  );
  return (
    <div className="flex items-start justify-between gap-4 rounded-lg border bg-card p-4">
      <div className="space-y-1">
        <Label htmlFor="auto-renew-switch" className="text-sm font-medium">
          Cobro automático
        </Label>
        <p id="auto-renew-description" className="max-w-prose text-sm text-muted-foreground">
          Renovamos tu plan antes de que venza con la tarjeta guardada. Si el cobro falla, te avisamos aquí
        </p>
      </div>
      {/* Same tree with or without a block, so the switch never remounts (focus is kept). */}
      <TooltipProvider delayDuration={150}>
        <Tooltip open={block ? undefined : false}>
          <TooltipTrigger asChild>
            <span
              tabIndex={block ? 0 : undefined}
              className="mt-0.5 inline-flex rounded-full focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-background"
            >
              {control}
            </span>
          </TooltipTrigger>
          {block && <TooltipContent>{AUTO_RENEW_BLOCK_TEXT[block]}</TooltipContent>}
        </Tooltip>
      </TooltipProvider>
    </div>
  );
}
