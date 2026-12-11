import { CustomerId, OrderId } from '../../shared/domain/integer-id';
import { Money } from '../../shared/domain/money';

/** The Payment module's own view of an order. */
export interface PayableOrder {
  orderId: OrderId;
  customerId: CustomerId;
  amount: Money;
  status: string;
}

/** What Payment needs from Ordering (implemented by an adapter in Infrastructure). */
export interface Orders {
  find(orderId: OrderId): Promise<PayableOrder | null>;
  markPaid(orderId: OrderId): Promise<void>;
  markPaymentFailed(orderId: OrderId): Promise<void>;
}
