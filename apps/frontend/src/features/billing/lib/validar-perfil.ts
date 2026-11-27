import type { PerfilFiscalForm } from '../types/index.js';
import { esDvValido } from './nit-dv.js';

export type Errores = Partial<Record<keyof PerfilFiscalForm, string>>;

const CORREO = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;

/** Validación en línea; el backend repite todas estas reglas y es quien decide. */
export function validarPerfil(f: PerfilFiscalForm): Errores {
  const e: Errores = {};
  const doc = f.numeroDocumento.trim();
  if (!doc) e.numeroDocumento = 'Escribe el número de documento';
  else if (f.tipoDocumento === 'NIT' && !/^\d{1,15}$/.test(doc)) e.numeroDocumento = 'El NIT lleva solo dígitos, sin puntos ni DV';
  else if (f.tipoDocumento === 'CC' && !/^\d{4,15}$/.test(doc)) e.numeroDocumento = 'La cédula lleva solo dígitos';
  else if ((f.tipoDocumento === 'CE' || f.tipoDocumento === 'PP') && !/^[A-Za-z0-9]{4,20}$/.test(doc)) {
    e.numeroDocumento = 'Usa de 4 a 20 letras o números';
  }
  if (f.tipoDocumento === 'NIT' && !e.numeroDocumento) {
    if (!f.dv) e.dv = 'Falta el dígito de verificación';
    else if (!esDvValido(doc, f.dv)) e.dv = 'El dígito de verificación no coincide con el NIT';
  }
  if (!f.razonSocial.trim()) e.razonSocial = 'Escribe la razón social o el nombre';
  if (!f.correoFacturacion.trim()) e.correoFacturacion = 'Escribe el correo de facturación';
  else if (!CORREO.test(f.correoFacturacion.trim())) e.correoFacturacion = 'El correo no es válido';
  if (f.telefono.trim().length < 7) e.telefono = 'Escribe un teléfono de contacto';
  if (!f.direccion.trim()) e.direccion = 'Escribe la dirección';
  if (!f.departamento.trim()) e.departamento = 'Escribe el departamento';
  if (!f.municipio.trim()) e.municipio = 'Escribe el municipio';
  if (f.responsabilidadesFiscales.length === 0) e.responsabilidadesFiscales = 'Elige al menos una responsabilidad';
  return e;
}
