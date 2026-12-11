import { z } from 'zod';

export const AddItemRequest = z.object({
  productId: z.number().int().positive(),
  quantity: z.number().int().describe('Must be at least 1'),
});

export const ChangeQuantityRequest = z.object({ quantity: z.number().int().describe('The new absolute quantity, at least 1') });

const item = {
  id: z.number().int().describe('Cart item id, used in PATCH/DELETE /cart/items/{id}'),
  productId: z.number().int(),
  productName: z.string(),
  quantity: z.number().int(),
  unitPrice: z.number().describe('Current catalog price in euros'),
  subtotal: z.number().describe('unitPrice × quantity, in euros'),
};

export const CartItemResponse = z.strictObject({ ...item, currency: z.literal('EUR') });

export const CartResponse = z.strictObject({
  cartId: z.number().int(),
  items: z.array(z.strictObject(item)),
  subtotal: z.number(),
  shipping: z.number().describe('5 € when the cart has items, otherwise 0'),
  total: z.number(),
  currency: z.literal('EUR'),
});
