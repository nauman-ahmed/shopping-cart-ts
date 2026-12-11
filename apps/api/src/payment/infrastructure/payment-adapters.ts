import { OrderId } from '../../shared/domain/integer-id';
import { Database } from '../../shared/infrastructure/database';
import { OrderPaymentService } from '../../ordering/application/order-payment-service';
import { OrderQueries } from '../../ordering/application/order-queries';
import { Orders, PayableOrder } from '../application/ports';
import { Payment, PaymentId, PaymentRepository } from '../domain/payment';

export class PgPaymentRepository implements PaymentRepository {
  constructor(private readonly db: Database) {}

  async nextIdentity(): Promise<PaymentId> {
    return new PaymentId(await this.db.nextId('payment_ids'));
  }

  async add(payment: Payment): Promise<void> {
    await this.db.query('INSERT INTO payments (id, order_id, amount, status, created_at) VALUES ($1, $2, $3, $4, $5)', [
      payment.id.value,
      payment.orderId.value,
      payment.amount.cents,
      payment.status,
      payment.createdAt,
    ]);
  }
}

/** Adapter: Payment talks to Ordering only through its application services. */
export class OrderingAdapter implements Orders {
  constructor(
    private readonly queries: OrderQueries,
    private readonly commands: OrderPaymentService,
  ) {}

  async find(orderId: OrderId): Promise<PayableOrder | null> {
    const order = await this.queries.find(orderId);
    return order ? { orderId, customerId: order.customerId, amount: order.totals.total, status: order.status } : null;
  }

  markPaid(orderId: OrderId): Promise<void> {
    return this.commands.confirmPayment(orderId);
  }

  markPaymentFailed(orderId: OrderId): Promise<void> {
    return this.commands.cancel(orderId);
  }
}
