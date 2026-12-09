import type { EstadoTenant } from '../../admin-tenants/types/index.js';
import type { RenewalIssueCode } from '../types/index.js';

const DAY_MS = 86_400_000;
const TIME_ZONE = 'America/Bogota';

/** "hace 5 h", "hace 3 días". Whole hours from the backend. */
export function formatAgeHours(hours: number): string {
  if (hours < 1) return 'hace menos de 1 h';
  if (hours < 24) return `hace ${hours} h`;
  const days = Math.floor(hours / 24);
  return `hace ${days} ${days === 1 ? 'día' : 'días'}`;
}

/** Whole calendar-day distance in Bogota: "hoy", "en 4 días", "hace 2 días". */
export function formatDaysFrom(validUntil: string, now: Date): string {
  const key = (d: Date): number => {
    const parts = new Intl.DateTimeFormat('en-CA', { timeZone: TIME_ZONE }).format(d).split('-').map(Number);
    return Date.UTC(parts[0] ?? 0, (parts[1] ?? 1) - 1, parts[2] ?? 1);
  };
  const diff = Math.round((key(new Date(validUntil)) - key(now)) / DAY_MS);
  if (diff === 0) return 'hoy';
  const n = Math.abs(diff);
  const unit = n === 1 ? 'día' : 'días';
  return diff > 0 ? `en ${n} ${unit}` : `hace ${n} ${unit}`;
}

const dateFormat = new Intl.DateTimeFormat('es-CO', {
  day: 'numeric',
  month: 'short',
  year: 'numeric',
  timeZone: TIME_ZONE,
});

export function formatBogotaDate(iso: string): string {
  return dateFormat.format(new Date(iso));
}

const monthFormat = new Intl.DateTimeFormat('es-CO', { month: 'long', year: 'numeric', timeZone: 'UTC' });

/** `"2026-12"` → "Diciembre de 2026". */
export function formatMonthLabel(label: string): string {
  const [year, month] = label.split('-').map(Number);
  const text = monthFormat.format(new Date(Date.UTC(year ?? 1970, (month ?? 1) - 1, 1)));
  return text.charAt(0).toUpperCase() + text.slice(1);
}

export const RENEWAL_ISSUE_LABEL: Record<RenewalIssueCode, string> = {
  price_missing: 'Sin precio',
  plan_inactive: 'Plan inactivo',
};

export const RENEWAL_ISSUE_HINT: Record<RenewalIssueCode, string> = {
  price_missing: 'El plan ya no tiene precio para este periodo.',
  plan_inactive: 'El plan ya no está disponible.',
};

export const TENANT_STATUS_LABEL: Record<EstadoTenant, string> = {
  activo: 'Activa',
  prueba: 'En prueba',
  suspendido: 'Suspendida',
};

/** Deep link into the tenants screen that opens the tenant's edit dialog. */
export function tenantDeepLink(slug: string, tenantId: string): string {
  return `/admin/tenants?search=${encodeURIComponent(slug)}&open=${encodeURIComponent(tenantId)}`;
}
