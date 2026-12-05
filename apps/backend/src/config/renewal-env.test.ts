import { describe, it, expect } from 'vitest';
import { z } from 'zod';
import { isRenewalRetryInsideWindow, renewalEnvShape } from './renewal-env.js';

const schema = z
  .object(renewalEnvShape)
  .refine(isRenewalRetryInsideWindow, { path: ['RENEWAL_RETRY_AFTER_HOURS'] });

describe('HU-BILL-04 — renewal env', () => {
  it('has the documented defaults', () => {
    expect(schema.parse({})).toEqual({
      RENEWAL_DAYS_BEFORE: 3,
      RENEWAL_RETRY_AFTER_HOURS: 24,
      LEGAL_RECURRING_URL: 'https://landing-page-sofiapp-final.vercel.app/#terminos',
      LEGAL_RECURRING_VERSION: '2026-12',
      RATE_LIMIT_PAYMENT_METHOD_MAX: 5,
    });
  });

  it.each(['0', '-1', '2.5', 'abc', '16'])('rejects RENEWAL_DAYS_BEFORE=%s', (value) => {
    expect(schema.safeParse({ RENEWAL_DAYS_BEFORE: value }).success).toBe(false);
  });

  it.each(['0', '-3', '1.5', '73'])('rejects RENEWAL_RETRY_AFTER_HOURS=%s', (value) => {
    expect(schema.safeParse({ RENEWAL_RETRY_AFTER_HOURS: value }).success).toBe(false);
  });

  it.each(['0', '-1', '2.5'])('rejects RATE_LIMIT_PAYMENT_METHOD_MAX=%s', (value) => {
    expect(schema.safeParse({ RATE_LIMIT_PAYMENT_METHOD_MAX: value }).success).toBe(false);
  });

  it('rejects an invalid URL and an empty version', () => {
    expect(schema.safeParse({ LEGAL_RECURRING_URL: 'not-a-url' }).success).toBe(false);
    expect(schema.safeParse({ LEGAL_RECURRING_VERSION: '' }).success).toBe(false);
  });

  it('rejects a retry that does not fit inside the window', () => {
    expect(
      schema.safeParse({ RENEWAL_DAYS_BEFORE: '3', RENEWAL_RETRY_AFTER_HOURS: '72' }).success,
    ).toBe(false);
    expect(
      schema.safeParse({ RENEWAL_DAYS_BEFORE: '1', RENEWAL_RETRY_AFTER_HOURS: '24' }).success,
    ).toBe(false);
    expect(
      schema.safeParse({ RENEWAL_DAYS_BEFORE: '2', RENEWAL_RETRY_AFTER_HOURS: '47' }).success,
    ).toBe(true);
  });
});
