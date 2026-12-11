import { DomainError } from '../../shared/domain/domain-error';
import { IntegerId, OrderId } from '../../shared/domain/integer-id';
import { Money } from '../../shared/domain/money';

export class PaymentId extends IntegerId {
  protected readonly kind = 'PaymentId';
}

export enum PaymentStatus {
  Succeeded = 'SUCCEEDED',
  Failed = 'FAILED',
}

/** Not found OR not yours: the same answer, so other customers' order ids are not revealed. */
export class PayableOrderNotFound extends DomainError {
  constructor(id: OrderId) {
    super(`Order ${id.value} not found`);
  }
}

/** A payment attempt. Immutable: a retry is a new payment. */
export class Payment {
  private constructor(
    readonly id: PaymentId,
    readonly orderId: OrderId,
    readonly amount: Money,
    readonly status: PaymentStatus,
    readonly createdAt: Date,
  ) {}

  static succeeded(id: PaymentId, orderId: OrderId, amount: Money, now: Date): Payment {
    return new Payment(id, orderId, amount, PaymentStatus.Succeeded, now);
  }

  static failed(id: PaymentId, orderId: OrderId, amount: Money, now: Date): Payment {
    return new Payment(id, orderId, amount, PaymentStatus.Failed, now);
  }

  isSuccessful(): boolean {
    return this.status === PaymentStatus.Succeeded;
  }
}

export interface PaymentRepository {
  nextIdentity(): Promise<PaymentId>;
  add(payment: Payment): Promise<void>;
}
