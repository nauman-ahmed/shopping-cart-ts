import { Body, Controller, Delete, Get, HttpCode, Inject, Param, Patch, Post, Res, UseGuards } from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { Response } from 'express';
import { z } from 'zod';
import { CurrentCustomer, CustomerGuard } from '../../http/current-customer';
import { Fails, RequestBody, Responds } from '../../http/openapi';
import { euros, IdParam, ZodBody } from '../../http/pipes';
import { CustomerId, ProductId } from '../../shared/domain/integer-id';
import { Quantity } from '../../shared/domain/quantity';
import { CartService } from '../application/cart-service';
import { cartTotals, CartItemView, CartQuery, lineTotal } from '../application/ports';
import { CartItemId } from '../domain/cart-ids';
import { SqlCartQuery } from '../infrastructure/pg-cart';
import { AddItemRequest as AddItem, CartItemResponse, CartResponse, ChangeQuantityRequest as ChangeQuantity } from './cart.schemas';

@ApiTags('Cart')
@ApiBearerAuth()
@Fails(401, 'Missing, invalid or expired token (UNAUTHENTICATED)')
@Controller('cart')
@UseGuards(CustomerGuard)
export class CartController {
  constructor(
    private readonly commands: CartService,
    @Inject(SqlCartQuery) private readonly queries: CartQuery,
  ) {}

  @Get()
  @ApiOperation({ summary: 'Show my cart', description: 'Opens an empty cart on first use. Prices are current catalog prices.' })
  @Responds(200, 'The active cart with totals', CartResponse)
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
  @ApiOperation({ summary: 'Add a product', description: 'Adding a product that is already in the cart increases its quantity.' })
  @RequestBody(AddItem)
  @Responds(201, 'Product added as a new line', CartItemResponse)
  @Responds(200, 'Product was already in the cart; quantity increased', CartItemResponse)
  @Fails(400, 'Invalid input, e.g. quantity 0 (INVALID_INPUT)')
  @Fails(404, 'Unknown product (PRODUCT_NOT_FOUND)')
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
  @ApiOperation({ summary: 'Set the quantity of a cart item' })
  @RequestBody(ChangeQuantity)
  @Responds(200, 'Quantity changed', CartItemResponse)
  @Fails(400, 'Invalid quantity (INVALID_INPUT)')
  @Fails(404, 'No such item in my cart (ITEM_NOT_FOUND)')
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
  @ApiOperation({ summary: 'Remove one item', description: 'Idempotent: removing an unknown item also returns 204.' })
  @Responds(204, 'Removed')
  async removeItem(@CurrentCustomer() customer: CustomerId, @Param('id', IdParam) id: number): Promise<void> {
    await this.commands.removeItem(customer, new CartItemId(id));
  }

  @Delete('items')
  @HttpCode(204)
  @ApiOperation({ summary: 'Empty the cart' })
  @Responds(204, 'Emptied')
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
