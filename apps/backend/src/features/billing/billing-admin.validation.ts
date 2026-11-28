import { z } from 'zod';

// Las rutas del panel no reciben entrada: se rechaza cualquier body o query inesperado.
export const sinEntradaSchema = z.object({
  body: z.object({}).strict(),
  query: z.object({}).strict(),
});
