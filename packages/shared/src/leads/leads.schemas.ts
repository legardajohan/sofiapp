import { z } from 'zod';

// Query schema of the lead list (HU-CRM-03 + MOB-14). The API composes it in its `validation`
// (`z.object({ body, params, query })`); the clients send the same params. No `tenantId`: it comes
// from the token (rule 2).

const objectId = z.string().regex(/^[0-9a-fA-F]{24}$/, 'ID inválido.');

/** Free-text search (MOB-14 D3): name or phone. The API escapes it before querying. */
export const searchTextSchema = z
  .string()
  .trim()
  .min(1, 'La búsqueda no puede estar vacía.')
  .max(80, 'La búsqueda no puede superar los 80 caracteres.');

export const leadListQuerySchema = z
  .object({
    page: z.coerce.number().int().positive().default(1),
    limit: z.coerce.number().int().positive().max(100).default(20),
    q: searchTextSchema.optional(),
    // Stage and traffic light are per-tenant catalogs: Zod only checks the shape, the service
    // checks they exist in THIS tenant.
    estado: z.string().trim().min(1).max(40).optional(),
    // A userId (`Lead.responsableId`).
    asesor: objectId.optional(),
    semaforo: z.string().trim().min(1).max(40).optional(),
    etiqueta: objectId.optional(),
    desde: z.coerce.date({ invalid_type_error: 'Fecha «desde» inválida.' }).optional(),
    hasta: z.coerce.date({ invalid_type_error: 'Fecha «hasta» inválida.' }).optional(),
  })
  .refine((q) => !q.desde || !q.hasta || q.desde <= q.hasta, {
    message: 'El rango está invertido: «desde» no puede ser posterior a «hasta».',
    path: ['desde'],
  });

export type LeadListQuery = z.infer<typeof leadListQuerySchema>;
