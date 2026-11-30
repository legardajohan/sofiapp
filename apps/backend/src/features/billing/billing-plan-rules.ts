import type { EstadoSuscripcion } from '@sofiapp/shared';

const DAY_MS = 86_400_000;

interface ValiditySnapshot {
  estado: EstadoSuscripcion;
  vigenciaHasta: Date | string | null;
}

function endTime(s: ValiditySnapshot): number | null {
  return s.vigenciaHasta ? new Date(s.vigenciaHasta).getTime() : null;
}

/** ADR 0024 §5: `activa` and `vigenciaHasta > now`. */
export function isSubscriptionCurrent(s: ValiditySnapshot, now: Date): boolean {
  const end = endTime(s);
  return s.estado === 'activa' && end !== null && end > now.getTime();
}

/** ceil((vigenciaHasta - now) / day) while activa and future; 0 if activa and past; null otherwise. */
export function computeDaysRemaining(s: ValiditySnapshot, now: Date): number | null {
  if (s.estado !== 'activa') return null;
  if (!isSubscriptionCurrent(s, now)) return 0;
  return Math.ceil((endTime(s)! - now.getTime()) / DAY_MS);
}

/** True only when both tiers exist and requested < current. Same tier is NOT lower (ADR 0024 §5). */
export function isLowerTier(
  currentTier: number | null | undefined,
  requestedTier: number | null | undefined,
): boolean {
  if (typeof currentTier !== 'number' || typeof requestedTier !== 'number') return false;
  return requestedTier < currentTier;
}
