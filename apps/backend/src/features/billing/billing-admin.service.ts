import { performance } from 'node:perf_hooks';
import { env } from '../../config/env.js';
import { PREFIJOS_WOMPI } from '../../config/payments-env.js';
import { getPaymentProvider } from '../../integrations/payments/payment-provider.factory.js';
import { AppError } from '../../utils/AppError.js';
import type {
  IEstadoIntegracion,
  IEstadoLlave,
  IResultadoSonda,
  NombreLlave,
} from './billing-admin.types.js';

type Entorno = 'sandbox' | 'production';

const LLAVES: readonly NombreLlave[] = [
  'WOMPI_PUBLIC_KEY',
  'WOMPI_PRIVATE_KEY',
  'WOMPI_EVENTS_SECRET',
  'WOMPI_INTEGRITY_SECRET',
];
/** De las llaves de API se muestran los últimos 4; de los secretos, solo el prefijo. */
const MUESTRA_SUFIJO: ReadonlySet<NombreLlave> = new Set(['WOMPI_PUBLIC_KEY', 'WOMPI_PRIVATE_KEY']);

export function enmascarar(
  nombre: NombreLlave,
  valor: string | undefined,
  entorno: Entorno,
): IEstadoLlave {
  if (!valor) return { nombre, presente: false, formatoValido: false, mascara: null };
  const prefijo = PREFIJOS_WOMPI[entorno][nombre];
  const formatoValido = valor.startsWith(prefijo);
  // Con un prefijo que no corresponde no se asume nada del valor: no se muestra ninguna parte.
  if (!formatoValido) return { nombre, presente: true, formatoValido, mascara: null };
  const sufijo =
    MUESTRA_SUFIJO.has(nombre) && valor.length > prefijo.length + 4 ? valor.slice(-4) : '';
  return { nombre, presente: true, formatoValido, mascara: `${prefijo}…${sufijo}` };
}

export function obtenerEstadoIntegracion(): IEstadoIntegracion {
  const entorno = env.WOMPI_ENV;
  const valores: Record<NombreLlave, string | undefined> = {
    WOMPI_PUBLIC_KEY: env.WOMPI_PUBLIC_KEY,
    WOMPI_PRIVATE_KEY: env.WOMPI_PRIVATE_KEY,
    WOMPI_EVENTS_SECRET: env.WOMPI_EVENTS_SECRET,
    WOMPI_INTEGRITY_SECRET: env.WOMPI_INTEGRITY_SECRET,
  };
  const base = env.API_PUBLIC_URL?.replace(/\/+$/, '');
  return {
    proveedor: env.PAYMENTS_PROVIDER,
    entorno,
    llaves: LLAVES.map((n) => enmascarar(n, valores[n], entorno)),
    urlEventos: base ? `${base}/api/webhooks/wompi` : null,
    redirectUrl: env.WOMPI_REDIRECT_URL ?? null,
  };
}

/**
 * Sonda de conectividad (`GET /merchants/info` vía `obtenerTokensAceptacion`). Devuelve un mensaje
 * FIJO por caso: nunca el cuerpo ni el texto del error de Wompi.
 */
export async function probarConexion(): Promise<IResultadoSonda> {
  const t0 = performance.now();
  const latencia = (): number => Math.round(performance.now() - t0);
  try {
    await getPaymentProvider().obtenerTokensAceptacion();
    return { ok: true, latenciaMs: latencia(), mensaje: 'Conexión correcta' };
  } catch (err) {
    const status = err instanceof AppError ? err.statusCode : 0;
    const mensaje =
      status === 504
        ? 'Wompi no respondió a tiempo'
        : status === 503
          ? 'Wompi rechazó las llaves'
          : 'Wompi no disponible';
    return { ok: false, latenciaMs: latencia(), mensaje };
  }
}
