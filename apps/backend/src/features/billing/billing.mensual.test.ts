import { describe, it, expect, beforeEach } from 'vitest';
import { Types } from 'mongoose';
import { MESES_POR_PERIODO_COBRO, PERIODOS_COBRO } from '@sofiapp/shared';
import { createScoped } from '../../repositories/base.repository.js';
import { crearTenant } from '../pendiente/pendiente.fixtures.js';
import { asegurarIndicesBilling, dtoPago } from './billing.fixtures.js';
import { crearPagoPendiente } from './payment.service.js';
import { obtenerSuscripcion } from './subscription.service.js';
import { Subscription } from './subscription.model.js';

describe('HU-BILL-01 — periodo mensual (ADR 0023)', () => {
  beforeEach(async () => {
    await asegurarIndicesBilling();
  });

  it('el dominio compartido tiene 4 periodos y mensual = 1 mes', () => {
    expect(PERIODOS_COBRO).toEqual(['mensual', 'trimestral', 'semestral', 'anual']);
    expect(MESES_POR_PERIODO_COBRO.mensual).toBe(1);
  });

  it('un payment con periodo mensual se guarda', async () => {
    const tenant = (await crearTenant('Acme')).toHexString();
    const pago = await crearPagoPendiente(tenant, dtoPago({ periodo: 'mensual' }));
    expect(pago.periodo).toBe('mensual');
  });

  it('una subscription con periodo mensual se guarda', async () => {
    const tenantId = await crearTenant('Acme');
    await createScoped(Subscription, tenantId, {
      estado: 'activa',
      planId: new Types.ObjectId(),
      planVersion: 1,
      periodo: 'mensual',
      origen: 'pago',
    });
    expect((await obtenerSuscripcion(tenantId.toHexString())).periodo).toBe('mensual');
  });
});
