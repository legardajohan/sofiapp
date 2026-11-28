import { Tenant } from '../tenant/tenant.model.js';
import type { IFiscalProfile, ITenantDocument } from '../tenant/tenant.types.js';
import { AppError } from '../../utils/AppError.js';
import { isCheckDigitValid } from '../../utils/nit-dv.js';
import { toFiscalProfileResponse } from './billing.mappers.js';
import type { IFiscalData, IFiscalProfileState, SaveFiscalProfileDTO } from './billing.types.js';

// The fiscal profile lives INSIDE the `Tenant` document: it is read and written by the `_id` from
// the token (same pattern as `updateAjustesTenant`), never by an id that comes from the client.

/** `900123456-7` or `900.123.456` → plain number plus the check digit when it came attached. */
function splitNit(nit: string | undefined): { number: string; checkDigit: string | null } {
  if (!nit) return { number: '', checkDigit: null };
  const withDigit = /^([\d.\s]+)-(\d)$/.exec(nit.trim());
  if (withDigit) return { number: (withDigit[1] ?? '').replace(/\D/g, ''), checkDigit: withDigit[2] ?? null };
  return { number: nit.replace(/\D/g, ''), checkDigit: null };
}

export function isProfileComplete(p: IFiscalData | null): boolean {
  if (!p) return false;
  const filled = [
    p.documentNumber,
    p.legalName,
    p.billingEmail,
    p.phone,
    p.address,
    p.state,
    p.city,
  ].every((v) => typeof v === 'string' && v.trim().length > 0);
  if (!filled || p.taxResponsibilities.length === 0) return false;
  if (p.documentType === 'NIT') return p.checkDigit !== null && isCheckDigitValid(p.documentNumber, p.checkDigit);
  return p.checkDigit === null;
}

async function readTenant(tenantId: string): Promise<ITenantDocument> {
  const tenant = await Tenant.findById(tenantId).select('nit fiscalProfile').lean<ITenantDocument>();
  if (!tenant) throw new AppError('Empresa no encontrada.', 404);
  return tenant;
}

function toFiscalData(p: IFiscalProfile): IFiscalData {
  return {
    documentType: p.documentType,
    documentNumber: p.documentNumber,
    checkDigit: p.checkDigit ?? null,
    legalName: p.legalName,
    billingEmail: p.billingEmail,
    phone: p.phone,
    address: p.address,
    state: p.state,
    city: p.city,
    taxResponsibilities: [...p.taxResponsibilities],
  };
}

/** Returns the saved profile, or one prefilled from `tenant.nit` (not persisted). */
export async function getFiscalProfile(tenantId: string): Promise<IFiscalProfileState> {
  const tenant = await readTenant(tenantId);
  if (tenant.fiscalProfile) {
    return {
      profile: toFiscalProfileResponse(tenant.fiscalProfile),
      complete: isProfileComplete(toFiscalData(tenant.fiscalProfile)),
    };
  }
  const { number, checkDigit } = splitNit(tenant.nit);
  return {
    profile: toFiscalProfileResponse({
      documentType: 'NIT',
      documentNumber: number,
      checkDigit,
      legalName: '',
      billingEmail: '',
      phone: '',
      address: '',
      state: '',
      city: '',
      taxResponsibilities: ['R-99-PN'],
      updatedAt: null,
    }),
    complete: false,
  };
}

/** Saved and complete profile, or `null`. `createAttempt` uses it to freeze the snapshot. */
export async function getFiscalSnapshot(tenantId: string): Promise<IFiscalData | null> {
  const tenant = await readTenant(tenantId);
  if (!tenant.fiscalProfile) return null;
  const snapshot = toFiscalData(tenant.fiscalProfile);
  return isProfileComplete(snapshot) ? snapshot : null;
}

export async function saveFiscalProfile(
  tenantId: string,
  dto: SaveFiscalProfileDTO,
): Promise<IFiscalProfileState> {
  const profile: IFiscalProfile = { ...dto, updatedAt: new Date() };
  const set: Record<string, unknown> = { fiscalProfile: profile };
  // With a NIT, the tenant NIT follows the profile one: a single source of truth for the company.
  if (dto.documentType === 'NIT') set['nit'] = dto.documentNumber;

  const tenant = await Tenant.findByIdAndUpdate(
    tenantId,
    { $set: set },
    { new: true, runValidators: true },
  )
    .select('fiscalProfile')
    .lean<ITenantDocument>();
  if (!tenant || !tenant.fiscalProfile) throw new AppError('Empresa no encontrada.', 404);
  return {
    profile: toFiscalProfileResponse(tenant.fiscalProfile),
    complete: isProfileComplete(toFiscalData(tenant.fiscalProfile)),
  };
}
