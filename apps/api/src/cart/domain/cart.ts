import { AggregateRoot } from '../../shared/domain/aggregate-root';
import { CustomerId, ProductId } from '../../shared/domain/integer-id';
import { Quantity } from '../../shared/domain/quantity';
import { CartAlreadyCheckedOut, CartItemNotFound, EmptyCart } from './cart-errors';
import { CartId, CartItemId } from './cart-ids';

export enum CartStatus {
  Active = 'ACTIVE',
  CheckedOut = 'CHECKED_OUT',
}

export class CartItem {
  constructor(
    readonly id: CartItemId,
    readonly productId: ProductId,
    private _quantity: Quantity,
  ) {}

  get quantity(): Quantity {
    return this._quantity;
  }

  /** Only the Cart aggregate changes its items. */
  changeQuantity(quantity: Quantity): void {
    this._quantity = quantity;
  }
}

/**
 * Aggregate root. Invariants:
 * - a product appears at most once (adding it again increases the quantity)
 * - a checked-out cart can no longer change
 * - an empty cart cannot be checked out
 */
export class Cart extends AggregateRoot {
  private readonly items = new Map<number, CartItem>(); // keyed by product id

  private constructor(
    readonly id: CartId,
    readonly customerId: CustomerId,
    private _status: CartStatus,
  ) {
    super();
  }

  static open(id: CartId, customerId: CustomerId): Cart {
    return new Cart(id, customerId, CartStatus.Active);
  }

  static reconstitute(id: CartId, customerId: CustomerId, status: CartStatus, items: CartItem[]): Cart {
    const cart = new Cart(id, customerId, status);
    for (const item of items) cart.items.set(item.productId.value, item);
    return cart;
  }

  get status(): CartStatus {
    return this._status;
  }

  addProduct(newItemId: CartItemId, productId: ProductId, quantity: Quantity): CartItem {
    this.assertActive();
    const existing = this.items.get(productId.value);
    if (existing) {
      existing.changeQuantity(existing.quantity.add(quantity));
      return existing;
    }
    const item = new CartItem(newItemId, productId, quantity);
    this.items.set(productId.value, item);
    return item;
  }

  contains(productId: ProductId): boolean {
    return this.items.has(productId.value);
  }

  changeQuantity(itemId: CartItemId, quantity: Quantity): void {
    this.assertActive();
    const item = this.findItem(itemId);
    if (!item) throw new CartItemNotFound(itemId);
    item.changeQuantity(quantity);
  }

  removeItem(itemId: CartItemId): void {
    this.assertActive();
    const item = this.findItem(itemId);
    if (item) this.items.delete(item.productId.value);
  }

  clear(): void {
    this.assertActive();
    this.items.clear();
  }

  checkOut(): void {
    this.assertActive();
    if (this.items.size === 0) throw new EmptyCart();
    this._status = CartStatus.CheckedOut;
  }

  allItems(): CartItem[] {
    return [...this.items.values()];
  }

  private findItem(itemId: CartItemId): CartItem | undefined {
    return this.allItems().find((item) => item.id.equals(itemId));
  }

  private assertActive(): void {
    if (this._status !== CartStatus.Active) throw new CartAlreadyCheckedOut(this.id);
  }
}

export interface CartRepository {
  nextIdentity(): Promise<CartId>;
  nextItemIdentity(): Promise<CartItemId>;
  activeCartFor(customerId: CustomerId): Promise<Cart | null>;
  save(cart: Cart): Promise<void>;
}
