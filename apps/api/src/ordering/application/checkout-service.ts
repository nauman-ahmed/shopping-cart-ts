import { Clock } from '../../shared/application/clock';
import { EventBus } from '../../shared/application/event-bus';
import { TransactionManager } from '../../shared/application/transaction-manager';
import { CustomerId, OrderId } from '../../shared/domain/integer-id';
import { Order, OrderItem, OrderRepository } from '../domain/order';
import { CheckoutSource } from './ports';

export class CheckoutService {
  constructor(
    private readonly source: CheckoutSource,
    private readonly orders: OrderRepository,
    private readonly events: EventBus,
    private readonly transactions: TransactionManager,
    private readonly clock: Clock,
  ) {}

  /** Places the order and publishes OrderPlaced. If a handler fails (e.g. out of stock), everything rolls back. */
  placeOrder(customerId: CustomerId): Promise<OrderId> {
    return this.transactions.run(async () => {
      const lines = await this.source.linesFor(customerId);
      const items = lines.map((l) => new OrderItem(l.productId, l.productName, l.unitPrice, l.quantity));
      const order = Order.place(await this.orders.nextIdentity(), customerId, items, this.clock.now());
      await this.orders.save(order);
      await this.events.publish(...order.releaseEvents());
      return order.id;
    });
  }
}
