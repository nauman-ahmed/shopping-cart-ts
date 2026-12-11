import { CustomerId, ProductId } from '../../shared/domain/integer-id';
import { Money } from '../../shared/domain/money';
import { Quantity } from '../../shared/domain/quantity';
import { Database } from '../../shared/infrastructure/database';
import { ProductRepository } from '../../catalog/domain/product';
import { CartItemView, CartQuery, CartView, ProductCatalog } from '../application/ports';
import { Cart, CartItem, CartRepository, CartStatus } from '../domain/cart';
import { CartId, CartItemId } from '../domain/cart-ids';

export class PgCartRepository implements CartRepository {
  constructor(private readonly db: Database) {}

  async nextIdentity(): Promise<CartId> {
    return new CartId(await this.db.nextId('cart_ids'));
  }

  async nextItemIdentity(): Promise<CartItemId> {
    return new CartItemId(await this.db.nextId('cart_item_ids'));
  }

  async activeCartFor(customerId: CustomerId): Promise<Cart | null> {
    // FOR UPDATE: two parallel requests for the same cart are handled one after the other
    const lock = this.db.inTransaction() ? 'FOR UPDATE' : '';
    const cart = await this.db.one<{ id: number }>(`SELECT id FROM carts WHERE user_id = $1 AND status = 'ACTIVE' ${lock}`, [customerId.value]);
    if (!cart) return null;
    const items = await this.db.query<{ id: number; product_id: number; quantity: number }>(
      'SELECT id, product_id, quantity FROM cart_items WHERE cart_id = $1 ORDER BY id',
      [cart.id],
    );
    return Cart.reconstitute(
      new CartId(cart.id),
      customerId,
      CartStatus.Active,
      items.map((i) => new CartItem(new CartItemId(i.id), new ProductId(i.product_id), new Quantity(i.quantity))),
    );
  }

  async save(cart: Cart): Promise<void> {
    await this.db.query(
      `INSERT INTO carts (id, user_id, status) VALUES ($1, $2, $3)
       ON CONFLICT (id) DO UPDATE SET status = EXCLUDED.status`,
      [cart.id.value, cart.customerId.value, cart.status],
    );
    const items = cart.allItems();
    await this.db.query('DELETE FROM cart_items WHERE cart_id = $1 AND NOT (id = ANY($2::int[]))', [cart.id.value, items.map((i) => i.id.value)]);
    for (const item of items) {
      await this.db.query(
        `INSERT INTO cart_items (id, cart_id, product_id, quantity) VALUES ($1, $2, $3, $4)
         ON CONFLICT (id) DO UPDATE SET quantity = EXCLUDED.quantity`,
        [item.id.value, cart.id.value, item.productId.value, item.quantity.value],
      );
    }
  }
}

type ItemRow = { cart_id: number; id: number; product_id: number; name: string; price: number; quantity: number };

export class SqlCartQuery implements CartQuery {
  constructor(private readonly db: Database) {}

  async activeCartOf(customerId: CustomerId): Promise<CartView | null> {
    const cart = await this.db.one<{ id: number }>(`SELECT id FROM carts WHERE user_id = $1 AND status = 'ACTIVE'`, [customerId.value]);
    if (!cart) return null;
    const rows = await this.db.query<ItemRow>(`${SqlCartQuery.ITEMS} WHERE ci.cart_id = $1 ORDER BY ci.id`, [cart.id]);
    return { cartId: cart.id, items: rows.map(SqlCartQuery.view) };
  }

  async itemOf(customerId: CustomerId, itemId: number): Promise<CartItemView | null> {
    const row = await this.db.one<ItemRow>(
      `${SqlCartQuery.ITEMS} JOIN carts c ON c.id = ci.cart_id WHERE ci.id = $1 AND c.user_id = $2 AND c.status = 'ACTIVE'`,
      [itemId, customerId.value],
    );
    return row ? SqlCartQuery.view(row) : null;
  }

  private static readonly ITEMS = `SELECT ci.cart_id, ci.id, ci.product_id, p.name, p.price, ci.quantity
                                     FROM cart_items ci JOIN products p ON p.id = ci.product_id`;

  private static view(r: ItemRow): CartItemView {
    return { id: r.id, productId: r.product_id, productName: r.name, quantity: r.quantity, unitPrice: Money.eur(r.price) };
  }
}

/** Adapter: answers the Cart module's ProductCatalog port with the Catalog module's repository. */
export class CatalogProductAdapter implements ProductCatalog {
  constructor(private readonly products: ProductRepository) {}

  async exists(productId: ProductId): Promise<boolean> {
    return (await this.products.find(productId)) !== null;
  }
}
