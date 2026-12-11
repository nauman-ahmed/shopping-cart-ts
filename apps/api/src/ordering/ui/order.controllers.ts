import { Controller, Get, Param, Post, UseGuards } from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { CurrentCustomer, CustomerGuard } from '../../http/current-customer';
import { Fails, Responds } from '../../http/openapi';
import { euros, IdParam } from '../../http/pipes';
import { CustomerId, OrderId } from '../../shared/domain/integer-id';
import { CheckoutService } from '../application/checkout-service';
import { OrderQueries } from '../application/order-queries';
import { OrderDetailResponse, OrderListResponse, PlacedOrderResponse } from './order.schemas';

@ApiTags('Orders')
@ApiBearerAuth()
@Fails(401, 'Missing, invalid or expired token (UNAUTHENTICATED)')
@Controller('checkout')
@UseGuards(CustomerGuard)
export class CheckoutController {
  constructor(
    private readonly checkout: CheckoutService,
    private readonly orders: OrderQueries,
  ) {}

  @Post()
  @ApiOperation({
    summary: 'Place an order from my cart',
    description: 'Reserves stock and closes the cart in one transaction. If any product is short, nothing changes.',
  })
  @Responds(201, 'Order placed, waiting for payment', PlacedOrderResponse)
  @Fails(400, 'The cart is empty (EMPTY_CART)')
  @Fails(409, 'Not enough stock (INSUFFICIENT_STOCK, with productId, requestedQuantity, availableQuantity)')
  async placeOrder(@CurrentCustomer() customer: CustomerId) {
    const orderId = await this.checkout.placeOrder(customer);
    const order = await this.orders.getForCustomer(customer, orderId);
    return { orderId: order.id.value, status: order.status, total: euros(order.totals.total), currency: order.totals.total.currency };
  }
}

@ApiTags('Orders')
@ApiBearerAuth()
@Fails(401, 'Missing, invalid or expired token (UNAUTHENTICATED)')
@Controller('orders')
@UseGuards(CustomerGuard)
export class OrderController {
  constructor(private readonly orders: OrderQueries) {}

  @Get()
  @ApiOperation({ summary: 'List my orders', description: 'Newest first.' })
  @Responds(200, 'My orders', OrderListResponse)
  async list(@CurrentCustomer() customer: CustomerId) {
    const orders = await this.orders.listForCustomer(customer);
    return {
      data: orders.map((o) => ({ id: o.id.value, total: euros(o.totals.total), status: o.status, createdAt: o.createdAt.toISOString() })),
    };
  }

  @Get(':id')
  @ApiOperation({ summary: 'Show one of my orders', description: 'Product names and prices are a snapshot from the time of purchase.' })
  @Responds(200, 'The order', OrderDetailResponse)
  @Fails(403, "Someone else's order (FORBIDDEN)")
  @Fails(404, 'Unknown order (ORDER_NOT_FOUND)')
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
