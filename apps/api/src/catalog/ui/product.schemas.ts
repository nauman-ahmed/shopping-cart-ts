import { z } from 'zod';

export const ProductResponse = z.strictObject({
  id: z.number().int(),
  name: z.string(),
  price: z.number().describe('Euros'),
  available: z.number().int().describe('Units that can still be ordered'),
});

export const ProductListResponse = z.array(ProductResponse);
