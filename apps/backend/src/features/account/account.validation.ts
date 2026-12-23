import { z } from 'zod';
import { aiConsentBodySchema } from '@sofiapp/shared/account';

// MOB-05: the body lives in `@sofiapp/shared/account` so the app shares it. User and tenant come from
// the token, never from here (rule 2).
const empty = z.object({});

export const acceptAiConsentSchema = z.object({ body: aiConsentBodySchema, params: empty, query: empty });

/** Endpoints without input: nothing in body, params or query. */
export const noInputSchema = z.object({ body: empty.strict(), params: empty, query: empty });
