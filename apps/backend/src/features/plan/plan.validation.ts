import { z } from 'zod';
import { objectIdSchema } from '../../utils/validation.js';
import { PERFILES_BASE } from '../admin-profile/admin-profile.constants.js';
import { Decimal } from 'decimal.js';
import { MIN_PLAN_PRICE_COP } from '@sofiapp/shared';

// Cada perfil permitido debe pertenecer al catálogo BASE global. Las etiquetas propias del tenant
// no se validan aquí (viven en admin_profiles, tenant-scoped).
export const ADMINISTRADORES_SUPERAN_USUARIOS =
  'Los administradores no pueden superar a los usuarios del plan.';

const perfilesPermitidosSchema = z.array(z.enum(PERFILES_BASE));

// ADR 0005 §4: el dinero viaja como string decimal, nunca como número JSON. Mayor que 0.
const FORMATO_MONTO = /^\d+(\.\d{1,2})?$/;
const montoCop = z
  .string()
  .regex(FORMATO_MONTO, 'Monto inválido: usa un decimal como "119000" o "119000.50".')
  // En Zod 4 los checks no se cortan entre sí: sin la guarda, `new Decimal('abc')` lanzaría (500).
  .refine((v) => FORMATO_MONTO.test(v) && new Decimal(v).gt(0), 'El precio debe ser mayor que 0.')
  // HU-SAAS-06: floor per period, so a USD price never reaches Wompi.
  .refine((v) => !FORMATO_MONTO.test(v) || new Decimal(v).gte(MIN_PLAN_PRICE_COP), {
    message: `El precio mínimo por periodo es $${MIN_PLAN_PRICE_COP.toLocaleString('es-CO')} COP (IVA incluido).`,
  });

const preciosCreateSchema = z
  .object({
    mensual: montoCop.optional(),
    trimestral: montoCop.optional(),
    semestral: montoCop.optional(),
    anual: montoCop.optional(),
  })
  .strict();

// En update, `null` borra el precio de ese periodo.
const preciosUpdateSchema = z
  .object({
    mensual: montoCop.nullable().optional(),
    trimestral: montoCop.nullable().optional(),
    semestral: montoCop.nullable().optional(),
    anual: montoCop.nullable().optional(),
  })
  .strict();

const limitesSchema = z.object({
  usuarios: z.coerce.number().int().min(0),
  // administradores: obligatorio, entero, ≥ 1. Sin `.max` fijo: el tope es global y dinámico
  // (`PlatformSettings.maxAdministradoresPorPlan`), verificado en el service.
  administradores: z.coerce.number().int().min(1),
  mensajesMes: z.coerce.number().int().min(0),
  leads: z.coerce.number().int().min(0),
  campanasMes: z.coerce.number().int().min(0),
});

// ADR 0024 §1: integer level >= 1. `featured` is a strict boolean (no "true" coercion).
const tierSchema = z.coerce.number().int().min(1);

export const listPlansSchema = z.object({
  query: z.object({
    // 'true' | 'false' → boolean (z.coerce.boolean trata "false" como true; evitamos esa trampa)
    activo: z
      .enum(['true', 'false'])
      .transform((v) => v === 'true')
      .optional(),
  }),
});

export const createPlanSchema = z.object({
  body: z.object({
    nombre: z.string().min(2).max(60),
    descripcion: z.string().max(500).optional(),
    limites: limitesSchema,
    perfilesPermitidos: perfilesPermitidosSchema.optional(),
    precio: z.coerce.number().min(0),
    precios: preciosCreateSchema.optional(),
    costoEstimado: z.coerce.number().min(0).optional(),
    activo: z.boolean().optional(),
    tier: tierSchema,
    featured: z.boolean().optional(),
  })
    // AUTH-05: los administradores son un subconjunto de los usuarios del plan.
    .refine((b) => b.limites.administradores <= b.limites.usuarios, {
      message: ADMINISTRADORES_SUPERAN_USUARIOS,
      path: ['limites', 'administradores'],
    }),
});

export const planIdParamSchema = z.object({
  params: z.object({ id: objectIdSchema }),
});

export const updatePlanSchema = z.object({
  params: z.object({ id: objectIdSchema }),
  body: z.object({
    nombre: z.string().min(2).max(60).optional(),
    descripcion: z.string().max(500).optional(),
    limites: limitesSchema.partial().optional(),
    perfilesPermitidos: perfilesPermitidosSchema.optional(),
    precio: z.coerce.number().min(0).optional(),
    precios: preciosUpdateSchema.optional(),
    costoEstimado: z.coerce.number().min(0).optional(),
    activo: z.boolean().optional(),
    tier: tierSchema.optional(),
    featured: z.boolean().optional(),
  }),
});
