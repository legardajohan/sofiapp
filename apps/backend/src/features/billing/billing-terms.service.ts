import { env } from '../../config/env.js';
import { AppError } from '../../utils/AppError.js';
import type { IAcceptancesDTO, ITerms } from './billing.types.js';

export const TERMS_CHANGED_MESSAGE = 'Los términos cambiaron; acéptalos de nuevo';

/** SofiApp legal documents only; no provider call (ADR 0024 §6). */
export function getTerms(): ITerms {
  return {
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

/** 409 unless both versions are the current ones. */
export function validateAcceptances(a: IAcceptancesDTO): void {
  if (a.sofiTermsVersion !== env.LEGAL_TERMS_VERSION || a.dataPolicyVersion !== env.LEGAL_POLICY_VERSION) {
    throw new AppError(TERMS_CHANGED_MESSAGE, 409);
  }
}
