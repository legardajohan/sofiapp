import { z } from 'zod';

// The revenue panel takes no input: any query or body key is a 400.
export const revenueRequestSchema = z.object({
  body: z.object({}).strict(),
  query: z.object({}).strict(),
});
