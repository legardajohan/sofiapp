import { z } from 'zod';
import { PERIODOS_COBRO } from '@sofiapp/shared';
import { objectIdSchema } from '../../utils/validation.js';
import { esZonaHorariaValida } from '../../utils/zona-horaria.util.js';

/**
 * Cotas del límite de notas de voz que puede fijar el superadmin (HU-OMNI-07). Viven aquí y no en
 * `tenant.types.ts` porque este archivo ya es importado por los tipos: al revés sería un ciclo.
 */
export const NOTAS_DE_VOZ_COTAS = {
  minDuracionSegundos: 5,
  maxDuracionSegundos: 900,
  minBytes: 100 * 1024,
  maxBytes: 16 * 1024 * 1024,
} as const;

export const listTenantsSchema = z.object({
  query: z.object({
    search: z.string().optional(),
    page: z.coerce.number().min(1).default(1),
    limit: z.coerce.number().min(1).max(100).default(20),
  }),
});

const planSelectionSchema = z
  .object({ planId: objectIdSchema, period: z.enum(PERIODOS_COBRO) })
  .strict();

export const createTenantSchema = z.object({
  body: z
    .object({
    nombre: z.string().min(2).max(100),
    slug: z
      .string()
      .min(2)
      .max(60)
      .regex(/^[a-z0-9-]+$/, 'El slug solo puede contener letras minúsculas, números y guiones'),
    nit: z.string().optional(),
    contacto: z.object({
      email: z.string().email(),
      telefono: z.string().min(7),
    }),
    // HU-SAAS-05 (D6): creating with a plan = activating it, so the period is mandatory.
    plan: planSelectionSchema.optional(),
    adminUser: z
      .object({
        nombre: z.string().min(2),
        email: z.string().email(),
        password: z.string().min(8),
      })
      .optional(),
    })
    // A stray top-level planId is a 400, never silently dropped.
    .strict(),
});

export const updateTenantSchema = z.object({
  params: z.object({ id: objectIdSchema }),
  body: z.object({
    nombre: z.string().min(2).max(100).optional(),
    nit: z.string().optional(),
    contacto: z
      .object({
        email: z.string().email().optional(),
        telefono: z.string().min(7).optional(),
      })
      .optional(),
    // HU-OMNI-07 — límite de las notas de voz de la empresa.
    notasDeVoz: z
      .object({
        maxDuracionSegundos: z
          .number()
          .int()
          .min(NOTAS_DE_VOZ_COTAS.minDuracionSegundos)
          .max(NOTAS_DE_VOZ_COTAS.maxDuracionSegundos),
        maxBytes: z
          .number()
          .int()
          .min(NOTAS_DE_VOZ_COTAS.minBytes)
          .max(NOTAS_DE_VOZ_COTAS.maxBytes),
      })
      .partial()
      .optional(),
  })
    // HU-BILL-03: the plan changes only through PATCH /:id/plan; an unknown key is a 400.
    .strict(),
});

export const updateTenantStatusSchema = z.object({
  params: z.object({ id: objectIdSchema }),
  body: z.object({
    estado: z.enum(['activo', 'suspendido']),
  }),
});

// HU-SAAS-02 — asignación de plan y consulta de uso
export const assignPlanSchema = z.object({
  params: z.object({ id: objectIdSchema }),
  body: z.object({ planId: objectIdSchema, period: z.enum(PERIODOS_COBRO) }).strict(),
});

// HU-SAAS-05 «Cambiar plan»: only the plan travels; a `period` key is a 400.
export const changePlanSchema = z.object({
  params: z.object({ id: objectIdSchema }),
  body: z.object({ planId: objectIdSchema }).strict(),
});

export const tenantIdParamSchema = z.object({
  params: z.object({ id: objectIdSchema }),
});

// AUTH-05: el superadmin restablece la contraseña del usuario principal de la empresa.
export const resetPrincipalPasswordSchema = z.object({
  body: z
    .object({
      password: z.string().min(8, 'La contraseña debe tener al menos 8 caracteres.').max(128),
    })
    .strict(),
  params: z.object({ id: objectIdSchema }),
  query: z.object({}),
});

// HU-FLOW-02 — recordatorio de inactividad. Expuesto en `GET/PUT /api/flows/reminder`: el
// `admin` configura el de SU PROPIO tenant, sin `params.id` — el `tenantId` nace del token.
const empty = z.object({});

export const getReminderSchema = z.object({ body: empty, params: empty, query: empty });

export const updateReminderSchema = z.object({
  params: empty,
  query: empty,
  body: z.object({
    activo: z.boolean(),
    // 15 min: menos no da margen al barrido periódico. 1440 min (24 h): más no tiene sentido
    // contra una ventana de servicio que dura exactamente eso.
    antelacionMinutos: z.number().int().min(15).max(1440),
    texto: z.string().trim().max(4096),
    templateId: objectIdSchema.optional(),
  }),
});

// ─── Ajustes del propio tenant (HU-MARK-07) ─────────────────────────────────────

export const getAjustesTenantSchema = z.object({ body: empty, params: empty, query: empty });

export const updateAjustesTenantSchema = z.object({
  params: empty,
  query: empty,
  body: z
    .object({
      zonaHoraria: z
        .string()
        .trim()
        .min(1)
        .max(64)
        .refine(esZonaHorariaValida, { message: 'Zona horaria inválida: usa un nombre IANA, p. ej. America/Bogota.' }),
    })
    .strict(),
});
