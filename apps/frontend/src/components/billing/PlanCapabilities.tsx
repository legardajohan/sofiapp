import { IdCard, Megaphone, MessageSquare, ShieldCheck, Target, Users, type LucideIcon } from 'lucide-react';
import { formatInteger } from '@sofiapp/core';
import type { PlanCardCapabilities } from './plan-card.types.js';

interface CapabilityRow {
  key: keyof PlanCardCapabilities;
  icon: LucideIcon;
  text: (value: string) => string;
}

const ROWS: CapabilityRow[] = [
  { key: 'users', icon: Users, text: (n) => `${n} usuarios` },
  { key: 'admins', icon: ShieldCheck, text: (n) => `${n} administradores` },
  { key: 'messagesPerMonth', icon: MessageSquare, text: (n) => `${n} mensajes al mes` },
  { key: 'leads', icon: Target, text: (n) => `${n} leads` },
  { key: 'campaignsPerMonth', icon: Megaphone, text: (n) => `${n} campañas al mes` },
  { key: 'profiles', icon: IdCard, text: (n) => `${n} perfiles` },
];

interface PlanCapabilitiesProps {
  capabilities: PlanCardCapabilities;
}

/** Capability list with decorative icons; a capability without data is not rendered. */
export function PlanCapabilities({ capabilities }: PlanCapabilitiesProps): React.ReactElement {
  return (
    <ul className="space-y-2 text-sm text-muted-foreground">
      {ROWS.map(({ key, icon: Icon, text }) => {
        const value = capabilities[key];
        if (value === undefined) return null;
        return (
          <li key={key} className="flex items-center gap-2.5">
            <Icon className="size-4 shrink-0 text-primary" aria-hidden="true" />
            <span>{text(formatInteger(value))}</span>
          </li>
        );
      })}
    </ul>
  );
}
