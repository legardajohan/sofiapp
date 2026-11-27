import jwt from 'jsonwebtoken';
import { Types } from 'mongoose';
import { Plan } from '../plan/plan.model.js';
import { Tenant } from '../tenant/tenant.model.js';
import { crearUsuario } from '../users/user.test-helpers.js';
import { getPaymentProvider } from '../../integrations/payments/payment-provider.factory.js';
import type { StubPaymentProvider } from '../../integrations/payments/stub-payment.provider.js';
import type { TransaccionProveedor } from '../../integrations/payments/payment-provider.interface.js';
import { env } from '../../config/env.js';
import { calcularDvNit } from '../../utils/nit-dv.js';
import type { GuardarPerfilFiscalDTO, IAceptacionesDTO } from './billing.types.js';

// Utilidades de los tests de HU-BILL-02. No es un test.

export const SECRET = 'aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa';
export const CSRF = 'test-csrf-token';

export const PLAN_LIMITES = {
  usuarios: 3,
  administradores: 3,
  mensajesMes: 1000,
  leads: 500,
  campanasMes: 2,
};

export function tokenDe(userId: string, tenantId: string): string {
  return jwt.sign(
    {
      sub: userId,
      tenantId,
      email: 'a@a.com',
      nombre: 'A',
      rol: 'admin',
      rolEmpresa: 'administrador',
      activo: true,
    },
    SECRET,
    { expiresIn: '1h' },
  );
}

export const cookie = (t: string): Record<string, string | string[]> => ({
  Cookie: [`token=${t}`, `csrfToken=${CSRF}`],
  'X-CSRF-Token': CSRF,
});

export interface TenantConPrincipal {
  tenantId: string;
  principalId: string;
  token: string;
}

export async function crearTenantConPrincipal(
  estado: 'activo' | 'prueba' | 'suspendido' = 'activo',
  nit?: string,
): Promise<TenantConPrincipal> {
  const id = new Types.ObjectId();
  await Tenant.collection.insertOne({
    _id: id,
    nombre: `Empresa-${id.toHexString()}`,
    slug: `e-${id.toHexString()}`,
    contacto: { email: 'c@c.com', telefono: '3000000000' },
    estado,
    ...(nit ? { nit } : {}),
  });
  const tenantId = id.toHexString();
  const principal = await crearUsuario(tenantId, { esPrincipal: true });
  return { tenantId, principalId: principal.id, token: tokenDe(principal.id, tenantId) };
}

export function perfilValido(overrides: Partial<GuardarPerfilFiscalDTO> = {}): GuardarPerfilFiscalDTO {
  return {
    tipoDocumento: 'NIT',
    numeroDocumento: '900123456',
    dv: calcularDvNit('900123456'),
    razonSocial: 'Empresa de Prueba SAS',
    correoFacturacion: 'facturacion@empresa.co',
    telefono: '3001234567',
    direccion: 'Calle 1 # 2-3',
    departamento: 'Antioquia',
    municipio: 'Medellín',
    responsabilidadesFiscales: ['R-99-PN'],
    ...overrides,
  };
}

export async function crearPlanPagable(
  nombre = `Plan-${new Types.ObjectId().toHexString()}`,
  precios: Record<string, string> = { mensual: '119000', trimestral: '321300' },
): Promise<string> {
  const plan = await Plan.create({
    nombre,
    limites: PLAN_LIMITES,
    precio: 30,
    costoEstimado: 12,
    precios,
    activo: true,
  });
  return plan._id.toString();
}

export function stub(): StubPaymentProvider {
  return getPaymentProvider() as StubPaymentProvider;
}

/** Aceptaciones iguales a las vigentes (tokens del stub + versiones del entorno). */
export async function aceptacionesVigentes(): Promise<IAceptacionesDTO> {
  const t = await stub().obtenerTokensAceptacion();
  return {
    tokenAceptacionWompi: t.aceptacion.token,
    tokenDatosPersonalesWompi: t.datosPersonales.token,
    versionTerminosSofi: env.LEGAL_VERSION_TERMINOS,
    versionPoliticaDatos: env.LEGAL_VERSION_POLITICA,
  };
}

export function transaccion(
  reference: string,
  amountInCents: number,
  estado: TransaccionProveedor['estado'],
  estadoProveedor: string,
  id = `tx-${new Types.ObjectId().toHexString()}`,
): TransaccionProveedor {
  return {
    id,
    reference,
    estado,
    estadoProveedor,
    amountInCents,
    currency: 'COP',
    metodo: 'CARD',
    detalle: null,
  };
}
