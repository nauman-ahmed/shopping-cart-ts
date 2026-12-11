import { Clock } from '../../../src/shared/application/clock';
import { EventBus, EventHandler } from '../../../src/shared/application/event-bus';
import { TransactionManager } from '../../../src/shared/application/transaction-manager';
import { DomainEvent, EventType } from '../../../src/shared/domain/domain-event';
import { CustomerId, OrderId, ProductId } from '../../../src/shared/domain/integer-id';
import { Cart, CartRepository, CartStatus } from '../../../src/cart/domain/cart';
import { CartId, CartItemId } from '../../../src/cart/domain/cart-ids';
import { Stock, StockRepository } from '../../../src/inventory/domain/stock';
import { Order, OrderRepository } from '../../../src/ordering/domain/order';
import { Payment, PaymentId, PaymentRepository } from '../../../src/payment/domain/payment';

/** Test doubles for the ports. They keep state in memory, so use cases can be tested without a database. */

export const noTransaction: TransactionManager = { run: (work) => work() };

export const fixedClock = (iso = '2026-12-01T10:00:00Z'): Clock => ({ now: () => new Date(iso) });

let sequence = 0;
const next = () => ++sequence;

export class InMemoryCarts implements CartRepository {
  readonly saved: Cart[] = [];
  async nextIdentity() { return new CartId(next()); }
  async nextItemIdentity() { return new CartItemId(next()); }
  async activeCartFor(customerId: CustomerId) {
    return this.saved.find((c) => c.customerId.equals(customerId) && c.status === CartStatus.Active) ?? null;
  }
  async save(cart: Cart) {
    if (!this.saved.includes(cart)) this.saved.push(cart);
  }
}

export class InMemoryStocks implements StockRepository {
  private readonly stocks = new Map<number, Stock>();
  constructor(available: Record<number, number>) {
    for (const [id, units] of Object.entries(available)) this.stocks.set(Number(id), new Stock(new ProductId(Number(id)), units, 0, 0));
  }
  async get(productId: ProductId) {
    const stock = this.stocks.get(productId.value);
    if (!stock) throw new Error(`No stock for ${productId.value}`);
    return stock;
  }
  async save() {}
}

export class InMemoryOrders implements OrderRepository {
  readonly saved = new Map<number, Order>();
  async nextIdentity() { return new OrderId(next()); }
  async find(id: OrderId) { return this.saved.get(id.value) ?? null; }
  async listForCustomer(customerId: CustomerId) { return [...this.saved.values()].filter((o) => o.isOwnedBy(customerId)); }
  async save(order: Order) { this.saved.set(order.id.value, order); }
}

export class InMemoryPayments implements PaymentRepository {
  readonly added: Payment[] = [];
  async nextIdentity() { return new PaymentId(next()); }
  async add(payment: Payment) { this.added.push(payment); }
}

export class InMemoryEventBus implements EventBus {
  readonly published: DomainEvent[] = [];
  private readonly handlers: Array<{ type: EventType<DomainEvent>; handler: EventHandler<DomainEvent> }> = [];
  subscribe<E extends DomainEvent>(type: EventType<E>, handler: EventHandler<E>) {
    this.handlers.push({ type, handler: handler as EventHandler<DomainEvent> });
  }
  async publish(...events: DomainEvent[]) {
    for (const event of events) {
      this.published.push(event);
      for (const { type, handler } of this.handlers) if (event instanceof type) await handler(event);
    }
  }
}
