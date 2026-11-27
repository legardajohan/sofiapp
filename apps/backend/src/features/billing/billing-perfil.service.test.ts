import { describe, it, expect } from 'vitest';
import { Tenant } from '../tenant/tenant.model.js';
import { crearTenantConPrincipal, perfilValido } from './billing.test-helpers.js';
import { guardarPerfilFiscal, obtenerPerfilFiscal } from './billing-perfil.service.js';
import { perfilFiscalSchema } from './billing.validation.js';

const parsear = (body: unknown) => perfilFiscalSchema.safeParse({ body });

describe('billing-perfil.service — HU-BILL-02', () => {
  it('sin perfil: precarga desde tenant.nit, completo=false y NO persiste', async () => {
    const { tenantId } = await crearTenantConPrincipal('activo', '900123456');
    const r = await obtenerPerfilFiscal(tenantId);
    expect(r.completo).toBe(false);
    expect(r.perfil).toMatchObject({ tipoDocumento: 'NIT', numeroDocumento: '900123456' });
    const doc = await Tenant.collection.findOne({ slug: { $regex: tenantId } });
    expect(doc?.['perfilFiscal']).toBeUndefined();
  });

  it('guardar: persiste, queda completo y sincroniza tenant.nit', async () => {
    const { tenantId } = await crearTenantConPrincipal('activo', '111');
    const r = await guardarPerfilFiscal(tenantId, perfilValido());
    expect(r.completo).toBe(true);
    expect(r.perfil.actualizadoEn).not.toBeNull();
    const t = await Tenant.findById(tenantId).lean();
    expect(t?.nit).toBe('900123456');
    expect((await obtenerPerfilFiscal(tenantId)).perfil.razonSocial).toBe('Empresa de Prueba SAS');
  });

  it('guardar una CC no toca tenant.nit', async () => {
    const { tenantId } = await crearTenantConPrincipal('activo', '900123456');
    await guardarPerfilFiscal(
      tenantId,
      perfilValido({ tipoDocumento: 'CC', numeroDocumento: '1020304050', dv: null }),
    );
    expect((await Tenant.findById(tenantId).lean())?.nit).toBe('900123456');
  });
});

describe('perfilFiscalSchema — validación (CA 2)', () => {
  it('acepta un NIT con DV correcto', () => {
    expect(parsear(perfilValido()).success).toBe(true);
  });

  it('rechaza un NIT sin DV', () => {
    const { dv: _dv, ...sinDv } = perfilValido();
    expect(parsear(sinDv).success).toBe(false);
    expect(parsear({ ...sinDv, dv: null }).success).toBe(false);
  });

  it('rechaza un NIT con DV incorrecto', () => {
    expect(parsear(perfilValido({ dv: '0' })).success).toBe(false);
  });

  it('acepta una CC sin DV y rechaza una CC con DV', () => {
    const cc = perfilValido({ tipoDocumento: 'CC', numeroDocumento: '1020304050', dv: null });
    expect(parsear(cc).success).toBe(true);
    expect(parsear({ ...cc, dv: '3' }).success).toBe(false);
  });

  it('rechaza correo inválido y responsabilidad fuera de la lista', () => {
    expect(parsear(perfilValido({ correoFacturacion: 'no-es-correo' })).success).toBe(false);
    expect(
      parsear({ ...perfilValido(), responsabilidadesFiscales: ['X-1'] }).success,
    ).toBe(false);
    expect(parsear({ ...perfilValido(), responsabilidadesFiscales: [] }).success).toBe(false);
  });

  it('rechaza claves extra (p. ej. tenantId)', () => {
    expect(parsear({ ...perfilValido(), tenantId: '507f1f77bcf86cd799439011' }).success).toBe(false);
  });
});
