import { env } from '../../config/env.js';
import { getPaymentProvider } from '../../integrations/payments/payment-provider.factory.js';
import type { TokensAceptacion } from '../../integrations/payments/payment-provider.interface.js';
import { AppError } from '../../utils/AppError.js';
import type { IAcceptancesDTO, ITerms } from './billing.types.js';

const TOKEN_TTL_MS = 10 * 60_000;

export const TERMS_CHANGED_MESSAGE = 'Los términos cambiaron; acéptalos de nuevo';

let cache: { tokens: TokensAceptacion; until: number } | null = null;

/** Tests only. */
export function resetTokenCacheForTests(): void {
  cache = null;
}

/** Current Wompi acceptance tokens (`GET /merchants/info`), cached for 10 minutes per process. */
async function currentTokens(): Promise<TokensAceptacion> {
  const now = Date.now();
  if (cache && cache.until > now) return cache.tokens;
  const tokens = await getPaymentProvider().obtenerTokensAceptacion();
  cache = { tokens, until: now + TOKEN_TTL_MS };
  return tokens;
}

export async function getTerms(): Promise<ITerms> {
  const wompi = await currentTokens();
  return {
    wompi,
    sofiapp: [
      { type: 'terms', title: 'Términos y Condiciones', url: env.LEGAL_TERMS_URL, version: env.LEGAL_TERMS_VERSION },
      { type: 'privacy', title: 'Política de Privacidad', url: env.LEGAL_PRIVACY_URL, version: env.LEGAL_POLICY_VERSION },
      {
        type: 'data-policy',
        title: 'Política de Tratamiento de Datos',
        url: env.LEGAL_DATA_POLICY_URL,
        version: env.LEGAL_POLICY_VERSION,
      },
    ],
  };
}

function matchesTokens(a: IAcceptancesDTO, t: TokensAceptacion): boolean {
  return (
    a.wompiAcceptanceToken === t.aceptacion.token && a.wompiPersonalDataToken === t.datosPersonales.token
  );
}

/** 409 unless what was accepted is EXACTLY what is current (own versions and Wompi tokens). */
export async function validateAcceptances(a: IAcceptancesDTO): Promise<void> {
  if (a.sofiTermsVersion !== env.LEGAL_TERMS_VERSION || a.dataPolicyVersion !== env.LEGAL_POLICY_VERSION) {
    throw new AppError(TERMS_CHANGED_MESSAGE, 409);
  }
  if (matchesTokens(a, await currentTokens())) return;
  // Wompi tokens rotate: refresh the cache once before rejecting.
  cache = null;
  if (!matchesTokens(a, await currentTokens())) {
    throw new AppError(TERMS_CHANGED_MESSAGE, 409);
  }
}
