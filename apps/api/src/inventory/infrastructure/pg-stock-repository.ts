import { ProductId } from '../../shared/domain/integer-id';
import { Database } from '../../shared/infrastructure/database';
import { VersionTracker } from '../../shared/infrastructure/version-tracker';
import { Stock, StockRepository } from '../domain/stock';

export class PgStockRepository implements StockRepository {
  private readonly versions: VersionTracker<Stock>;

  constructor(private readonly db: Database) {
    this.versions = new VersionTracker(db, 'inventory', 'product_id', 'Stock of product');
  }

  async get(productId: ProductId): Promise<Stock> {
    const row = await this.db.one<{ available: number; reserved: number; sold: number; version: number }>(
      'SELECT available, reserved, sold, version FROM inventory WHERE product_id = $1',
      [productId.value],
    );
    if (!row) throw new Error(`No inventory row for product ${productId.value}`);
    const stock = new Stock(productId, row.available, row.reserved, row.sold);
    this.versions.remember(stock, row.version);
    return stock;
  }

  save(stock: Stock): Promise<void> {
    return this.versions.update(stock, stock.productId.value, 'available = $1, reserved = $2, sold = $3', [
      stock.available,
      stock.reserved,
      stock.sold,
    ]);
  }
}
