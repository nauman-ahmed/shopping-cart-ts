import { TransactionManager } from '../../shared/application/transaction-manager';
import { CustomerId, ProductId } from '../../shared/domain/integer-id';
import { Quantity } from '../../shared/domain/quantity';
import { Cart, CartRepository } from '../domain/cart';
import { CartItemNotFound, ProductNotInCatalog } from '../domain/cart-errors';
import { CartItemId } from '../domain/cart-ids';
import { ProductCatalog } from './ports';

/** Use cases that change a cart. Each one is a single transaction. */
export class CartService {
  constructor(
    private readonly carts: CartRepository,
    private readonly catalog: ProductCatalog,
    private readonly transactions: TransactionManager,
  ) {}

  openCart(customerId: CustomerId): Promise<void> {
    return this.transactions.run(async () => {
      if ((await this.carts.activeCartFor(customerId)) === null) {
        await this.carts.save(Cart.open(await this.carts.nextIdentity(), customerId));
      }
    });
  }

  addItem(customerId: CustomerId, productId: ProductId, quantity: Quantity): Promise<{ itemId: CartItemId; created: boolean }> {
    return this.transactions.run(async () => {
      if (!(await this.catalog.exists(productId))) throw new ProductNotInCatalog(productId);
      const cart = (await this.carts.activeCartFor(customerId)) ?? Cart.open(await this.carts.nextIdentity(), customerId);
      const created = !cart.contains(productId);
      const item = cart.addProduct(await this.carts.nextItemIdentity(), productId, quantity);
      await this.carts.save(cart);
      return { itemId: item.id, created };
    });
  }

  changeQuantity(customerId: CustomerId, itemId: CartItemId, quantity: Quantity): Promise<void> {
    return this.transactions.run(async () => {
      const cart = await this.carts.activeCartFor(customerId);
      if (!cart) throw new CartItemNotFound(itemId);
      cart.changeQuantity(itemId, quantity);
      await this.carts.save(cart);
    });
  }

  removeItem(customerId: CustomerId, itemId: CartItemId): Promise<void> {
    return this.transactions.run(async () => {
      const cart = await this.carts.activeCartFor(customerId);
      if (!cart) return;
      cart.removeItem(itemId);
      await this.carts.save(cart);
    });
  }

  clear(customerId: CustomerId): Promise<void> {
    return this.transactions.run(async () => {
      const cart = await this.carts.activeCartFor(customerId);
      if (!cart) return;
      cart.clear();
      await this.carts.save(cart);
    });
  }
}
