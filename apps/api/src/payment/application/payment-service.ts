import { Clock } from '../../shared/application/clock';
import { TransactionManager } from '../../shared/application/transaction-manager';
import { CustomerId, OrderId } from '../../shared/domain/integer-id';
import { PayableOrderNotFound, Payment, PaymentRepository } from '../domain/payment';
import { Orders } from './ports';

export class PaymentService {
  constructor(
    private readonly orders: Orders,
    private readonly payments: PaymentRepository,
    private readonly transactions: TransactionManager,
    private readonly clock: Clock,
  ) {}

  /** Fake payment provider: `succeed` decides the outcome. The amount always comes from the order. */
  pay(customerId: CustomerId, orderId: OrderId, succeed: boolean): Promise<{ payment: Payment; orderStatus: string }> {
    return this.transactions.run(async () => {
      const order = await this.orders.find(orderId);
      if (!order || !order.customerId.equals(customerId)) throw new PayableOrderNotFound(orderId);

      const id = await this.payments.nextIdentity();
      const now = this.clock.now();
      const payment = succeed ? Payment.succeeded(id, orderId, order.amount, now) : Payment.failed(id, orderId, order.amount, now);
      await this.payments.add(payment);

      if (payment.isSuccessful()) await this.orders.markPaid(orderId);
      else await this.orders.markPaymentFailed(orderId);

      const updated = await this.orders.find(orderId);
      if (!updated) throw new PayableOrderNotFound(orderId);
      return { payment, orderStatus: updated.status };
    });
  }
}
