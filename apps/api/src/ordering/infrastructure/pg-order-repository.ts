import { CustomerId, OrderId, ProductId } from '../../shared/domain/integer-id';
import { Money } from '../../shared/domain/money';
import { Quantity } from '../../shared/domain/quantity';
import { Totals } from '../../shared/domain/totals';
import { Database } from '../../shared/infrastructure/database';
import { VersionTracker } from '../../shared/infrastructure/version-tracker';
import { Order, OrderItem, OrderRepository } from '../domain/order';
import { OrderStatus } from '../domain/order-status';

type OrderRow = { id: number; user_id: number; subtotal: number; shipping: number; total: number; status: string; created_at: Date; version: number };

export class PgOrderRepository implements OrderRepository {
  private readonly versions: VersionTracker<Order>;

  constructor(private readonly db: Database) {
    this.versions = new VersionTracker(db, 'orders', 'id', 'Order');
  }

  async nextIdentity(): Promise<OrderId> {
    return new OrderId(await this.db.nextId('order_ids'));
  }

  async find(id: OrderId): Promise<Order | null> {
    const row = await this.db.one<OrderRow>('SELECT * FROM orders WHERE id = $1', [id.value]);
    return row ? this.hydrate(row) : null;
  }

  async listForCustomer(customerId: CustomerId): Promise<Order[]> {
    const rows = await this.db.query<OrderRow>('SELECT * FROM orders WHERE user_id = $1 ORDER BY created_at DESC, id DESC', [customerId.value]);
    return Promise.all(rows.map((row) => this.hydrate(row)));
  }

  async save(order: Order): Promise<void> {
    if (this.versions.isKnown(order)) {
      await this.versions.update(order, order.id.value, 'status = $1', [order.status]);
      return;
    }
    await this.db.query(
      'INSERT INTO orders (id, user_id, subtotal, shipping, total, status, created_at) VALUES ($1, $2, $3, $4, $5, $6, $7)',
      [order.id.value, order.customerId.value, order.totals.subtotal.cents, order.totals.shipping.cents, order.totals.total.cents, order.status, order.createdAt],
    );
    for (const item of order.items) {
      await this.db.query('INSERT INTO order_items (order_id, product_id, product_name, unit_price, quantity) VALUES ($1, $2, $3, $4, $5)', [
        order.id.value,
        item.productId.value,
        item.productName,
        item.unitPrice.cents,
        item.quantity.value,
      ]);
    }
    this.versions.remember(order, 1);
  }

  private async hydrate(row: OrderRow): Promise<Order> {
    const items = await this.db.query<{ product_id: number; product_name: string; unit_price: number; quantity: number }>(
      'SELECT product_id, product_name, unit_price, quantity FROM order_items WHERE order_id = $1 ORDER BY id',
      [row.id],
    );
    const order = Order.reconstitute(
      new OrderId(row.id),
      new CustomerId(row.user_id),
      items.map((i) => new OrderItem(new ProductId(i.product_id), i.product_name, Money.eur(i.unit_price), new Quantity(i.quantity))),
      Totals.restore(Money.eur(row.subtotal), Money.eur(row.shipping), Money.eur(row.total)),
      row.status as OrderStatus,
      row.created_at,
    );
    this.versions.remember(order, row.version);
    return order;
  }
}
