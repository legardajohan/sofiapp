import { describe, it, expect } from 'vitest';
import { ahorroVsMensual, formatPrecioCop, periodosConPrecio } from './pricing.js';
import type { PreciosPlan } from './types/index.js';

const vacio: PreciosPlan = { mensual: null, trimestral: null, semestral: null, anual: null };

describe('ahorroVsMensual (HU-BILL-01)', () => {
  it('compara cada periodo con pagar el mensual los mismos meses', () => {
    const r = ahorroVsMensual({
      mensual: '100000',
      trimestral: '270000', // 300000 → −10 %
      semestral: '540000', // 600000 → −10 %
      anual: '960000', // 1200000 → −20 %
    });
    expect(r).toEqual({ trimestral: 10, semestral: 10, anual: 20 });
  });

  it('sin precio mensual no hay referencia', () => {
    expect(ahorroVsMensual({ ...vacio, anual: '960000' })).toEqual({});
  });

  it('no informa un periodo sin ahorro (igual o más caro) ni uno sin precio', () => {
    const r = ahorroVsMensual({ ...vacio, mensual: '100000', trimestral: '300000', semestral: '700000' });
    expect(r).toEqual({});
  });

  it('usa enteros: no pierde precisión con importes grandes y decimales', () => {
    // 3 × 99999999999.99 = 299999999999.97; con trimestral 269999999999.97 el ahorro es 10 %.
    const r = ahorroVsMensual({ ...vacio, mensual: '99999999999.99', trimestral: '269999999999.97' });
    expect(r).toEqual({ trimestral: 10 });
  });

  it('ignora valores que no son decimales válidos', () => {
    expect(ahorroVsMensual({ ...vacio, mensual: 'abc', trimestral: '1' })).toEqual({});
  });
});

describe('helpers de precios', () => {
  it('periodosConPrecio respeta el orden de presentación', () => {
    expect(periodosConPrecio({ mensual: null, trimestral: '1', semestral: null, anual: '2' })).toEqual([
      'trimestral',
      'anual',
    ]);
  });

  it('formatPrecioCop: "—" si no se ofrece', () => {
    expect(formatPrecioCop(null)).toBe('—');
    expect(formatPrecioCop('119000')).toContain('119.000');
  });
});
