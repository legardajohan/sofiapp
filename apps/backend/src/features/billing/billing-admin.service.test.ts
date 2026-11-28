import { describe, it, expect, vi, afterEach } from 'vitest';
import { env } from '../../config/env.js';
import { getPaymentProvider } from '../../integrations/payments/payment-provider.factory.js';
import { AppError } from '../../utils/AppError.js';
import { enmascarar, obtenerEstadoIntegracion, probarConexion } from './billing-admin.service.js';

describe('HU-BILL-01 — enmascarar', () => {
  it('pública y privada: prefijo + últimos 4', () => {
    expect(enmascarar('WOMPI_PUBLIC_KEY', 'pub_test_AbCdEf1234a1B2', 'sandbox')).toEqual({
      nombre: 'WOMPI_PUBLIC_KEY',
      presente: true,
      formatoValido: true,
      mascara: 'pub_test_…a1B2',
    });
    expect(enmascarar('WOMPI_PRIVATE_KEY', 'prv_prod_zzzzzzzzzz9876', 'production').mascara).toBe(
      'prv_prod_…9876',
    );
  });

  it('secretos: solo el prefijo, jamás el sufijo', () => {
    const e = enmascarar('WOMPI_EVENTS_SECRET', 'test_events_SECRETOLARGOXYZ', 'sandbox');
    expect(e.mascara).toBe('test_events_…');
    expect(JSON.stringify(e)).not.toContain('SECRETOLARGO');
    expect(enmascarar('WOMPI_INTEGRITY_SECRET', 'prod_integrity_abcd1234', 'production').mascara).toBe(
      'prod_integrity_…',
    );
  });

  it('ausente → presente false y sin máscara', () => {
    expect(enmascarar('WOMPI_PUBLIC_KEY', undefined, 'sandbox')).toEqual({
      nombre: 'WOMPI_PUBLIC_KEY',
      presente: false,
      formatoValido: false,
      mascara: null,
    });
  });

  it('prefijos de sandbox en production → formatoValido false y sin mostrar nada del valor', () => {
    const e = enmascarar('WOMPI_PUBLIC_KEY', 'pub_test_AbCdEf1234a1B2', 'production');
    expect(e).toEqual({
      nombre: 'WOMPI_PUBLIC_KEY',
      presente: true,
      formatoValido: false,
      mascara: null,
    });
  });
});

describe('HU-BILL-01 — obtenerEstadoIntegracion', () => {
  afterEach(() => vi.unstubAllEnvs());

  it('arma la URL de eventos desde API_PUBLIC_URL y la deja null si falta', () => {
    const original = env.API_PUBLIC_URL;
    try {
      (env as { API_PUBLIC_URL?: string }).API_PUBLIC_URL = 'https://api.sofiapp.test/';
      expect(obtenerEstadoIntegracion().urlEventos).toBe('https://api.sofiapp.test/api/webhooks/wompi');
      (env as { API_PUBLIC_URL?: string }).API_PUBLIC_URL = undefined;
      expect(obtenerEstadoIntegracion().urlEventos).toBeNull();
    } finally {
      (env as { API_PUBLIC_URL?: string }).API_PUBLIC_URL = original;
    }
  });

  it('devuelve las 4 llaves y el proveedor', () => {
    const e = obtenerEstadoIntegracion();
    expect(e.llaves.map((l) => l.nombre)).toEqual([
      'WOMPI_PUBLIC_KEY',
      'WOMPI_PRIVATE_KEY',
      'WOMPI_EVENTS_SECRET',
      'WOMPI_INTEGRITY_SECRET',
    ]);
    expect(e.proveedor).toBe('stub');
  });
});

describe('HU-BILL-01 — probarConexion', () => {
  afterEach(() => vi.restoreAllMocks());

  it('con el stub → ok', async () => {
    const r = await probarConexion();
    expect(r.ok).toBe(true);
    expect(r.latenciaMs).toBeGreaterThanOrEqual(0);
  });

  it.each([
    [503, 'Wompi rechazó las llaves'],
    [504, 'Wompi no respondió a tiempo'],
    [502, 'Wompi no disponible'],
  ])('AppError %i → mensaje fijo, sin el texto del error', async (status, mensaje) => {
    vi.spyOn(getPaymentProvider(), 'obtenerTokensAceptacion').mockRejectedValue(
      new AppError('CUERPO SECRETO DE WOMPI', status),
    );
    const r = await probarConexion();
    expect(r).toMatchObject({ ok: false, mensaje });
    expect(JSON.stringify(r)).not.toContain('SECRETO');
  });

  it('un error no controlado también devuelve el mensaje genérico', async () => {
    vi.spyOn(getPaymentProvider(), 'obtenerTokensAceptacion').mockRejectedValue(new Error('boom'));
    expect(await probarConexion()).toMatchObject({ ok: false, mensaje: 'Wompi no disponible' });
  });
});
