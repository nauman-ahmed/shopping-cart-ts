import { z } from 'zod';
import { OrderStatusSchema } from '../../ordering/ui/order.schemas';

export const PayRequest = z.object({
  succeed: z.boolean().default(true).describe('Fake payment provider: false simulates a declined payment'),
});

export const PaymentResponse = z.strictObject({
  orderId: z.number().int(),
  paymentStatus: z.enum(['SUCCEEDED', 'FAILED']),
  orderStatus: OrderStatusSchema,
});
