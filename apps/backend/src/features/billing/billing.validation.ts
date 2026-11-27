import { z } from 'zod';
import {
  PERIODOS_COBRO,
  RESPONSABILIDADES_FISCALES,
  TIPOS_DOCUMENTO_FISCAL,
} from '@sofiapp/shared';
import { objectIdSchema } from '../../utils/validation.js';
import { esDvValido } from '../../utils/nit-dv.js';

/** `SOFI-` + 24 caracteres base32 (RFC 4648, sin padding). 120 bits de `randomBytes`. */
export const REFERENCIA_REGEX = /^SOFI-[A-Z2-7]{24}$/;

/** Para `GET /api/billing/intentos/:reference` (HU-BILL-02). */
export const referenceParamSchema = z.object({
  params: z.object({ reference: z.string().regex(REFERENCIA_REGEX) }),
});

/** Rutas GET sin entrada: lo que sobre en query/body se ignora (el `tenantId` nunca sale de ahí). */
export const vacioSchema = z.object({ body: z.object({}), query: z.object({}) });

const texto = (max: number): z.ZodString => z.string().trim().min(1).max(max);

const perfilFiscalBase = z
  .object({
    tipoDocumento: z.enum(TIPOS_DOCUMENTO_FISCAL),
    numeroDocumento: z.string().trim().min(1).max(20),
    dv: z
      .string()
      .regex(/^\d$/, 'El DV es un solo dígito')
      .nullish(),
    razonSocial: texto(200),
    correoFacturacion: z.string().trim().toLowerCase().email().max(200),
    telefono: z.string().trim().min(7).max(20),
    direccion: texto(200),
    departamento: texto(100),
    municipio: texto(100),
    responsabilidadesFiscales: z
      .array(z.enum(RESPONSABILIDADES_FISCALES))
      .min(1, 'Elige al menos una responsabilidad fiscal')
      .max(RESPONSABILIDADES_FISCALES.length),
  })
  .strict();

type PerfilFiscalEntrada = z.infer<typeof perfilFiscalBase>;

/** El DV es obligatorio y válido con NIT; con cualquier otro tipo de documento no se admite. */
function validarDvSegunTipo(b: PerfilFiscalEntrada, ctx: z.RefinementCtx): void {
  const doc = b.numeroDocumento;
  if (b.tipoDocumento === 'NIT') {
    if (!/^\d{1,15}$/.test(doc)) {
      ctx.addIssue({
        code: 'custom',
        path: ['numeroDocumento'],
        message: 'El NIT solo lleva dígitos (sin puntos ni DV)',
      });
      return;
    }
    if (b.dv === null || b.dv === undefined) {
      ctx.addIssue({ code: 'custom', path: ['dv'], message: 'El NIT requiere dígito de verificación' });
    } else if (!esDvValido(doc, b.dv)) {
      ctx.addIssue({ code: 'custom', path: ['dv'], message: 'El dígito de verificación no coincide' });
    }
    return;
  }
  if (b.dv !== null && b.dv !== undefined) {
    ctx.addIssue({ code: 'custom', path: ['dv'], message: 'Solo el NIT lleva dígito de verificación' });
  }
  if (b.tipoDocumento === 'CC' && !/^\d{4,15}$/.test(doc)) {
    ctx.addIssue({ code: 'custom', path: ['numeroDocumento'], message: 'La cédula solo lleva dígitos' });
  }
  if ((b.tipoDocumento === 'CE' || b.tipoDocumento === 'PP') && !/^[A-Za-z0-9]{4,20}$/.test(doc)) {
    ctx.addIssue({
      code: 'custom',
      path: ['numeroDocumento'],
      message: 'El documento es alfanumérico (4 a 20 caracteres)',
    });
  }
}

export const perfilFiscalSchema = z.object({
  body: perfilFiscalBase.superRefine(validarDvSegunTipo).transform((b) => ({
    ...b,
    dv: b.dv ?? null,
    responsabilidadesFiscales: [...new Set(b.responsabilidadesFiscales)],
  })),
});

/** CA 6: el monto jamás viene del cliente; cualquier clave extra (`amountInCents`, `precio`…) → 400. */
export const crearIntentoSchema = z.object({
  body: z
    .object({
      planId: objectIdSchema,
      periodo: z.enum(PERIODOS_COBRO),
      aceptaciones: z
        .object({
          tokenAceptacionWompi: z.string().min(1),
          tokenDatosPersonalesWompi: z.string().min(1),
          versionTerminosSofi: z.string().min(1),
          versionPoliticaDatos: z.string().min(1),
        })
        .strict(),
    })
    .strict(),
});

export const listarPagosSchema = z.object({
  query: z.object({
    page: z.coerce.number().int().min(1).default(1),
    limit: z.coerce.number().int().min(1).max(100).default(20),
  }),
});
