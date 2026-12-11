import { ProductId } from '../../shared/domain/integer-id';
import { Money } from '../../shared/domain/money';
import { Database } from '../../shared/infrastructure/database';
import { ProductCatalogQuery, ProductListItem } from '../application/product-catalog-query';
import { Product, ProductRepository } from '../domain/product';

export class PgProductRepository implements ProductRepository {
  constructor(private readonly db: Database) {}

  async find(id: ProductId): Promise<Product | null> {
    const row = await this.db.one<{ name: string; price: number }>('SELECT name, price FROM products WHERE id = $1', [id.value]);
    return row ? new Product(id, row.name, Money.eur(row.price)) : null;
  }
}

export class SqlProductCatalogQuery implements ProductCatalogQuery {
  constructor(private readonly db: Database) {}

  async all(): Promise<ProductListItem[]> {
    const rows = await this.db.query<{ id: number; name: string; price: number; available: number }>(
      `SELECT p.id, p.name, p.price, COALESCE(i.available, 0) AS available
         FROM products p LEFT JOIN inventory i ON i.product_id = p.id
        ORDER BY p.id`,
    );
    return rows.map((r) => ({ id: r.id, name: r.name, price: Money.eur(r.price), available: r.available }));
  }
}
