import { Clock } from '../../shared/application/clock';
import { EventBus } from '../../shared/application/event-bus';
import { TransactionManager } from '../../shared/application/transaction-manager';
import { OrderId } from '../../shared/domain/integer-id';
import { Order, OrderRepository } from '../domain/order';
import { OrderNotFound } from '../domain/order-errors';

/** Moves an order through its state machine after a payment attempt. */
export class OrderPaymentService {
  constructor(
    private readonly orders: OrderRepository,
    private readonly events: EventBus,
    private readonly transactions: TransactionManager,
    private readonly clock: Clock,
  ) {}

  confirmPayment(orderId: OrderId): Promise<void> {
    return this.change(orderId, (order) => order.confirmPayment(this.clock.now()));
  }

  cancel(orderId: OrderId): Promise<void> {
    return this.change(orderId, (order) => order.cancel(this.clock.now()));
  }

  private change(orderId: OrderId, transition: (order: Order) => void): Promise<void> {
    return this.transactions.run(async () => {
      const order = await this.orders.find(orderId);
      if (!order) throw new OrderNotFound(orderId);
      transition(order);
      await this.orders.save(order);
      await this.events.publish(...order.releaseEvents());
    });
  }
}
