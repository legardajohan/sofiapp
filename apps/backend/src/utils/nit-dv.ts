/**
 * Dígito de verificación (DV) del NIT colombiano, módulo 11 con los pesos de la DIAN (HU-BILL-02).
 * La misma regla vive en `apps/frontend/src/features/billing/lib/nit-dv.ts` para validar en línea;
 * el backend es quien decide.
 */
const PESOS_DIAN = [3, 7, 13, 17, 19, 23, 29, 37, 41, 43, 47, 53, 59, 67, 71] as const;

/** Solo dígitos, 1 a 15. Devuelve el DV (un dígito) o lanza si el NIT no es numérico. */
export function calcularDvNit(nit: string): string {
  if (!/^\d{1,15}$/.test(nit)) throw new Error('El NIT debe tener entre 1 y 15 dígitos');
  let suma = 0;
  for (let i = 0; i < nit.length; i += 1) {
    const digito = Number(nit[nit.length - 1 - i]);
    suma += digito * (PESOS_DIAN[i] as number);
  }
  const residuo = suma % 11;
  return String(residuo > 1 ? 11 - residuo : residuo);
}

export function esDvValido(nit: string, dv: string): boolean {
  if (!/^\d{1,15}$/.test(nit) || !/^\d$/.test(dv)) return false;
  return calcularDvNit(nit) === dv;
}
