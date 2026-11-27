/**
 * Dígito de verificación del NIT (módulo 11, pesos de la DIAN). Misma regla que
 * `apps/backend/src/utils/nit-dv.ts`: aquí solo sirve para avisar en línea; el backend decide.
 */
const PESOS_DIAN = [3, 7, 13, 17, 19, 23, 29, 37, 41, 43, 47, 53, 59, 67, 71] as const;

/** `null` si el NIT no son 1 a 15 dígitos. */
export function calcularDvNit(nit: string): string | null {
  if (!/^\d{1,15}$/.test(nit)) return null;
  let suma = 0;
  for (let i = 0; i < nit.length; i += 1) {
    suma += Number(nit[nit.length - 1 - i]) * (PESOS_DIAN[i] as number);
  }
  const residuo = suma % 11;
  return String(residuo > 1 ? 11 - residuo : residuo);
}

export function esDvValido(nit: string, dv: string): boolean {
  return /^\d$/.test(dv) && calcularDvNit(nit) === dv;
}
