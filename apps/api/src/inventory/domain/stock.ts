import { DomainError } from '../../shared/domain/domain-error';
import { ProductId } from '../../shared/domain/integer-id';
import { Quantity } from '../../shared/domain/quantity';

export class InsufficientStock extends DomainError {
  constructor(
    readonly productId: ProductId,
    readonly requested: Quantity,
    readonly available: number,
  ) {
    super(`Only ${available} units are available.`);
  }

  override context(): Record<string, unknown> {
    return {
      productId: this.productId.value,
      requestedQuantity: this.requested.value,
      availableQuantity: this.available,
    };
  }
}

/** Stock of one product: available -> reserved (order placed) -> sold (paid) or back to available (cancelled). */
export class Stock {
  constructor(
    readonly productId: ProductId,
    private _available: number,
    private _reserved: number,
    private _sold: number,
  ) {}

  get available(): number {
    return this._available;
  }

  get reserved(): number {
    return this._reserved;
  }

  get sold(): number {
    return this._sold;
  }

  reserve(quantity: Quantity): void {
    if (quantity.isGreaterThan(this._available)) {
      throw new InsufficientStock(this.productId, quantity, this._available);
    }
    this._available -= quantity.value;
    this._reserved += quantity.value;
  }

  release(quantity: Quantity): void {
    this.assertReserved(quantity);
    this._reserved -= quantity.value;
    this._available += quantity.value;
  }

  confirmSale(quantity: Quantity): void {
    this.assertReserved(quantity);
    this._reserved -= quantity.value;
    this._sold += quantity.value;
  }

  private assertReserved(quantity: Quantity): void {
    if (quantity.isGreaterThan(this._reserved)) {
      // a bug, not a business rule: events must never release more than was reserved
      throw new Error(`Product ${this.productId.value}: cannot take ${quantity.value} from ${this._reserved} reserved`);
    }
  }
}

export interface StockRepository {
  get(productId: ProductId): Promise<Stock>;
  save(stock: Stock): Promise<void>;
}
