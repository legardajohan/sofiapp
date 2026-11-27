import { describe, it, expect } from 'vitest';
import { calcularDvNit, esDvValido } from './nit-dv.js';

// NITs públicos con su DV oficial.
const VECTORES: ReadonlyArray<[string, string]> = [
  ['800197268', '4'], // DIAN
  ['890903938', '8'], // Bancolombia
  ['860002964', '4'], // Banco de Bogotá
  ['899999068', '1'], // Ecopetrol
];

describe('nit-dv', () => {
  it.each(VECTORES)('NIT %s → DV %s', (nit, dv) => {
    expect(calcularDvNit(nit)).toBe(dv);
    expect(esDvValido(nit, dv)).toBe(true);
  });

  it('rechaza un DV incorrecto', () => {
    expect(esDvValido('800197268', '5')).toBe(false);
  });

  it('rechaza entradas no numéricas', () => {
    expect(esDvValido('80019726X', '4')).toBe(false);
    expect(esDvValido('800197268', 'x')).toBe(false);
    expect(() => calcularDvNit('abc')).toThrow();
  });
});
