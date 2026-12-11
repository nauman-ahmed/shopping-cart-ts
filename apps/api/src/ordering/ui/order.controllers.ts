import { Controller, Get, Param, Post, UseGuards } from '@nestjs/common';
import { CurrentCustomer, CustomerGuard } from '../../http/current-customer';
import { euros, IdParam } from '../../http/pipes';
import { CustomerId, OrderId } from '../../shared/domain/integer-id';
import { CheckoutService } from '../application/checkout-service';
import { OrderQueries } from '../application/order-queries';

@Controller('checkout')
@UseGuards(CustomerGuard)
export class CheckoutController {
  constructor(
    private readonly checkout: CheckoutService,
    private readonly orders: OrderQueries,
  ) {}

  @Post()
  async placeOrder(@CurrentCustomer() customer: CustomerId) {
    const orderId = await this.checkout.placeOrder(customer);
    const order = await this.orders.getForCustomer(customer, orderId);
    return { orderId: order.id.value, status: order.status, total: euros(order.totals.total), currency: order.totals.total.currency };
  }
}

@Controller('orders')
@UseGuards(CustomerGuard)
export class OrderController {
  constructor(private readonly orders: OrderQueries) {}

  @Get()
  async list(@CurrentCustomer() customer: CustomerId) {
    const orders = await this.orders.listForCustomer(customer);
    return {
      data: orders.map((o) => ({ id: o.id.value, total: euros(o.totals.total), status: o.status, createdAt: o.createdAt.toISOString() })),
    };
  }

  @Get(':id')
  async show(@CurrentCustomer() customer: CustomerId, @Param('id', IdParam) id: number) {
    const order = await this.orders.getForCustomer(customer, new OrderId(id));
    return {
      id: order.id.value,
      status: order.status,
      items: order.items.map((i) => ({
        productId: i.productId.value,
        productName: i.productName,
        unitPrice: euros(i.unitPrice),
        quantity: i.quantity.value,
      })),
      subtotal: euros(order.totals.subtotal),
      shipping: euros(order.totals.shipping),
      total: euros(order.totals.total),
      currency: order.totals.total.currency,
      createdAt: order.createdAt.toISOString(),
    };
  }
}
