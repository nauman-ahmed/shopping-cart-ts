import { PaymentService } from '../../src/payment/application/payment-service';
import { Orders, PayableOrder } from '../../src/payment/application/ports';
import { PayableOrderNotFound, PaymentStatus } from '../../src/payment/domain/payment';
import { CustomerId, OrderId } from '../../src/shared/domain/integer-id';
import { Money } from '../../src/shared/domain/money';
import { fixedClock, InMemoryPayments, noTransaction } from './support/in-memory';

class FakeOrders implements Orders {
  order: PayableOrder = { orderId: new OrderId(7), customerId: new CustomerId(25), amount: Money.eur(5500), status: 'PENDING_PAYMENT' };
  async find(id: OrderId) { return id.equals(this.order.orderId) ? this.order : null; }
  async markPaid() { this.order = { ...this.order, status: 'CONFIRMED' }; }
  async markPaymentFailed() { this.order = { ...this.order, status: 'CANCELLED' }; }
}

describe('PaymentService', () => {
  it('charges the order amount, never a client amount, and confirms the order', async () => {
    const payments = new InMemoryPayments();
    const service = new PaymentService(new FakeOrders(), payments, noTransaction, fixedClock());

    const result = await service.pay(new CustomerId(25), new OrderId(7), true);

    expect(result.payment.status).toBe(PaymentStatus.Succeeded);
    expect(result.payment.amount.cents).toBe(5500);
    expect(result.orderStatus).toBe('CONFIRMED');
  });

  it('cancels the order when the payment fails', async () => {
    const service = new PaymentService(new FakeOrders(), new InMemoryPayments(), noTransaction, fixedClock());
    expect((await service.pay(new CustomerId(25), new OrderId(7), false)).orderStatus).toBe('CANCELLED');
  });

  it("answers 'not found' for someone else's order", async () => {
    const service = new PaymentService(new FakeOrders(), new InMemoryPayments(), noTransaction, fixedClock());
    await expect(service.pay(new CustomerId(26), new OrderId(7), true)).rejects.toThrow(PayableOrderNotFound);
  });
});
