import { CustomerId, ProductId } from '../../shared/domain/integer-id';
import { Money } from '../../shared/domain/money';
import { Quantity } from '../../shared/domain/quantity';

export interface CheckoutLine {
  productId: ProductId;
  productName: string;
  unitPrice: Money; // authoritative price from the catalog, never from the client
  quantity: Quantity;
}

/** Where the lines of a new order come from (the Cart module, through an adapter). */
export interface CheckoutSource {
  linesFor(customerId: CustomerId): Promise<CheckoutLine[]>;
}
