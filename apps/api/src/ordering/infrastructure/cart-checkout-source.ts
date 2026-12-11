import { CustomerId, ProductId } from '../../shared/domain/integer-id';
import { Quantity } from '../../shared/domain/quantity';
import { CartQuery } from '../../cart/application/ports';
import { CheckoutLine, CheckoutSource } from '../application/ports';

/** Adapter: the lines of a new order come from the Cart module's read model, with current catalog prices. */
export class CartCheckoutSource implements CheckoutSource {
  constructor(private readonly carts: CartQuery) {}

  async linesFor(customerId: CustomerId): Promise<CheckoutLine[]> {
    const cart = await this.carts.activeCartOf(customerId);
    return (cart?.items ?? []).map((i) => ({
      productId: new ProductId(i.productId),
      productName: i.productName,
      unitPrice: i.unitPrice,
      quantity: new Quantity(i.quantity),
    }));
  }
}
