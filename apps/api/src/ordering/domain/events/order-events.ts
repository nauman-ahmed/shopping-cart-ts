import { DomainEvent } from '../../../shared/domain/domain-event';

/** Published language of the Ordering module: other modules may depend on these events. */
export interface OrderLine {
  productId: number;
  quantity: number;
}

abstract class OrderEvent implements DomainEvent {
  abstract readonly eventName: string;

  constructor(
    readonly orderId: number,
    readonly customerId: number,
    readonly lines: OrderLine[],
    readonly totalCents: number,
    readonly occurredAt: Date,
  ) {}

  payload(): Record<string, unknown> {
    return { orderId: this.orderId, customerId: this.customerId, lines: this.lines, totalCents: this.totalCents };
  }
}

export class OrderPlaced extends OrderEvent {
  readonly eventName = 'ordering.order_placed';
}

export class OrderConfirmed extends OrderEvent {
  readonly eventName = 'ordering.order_confirmed';
}

export class OrderCancelled extends OrderEvent {
  readonly eventName = 'ordering.order_cancelled';
}
