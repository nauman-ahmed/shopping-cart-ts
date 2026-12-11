import { AggregateRoot } from '../../shared/domain/aggregate-root';
import { CustomerId, OrderId, ProductId } from '../../shared/domain/integer-id';
import { Money } from '../../shared/domain/money';
import { Quantity } from '../../shared/domain/quantity';
import { Totals } from '../../shared/domain/totals';
import { OrderCancelled, OrderConfirmed, OrderLine, OrderPlaced } from './events/order-events';
import { CannotPlaceEmptyOrder, InvalidOrderStateTransition } from './order-errors';
import { canTransition, OrderStatus } from './order-status';

/** One order line. Name and price are a snapshot: later catalog changes do not affect placed orders. */
export class OrderItem {
  constructor(
    readonly productId: ProductId,
    readonly productName: string,
    readonly unitPrice: Money,
    readonly quantity: Quantity,
  ) {}

  lineTotal(): Money {
    return this.unitPrice.multiply(this.quantity.value);
  }

  toEventLine(): OrderLine {
    return { productId: this.productId.value, quantity: this.quantity.value };
  }
}

export class Order extends AggregateRoot {
  private constructor(
    readonly id: OrderId,
    readonly customerId: CustomerId,
    readonly items: readonly OrderItem[],
    readonly totals: Totals,
    private _status: OrderStatus,
    readonly createdAt: Date,
  ) {
    super();
  }

  static place(id: OrderId, customerId: CustomerId, items: OrderItem[], now: Date): Order {
    if (items.length === 0) throw new CannotPlaceEmptyOrder();
    const totals = Totals.forLines(items.map((item) => item.lineTotal()));
    const order = new Order(id, customerId, items, totals, OrderStatus.PendingPayment, now);
    order.recordThat(new OrderPlaced(id.value, customerId.value, order.eventLines(), totals.total.cents, now));
    return order;
  }

  /** Rebuild from storage. Records no events: nothing happened. */
  static reconstitute(
    id: OrderId,
    customerId: CustomerId,
    items: OrderItem[],
    totals: Totals,
    status: OrderStatus,
    createdAt: Date,
  ): Order {
    return new Order(id, customerId, items, totals, status, createdAt);
  }

  get status(): OrderStatus {
    return this._status;
  }

  confirmPayment(now: Date): void {
    this.transitionTo(OrderStatus.Confirmed);
    this.recordThat(new OrderConfirmed(this.id.value, this.customerId.value, this.eventLines(), this.totals.total.cents, now));
  }

  cancel(now: Date): void {
    this.transitionTo(OrderStatus.Cancelled);
    this.recordThat(new OrderCancelled(this.id.value, this.customerId.value, this.eventLines(), this.totals.total.cents, now));
  }

  isOwnedBy(customerId: CustomerId): boolean {
    return this.customerId.equals(customerId);
  }

  private transitionTo(next: OrderStatus): void {
    if (!canTransition(this._status, next)) throw new InvalidOrderStateTransition(this._status, next);
    this._status = next;
  }

  private eventLines(): OrderLine[] {
    return this.items.map((item) => item.toEventLine());
  }
}

export interface OrderRepository {
  nextIdentity(): Promise<OrderId>;
  find(id: OrderId): Promise<Order | null>;
  listForCustomer(customerId: CustomerId): Promise<Order[]>;
  save(order: Order): Promise<void>;
}
