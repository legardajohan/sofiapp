import { env } from '../../config/env.js';
import { getPaymentProvider } from '../../integrations/payments/payment-provider.factory.js';
import type { TokensAceptacion } from '../../integrations/payments/payment-provider.interface.js';
import { AppError } from '../../utils/AppError.js';
import type { IAceptacionesDTO, ITerminos } from './billing.types.js';

const TTL_TOKENS_MS = 10 * 60_000;

export const MENSAJE_TERMINOS_CAMBIARON = 'Los términos cambiaron; acéptalos de nuevo';

let cache: { tokens: TokensAceptacion; hasta: number } | null = null;

/** Solo para tests. */
export function resetCacheTokensParaTests(): void {
  cache = null;
}

/** Tokens de Wompi vigentes (`GET /merchants/info`), con caché de 10 minutos por proceso. */
async function tokensVigentes(): Promise<TokensAceptacion> {
  const ahora = Date.now();
  if (cache && cache.hasta > ahora) return cache.tokens;
  const tokens = await getPaymentProvider().obtenerTokensAceptacion();
  cache = { tokens, hasta: ahora + TTL_TOKENS_MS };
  return tokens;
}

export async function obtenerTerminos(): Promise<ITerminos> {
  const wompi = await tokensVigentes();
  return {
    wompi,
    sofiapp: [
      {
        tipo: 'terminos',
        titulo: 'Términos y Condiciones',
        url: env.LEGAL_TERMINOS_URL,
        version: env.LEGAL_VERSION_TERMINOS,
      },
      {
        tipo: 'privacidad',
        titulo: 'Política de Privacidad',
        url: env.LEGAL_PRIVACIDAD_URL,
        version: env.LEGAL_VERSION_POLITICA,
      },
      {
        tipo: 'tratamiento',
        titulo: 'Política de Tratamiento de Datos',
        url: env.LEGAL_TRATAMIENTO_URL,
        version: env.LEGAL_VERSION_POLITICA,
      },
    ],
  };
}

function coincideConTokens(a: IAceptacionesDTO, t: TokensAceptacion): boolean {
  return (
    a.tokenAceptacionWompi === t.aceptacion.token &&
    a.tokenDatosPersonalesWompi === t.datosPersonales.token
  );
}

/** 409 si lo aceptado no es EXACTAMENTE lo vigente (versiones propias y tokens de Wompi). */
export async function validarAceptaciones(a: IAceptacionesDTO): Promise<void> {
  if (
    a.versionTerminosSofi !== env.LEGAL_VERSION_TERMINOS ||
    a.versionPoliticaDatos !== env.LEGAL_VERSION_POLITICA
  ) {
    throw new AppError(MENSAJE_TERMINOS_CAMBIARON, 409);
  }
  if (coincideConTokens(a, await tokensVigentes())) return;
  // Los tokens de Wompi rotan: si el cacheado quedó viejo se refresca una vez antes de rechazar.
  cache = null;
  if (!coincideConTokens(a, await tokensVigentes())) {
    throw new AppError(MENSAJE_TERMINOS_CAMBIARON, 409);
  }
}
