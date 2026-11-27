import { Tenant } from '../tenant/tenant.model.js';
import type { IPerfilFiscal, ITenantDocument } from '../tenant/tenant.types.js';
import { AppError } from '../../utils/AppError.js';
import { esDvValido } from '../../utils/nit-dv.js';
import { aPerfilFiscalResponse } from './billing.mappers.js';
import type {
  GuardarPerfilFiscalDTO,
  IDatosFiscales,
  IPerfilFiscalEstado,
} from './billing.types.js';

// El perfil fiscal vive DENTRO del documento `Tenant`: se lee y escribe por el `_id` del token
// (mismo patrón que `updateAjustesTenant`), nunca por un id que llegue del cliente.

/** `900123456-7` o `900.123.456` → número sin puntos y DV si venía pegado. */
function partirNit(nit: string | undefined): { numero: string; dv: string | null } {
  if (!nit) return { numero: '', dv: null };
  const conDv = /^([\d.\s]+)-(\d)$/.exec(nit.trim());
  if (conDv) return { numero: (conDv[1] ?? '').replace(/\D/g, ''), dv: conDv[2] ?? null };
  return { numero: nit.replace(/\D/g, ''), dv: null };
}

export function perfilCompleto(p: IDatosFiscales | null): boolean {
  if (!p) return false;
  const llenos = [
    p.numeroDocumento,
    p.razonSocial,
    p.correoFacturacion,
    p.telefono,
    p.direccion,
    p.departamento,
    p.municipio,
  ].every((v) => typeof v === 'string' && v.trim().length > 0);
  if (!llenos || p.responsabilidadesFiscales.length === 0) return false;
  if (p.tipoDocumento === 'NIT') return p.dv !== null && esDvValido(p.numeroDocumento, p.dv);
  return p.dv === null;
}

async function leerTenant(tenantId: string): Promise<ITenantDocument> {
  const tenant = await Tenant.findById(tenantId).select('nit perfilFiscal').lean<ITenantDocument>();
  if (!tenant) throw new AppError('Empresa no encontrada.', 404);
  return tenant;
}

function aDatosFiscales(p: IPerfilFiscal): IDatosFiscales {
  return {
    tipoDocumento: p.tipoDocumento,
    numeroDocumento: p.numeroDocumento,
    dv: p.dv ?? null,
    razonSocial: p.razonSocial,
    correoFacturacion: p.correoFacturacion,
    telefono: p.telefono,
    direccion: p.direccion,
    departamento: p.departamento,
    municipio: p.municipio,
    responsabilidadesFiscales: [...p.responsabilidadesFiscales],
  };
}

/** Devuelve el perfil guardado, o uno precargado desde `tenant.nit` (sin persistirlo). */
export async function obtenerPerfilFiscal(tenantId: string): Promise<IPerfilFiscalEstado> {
  const tenant = await leerTenant(tenantId);
  if (tenant.perfilFiscal) {
    return {
      perfil: aPerfilFiscalResponse(tenant.perfilFiscal),
      completo: perfilCompleto(aDatosFiscales(tenant.perfilFiscal)),
    };
  }
  const { numero, dv } = partirNit(tenant.nit);
  return {
    perfil: aPerfilFiscalResponse({
      tipoDocumento: 'NIT',
      numeroDocumento: numero,
      dv,
      razonSocial: '',
      correoFacturacion: '',
      telefono: '',
      direccion: '',
      departamento: '',
      municipio: '',
      responsabilidadesFiscales: ['R-99-PN'],
      actualizadoEn: null,
    }),
    completo: false,
  };
}

/** Perfil guardado y completo, o `null`. Lo usa `crearIntento` para congelar el snapshot. */
export async function obtenerSnapshotFiscal(tenantId: string): Promise<IDatosFiscales | null> {
  const tenant = await leerTenant(tenantId);
  if (!tenant.perfilFiscal) return null;
  const snapshot = aDatosFiscales(tenant.perfilFiscal);
  return perfilCompleto(snapshot) ? snapshot : null;
}

export async function guardarPerfilFiscal(
  tenantId: string,
  dto: GuardarPerfilFiscalDTO,
): Promise<IPerfilFiscalEstado> {
  const perfil: IPerfilFiscal = { ...dto, actualizadoEn: new Date() };
  const set: Record<string, unknown> = { perfilFiscal: perfil };
  // Con NIT, el NIT del tenant sigue al del perfil: una sola verdad para la empresa.
  if (dto.tipoDocumento === 'NIT') set['nit'] = dto.numeroDocumento;

  const tenant = await Tenant.findByIdAndUpdate(
    tenantId,
    { $set: set },
    { new: true, runValidators: true },
  )
    .select('perfilFiscal')
    .lean<ITenantDocument>();
  if (!tenant || !tenant.perfilFiscal) throw new AppError('Empresa no encontrada.', 404);
  return {
    perfil: aPerfilFiscalResponse(tenant.perfilFiscal),
    completo: perfilCompleto(aDatosFiscales(tenant.perfilFiscal)),
  };
}
