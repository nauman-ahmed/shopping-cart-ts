import { Body, Controller, Delete, Get, HttpCode, Inject, Param, Patch, Post, Res, UseGuards } from '@nestjs/common';
import { Response } from 'express';
import { z } from 'zod';
import { CurrentCustomer, CustomerGuard } from '../../http/current-customer';
import { euros, IdParam, ZodBody } from '../../http/pipes';
import { CustomerId, ProductId } from '../../shared/domain/integer-id';
import { Quantity } from '../../shared/domain/quantity';
import { CartService } from '../application/cart-service';
import { cartTotals, CartItemView, CartQuery, lineTotal } from '../application/ports';
import { CartItemId } from '../domain/cart-ids';
import { SqlCartQuery } from '../infrastructure/pg-cart';

const AddItem = z.object({ productId: z.number().int().positive(), quantity: z.number().int() });
const ChangeQuantity = z.object({ quantity: z.number().int() });

@Controller('cart')
@UseGuards(CustomerGuard)
export class CartController {
  constructor(
    private readonly commands: CartService,
    @Inject(SqlCartQuery) private readonly queries: CartQuery,
  ) {}

  @Get()
  async show(@CurrentCustomer() customer: CustomerId) {
    await this.commands.openCart(customer);
    const cart = await this.queries.activeCartOf(customer);
    if (!cart) throw new Error('Cart was just opened');
    const totals = cartTotals(cart);
    return {
      cartId: cart.cartId,
      items: cart.items.map(CartController.item),
      subtotal: euros(totals.subtotal),
      shipping: euros(totals.shipping),
      total: euros(totals.total),
      currency: 'EUR',
    };
  }

  @Post('items')
  async addItem(
    @CurrentCustomer() customer: CustomerId,
    @Body(new ZodBody(AddItem)) body: z.infer<typeof AddItem>,
    @Res({ passthrough: true }) res: Response,
  ) {
    const { itemId, created } = await this.commands.addItem(customer, new ProductId(body.productId), new Quantity(body.quantity));
    res.status(created ? 201 : 200);
    return this.itemResponse(customer, itemId.value);
  }

  @Patch('items/:id')
  async changeQuantity(
    @CurrentCustomer() customer: CustomerId,
    @Param('id', IdParam) id: number,
    @Body(new ZodBody(ChangeQuantity)) body: z.infer<typeof ChangeQuantity>,
  ) {
    await this.commands.changeQuantity(customer, new CartItemId(id), new Quantity(body.quantity));
    return this.itemResponse(customer, id);
  }

  @Delete('items/:id')
  @HttpCode(204)
  async removeItem(@CurrentCustomer() customer: CustomerId, @Param('id', IdParam) id: number): Promise<void> {
    await this.commands.removeItem(customer, new CartItemId(id));
  }

  @Delete('items')
  @HttpCode(204)
  async clear(@CurrentCustomer() customer: CustomerId): Promise<void> {
    await this.commands.clear(customer);
  }

  private async itemResponse(customer: CustomerId, itemId: number) {
    const item = await this.queries.itemOf(customer, itemId);
    if (!item) throw new Error(`Item ${itemId} was just saved`);
    return { ...CartController.item(item), currency: 'EUR' };
  }

  private static item(item: CartItemView) {
    return {
      id: item.id,
      productId: item.productId,
      productName: item.productName,
      quantity: item.quantity,
      unitPrice: euros(item.unitPrice),
      subtotal: euros(lineTotal(item)),
    };
  }
}
