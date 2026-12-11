import { CustomerId, ProductId } from '../../shared/domain/integer-id';
import { Money } from '../../shared/domain/money';
import { Totals } from '../../shared/domain/totals';

/** What the Cart module needs to know from the Catalog module. */
export interface ProductCatalog {
  exists(productId: ProductId): Promise<boolean>;
}

export interface CartItemView {
  id: number;
  productId: number;
  productName: string;
  quantity: number;
  unitPrice: Money; // current catalog price
}

export interface CartView {
  cartId: number;
  items: CartItemView[];
}

export function lineTotal(item: CartItemView): Money {
  return item.unitPrice.multiply(item.quantity);
}

export function cartTotals(cart: CartView): Totals {
  return Totals.forLines(cart.items.map(lineTotal));
}

/** Read model: the cart joined with current product names and prices. */
export interface CartQuery {
  activeCartOf(customerId: CustomerId): Promise<CartView | null>;
  itemOf(customerId: CustomerId, itemId: number): Promise<CartItemView | null>;
}
