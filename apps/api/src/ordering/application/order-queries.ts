import { CustomerId, OrderId } from '../../shared/domain/integer-id';
import { Order, OrderRepository } from '../domain/order';
import { OrderBelongsToAnotherCustomer, OrderNotFound } from '../domain/order-errors';

export class OrderQueries {
  constructor(private readonly orders: OrderRepository) {}

  listForCustomer(customerId: CustomerId): Promise<Order[]> {
    return this.orders.listForCustomer(customerId);
  }

  async getForCustomer(customerId: CustomerId, orderId: OrderId): Promise<Order> {
    const order = await this.orders.find(orderId);
    if (!order) throw new OrderNotFound(orderId);
    if (!order.isOwnedBy(customerId)) throw new OrderBelongsToAnotherCustomer();
    return order;
  }

  find(orderId: OrderId): Promise<Order | null> {
    return this.orders.find(orderId);
  }
}
