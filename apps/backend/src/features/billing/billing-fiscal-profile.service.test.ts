import { describe, it, expect } from 'vitest';
import { Tenant } from '../tenant/tenant.model.js';
import { createTenantWithPrincipal, validProfile } from './billing.test-helpers.js';
import { saveFiscalProfile, getFiscalProfile } from './billing-fiscal-profile.service.js';
import { fiscalProfileSchema } from './billing.validation.js';

const parse = (body: unknown) => fiscalProfileSchema.safeParse({ body });

describe('billing-fiscal-profile.service — HU-BILL-02', () => {
  it('without a profile: prefills from tenant.nit, complete=false and does NOT persist', async () => {
    const { tenantId } = await createTenantWithPrincipal('activo', '900123456');
    const r = await getFiscalProfile(tenantId);
    expect(r.complete).toBe(false);
    expect(r.profile).toMatchObject({ documentType: 'NIT', documentNumber: '900123456' });
    const doc = await Tenant.collection.findOne({ slug: { $regex: tenantId } });
    expect(doc?.['fiscalProfile']).toBeUndefined();
  });

  it('save: persists, becomes complete and syncs tenant.nit', async () => {
    const { tenantId } = await createTenantWithPrincipal('activo', '111');
    const r = await saveFiscalProfile(tenantId, validProfile());
    expect(r.complete).toBe(true);
    expect(r.profile.updatedAt).not.toBeNull();
    const t = await Tenant.findById(tenantId).lean();
    expect(t?.nit).toBe('900123456');
    expect((await getFiscalProfile(tenantId)).profile.legalName).toBe('Empresa de Prueba SAS');
  });

  it('saving a CC does not touch tenant.nit', async () => {
    const { tenantId } = await createTenantWithPrincipal('activo', '900123456');
    await saveFiscalProfile(
      tenantId,
      validProfile({ documentType: 'CC', documentNumber: '1020304050', checkDigit: null }),
    );
    expect((await Tenant.findById(tenantId).lean())?.nit).toBe('900123456');
  });
});

describe('fiscalProfileSchema — validation', () => {
  it('accepts a NIT with a correct check digit', () => {
    expect(parse(validProfile()).success).toBe(true);
  });

  it('rejects a NIT without a check digit', () => {
    const { checkDigit: _checkDigit, ...withoutDigit } = validProfile();
    expect(parse(withoutDigit).success).toBe(false);
    expect(parse({ ...withoutDigit, checkDigit: null }).success).toBe(false);
  });

  it('rejects a NIT with a wrong check digit', () => {
    expect(parse(validProfile({ checkDigit: '0' })).success).toBe(false);
  });

  it('accepts a CC without a check digit and rejects a CC with one', () => {
    const cc = validProfile({ documentType: 'CC', documentNumber: '1020304050', checkDigit: null });
    expect(parse(cc).success).toBe(true);
    expect(parse({ ...cc, checkDigit: '3' }).success).toBe(false);
  });

  it('rejects an invalid email and a tax responsibility outside the list', () => {
    expect(parse(validProfile({ billingEmail: 'not-an-email' })).success).toBe(false);
    expect(parse({ ...validProfile(), taxResponsibilities: ['X-1'] }).success).toBe(false);
    expect(parse({ ...validProfile(), taxResponsibilities: [] }).success).toBe(false);
  });

  it('rejects extra keys (e.g. tenantId)', () => {
    expect(parse({ ...validProfile(), tenantId: '507f1f77bcf86cd799439011' }).success).toBe(false);
  });
});
