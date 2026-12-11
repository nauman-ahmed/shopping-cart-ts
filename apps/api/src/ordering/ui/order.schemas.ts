import { z } from 'zod';

export const OrderStatusSchema = z.enum(['PENDING_PAYMENT', 'CONFIRMED', 'CANCELLED']);

export const PlacedOrderResponse = z.strictObject({
  orderId: z.number().int(),
  status: OrderStatusSchema,
  total: z.number(),
  currency: z.literal('EUR'),
});

export const OrderListResponse = z.strictObject({
  data: z.array(
    z.strictObject({ id: z.number().int(), total: z.number(), status: OrderStatusSchema, createdAt: z.string().describe('ISO 8601') }),
  ),
});

export const OrderDetailResponse = z.strictObject({
  id: z.number().int(),
  status: OrderStatusSchema,
  items: z.array(
    z.strictObject({
      productId: z.number().int(),
      productName: z.string().describe('Snapshot at purchase time'),
      unitPrice: z.number().describe('Snapshot at purchase time, in euros'),
      quantity: z.number().int(),
    }),
  ),
  subtotal: z.number(),
  shipping: z.number(),
  total: z.number(),
  currency: z.literal('EUR'),
  createdAt: z.string(),
});
