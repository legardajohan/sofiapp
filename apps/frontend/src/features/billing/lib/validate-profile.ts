import type { FiscalProfileForm } from '../types/index.js';

export type ProfileErrors = Partial<Record<keyof FiscalProfileForm, string>>;

const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;

/**
 * Inline validation; the backend repeats every rule and is the one that decides. The NIT check digit
 * is computed by the form (never typed), so it is not a user-facing error here.
 */
export function validateProfile(f: FiscalProfileForm): ProfileErrors {
  const e: ProfileErrors = {};
  const doc = f.documentNumber.trim();
  if (!doc) e.documentNumber = 'Escribe el número de documento';
  else if (f.documentType === 'NIT' && !/^\d{1,15}$/.test(doc)) e.documentNumber = 'El NIT lleva solo dígitos, sin puntos ni DV';
  else if (f.documentType === 'CC' && !/^\d{4,15}$/.test(doc)) e.documentNumber = 'La cédula lleva solo dígitos';
  else if ((f.documentType === 'CE' || f.documentType === 'PP') && !/^[A-Za-z0-9]{4,20}$/.test(doc)) {
    e.documentNumber = 'Usa de 4 a 20 letras o números';
  }
  if (!f.legalName.trim()) e.legalName = 'Escribe la razón social o el nombre';
  if (!f.billingEmail.trim()) e.billingEmail = 'Escribe el correo de facturación';
  else if (!EMAIL.test(f.billingEmail.trim())) e.billingEmail = 'El correo no es válido';
  if (f.phone.trim().length < 7) e.phone = 'Escribe un teléfono de contacto';
  if (!f.address.trim()) e.address = 'Escribe la dirección';
  if (!f.state.trim()) e.state = 'Escribe el departamento';
  if (!f.city.trim()) e.city = 'Escribe el municipio';
  if (f.taxResponsibilities.length === 0) e.taxResponsibilities = 'Elige al menos una responsabilidad';
  return e;
}
