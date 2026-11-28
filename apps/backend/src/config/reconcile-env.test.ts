import { describe, it, expect } from 'vitest';
import { z } from 'zod';
import { reconcileEnvShape } from './reconcile-env.js';

const schema = z.object(reconcileEnvShape);

describe('HT-PAY-03 — reconcile env', () => {
  it('defaults to 5 and 15 minutes', () => {
    expect(schema.parse({})).toEqual({
      PAYMENTS_RECONCILE_EVERY_MINUTES: 5,
      PAYMENTS_RECONCILE_PENDING_AFTER_MINUTES: 15,
    });
  });

  it.each(['0', '-1', '2.5', 'abc'])('rejects %s in both variables', (value) => {
    expect(schema.safeParse({ PAYMENTS_RECONCILE_EVERY_MINUTES: value }).success).toBe(false);
    expect(schema.safeParse({ PAYMENTS_RECONCILE_PENDING_AFTER_MINUTES: value }).success).toBe(
      false,
    );
  });

  it('accepts valid integers', () => {
    const parsed = schema.parse({
      PAYMENTS_RECONCILE_EVERY_MINUTES: '10',
      PAYMENTS_RECONCILE_PENDING_AFTER_MINUTES: '30',
    });
    expect(parsed.PAYMENTS_RECONCILE_EVERY_MINUTES).toBe(10);
    expect(parsed.PAYMENTS_RECONCILE_PENDING_AFTER_MINUTES).toBe(30);
  });
});
