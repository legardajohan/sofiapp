import { z } from 'zod';
import {
  PAYMENT_SOURCE_STATUSES,
  type PaymentSourceStatus,
  type ProviderPaymentSource,
  type ProviderPaymentSourceCard,
} from './payment-provider.interface.js';

// HU-BILL-04 — Wompi payment sources (`/v1/payment_sources`), verified 2026-12-04. Pure functions:
// no network, no secrets.

export type SupportedCardBrand = 'VISA' | 'MASTERCARD';

const numberOrString = z.union([z.number(), z.string()]);

export const PaymentSourceSchema = z.object({
  data: z.object({
    id: numberOrString,
    status: z.string(),
    public_data: z.record(z.string(), z.unknown()).nullish(),
  }),
});
export type WompiPaymentSource = z.infer<typeof PaymentSourceSchema>['data'];

export function mapPaymentSourceStatus(raw: string): PaymentSourceStatus | null {
  return (PAYMENT_SOURCE_STATUSES as readonly string[]).includes(raw)
    ? (raw as PaymentSourceStatus)
    : null;
}

function asText(v: unknown): string | null {
  if (typeof v === 'string' && v.trim() !== '') return v.trim();
  if (typeof v === 'number' && Number.isFinite(v)) return String(v);
  return null;
}

function asInt(v: unknown): number | null {
  const text = asText(v);
  if (text === null || !/^\d+$/.test(text)) return null;
  return Number(text);
}

function normalizeExpYear(v: unknown): number | null {
  const n = asInt(v);
  if (n === null) return null;
  const year = n < 100 ? 2000 + n : n;
  return year >= 2000 && year <= 2100 ? year : null;
}

function normalizeExpMonth(v: unknown): number | null {
  const n = asInt(v);
  return n !== null && n >= 1 && n <= 12 ? n : null;
}

/** `public_data` of a CARD source: `bin`, `last_four`, `exp_month`, `exp_year`. */
export function normalizeCard(publicData: Record<string, unknown> | null | undefined): ProviderPaymentSourceCard | null {
  if (!publicData) return null;
  const last4 = asText(publicData['last_four']);
  const bin = asText(publicData['bin']);
  if (last4 === null && bin === null) return null;
  return {
    bin,
    last4: last4 !== null && /^\d{4}$/.test(last4) ? last4 : null,
    expMonth: normalizeExpMonth(publicData['exp_month']),
    expYear: normalizeExpYear(publicData['exp_year']),
    brand: asText(publicData['brand']),
  };
}

export function toProviderPaymentSource(s: WompiPaymentSource): ProviderPaymentSource {
  return {
    id: String(s.id),
    status: mapPaymentSourceStatus(s.status),
    providerStatus: s.status,
    card: normalizeCard(s.public_data),
  };
}

/** Visa: 4…; Mastercard: 51–55… or 2221–2720…; anything else → `null`. */
export function brandFromBin(bin: string | null): SupportedCardBrand | null {
  if (!bin || !/^\d{4,}/.test(bin)) return null;
  if (bin.startsWith('4')) return 'VISA';
  const two = Number(bin.slice(0, 2));
  if (two >= 51 && two <= 55) return 'MASTERCARD';
  const four = Number(bin.slice(0, 4));
  if (four >= 2221 && four <= 2720) return 'MASTERCARD';
  return null;
}

/** A brand Wompi might send (`VISA`, `Mastercard`, `MASTER_CARD`…) → the supported ones only. */
export function normalizeBrand(raw: string | null): SupportedCardBrand | null {
  if (!raw) return null;
  const compact = raw.toUpperCase().replace(/[^A-Z]/g, '');
  if (compact === 'VISA') return 'VISA';
  if (compact === 'MASTERCARD') return 'MASTERCARD';
  return null;
}
