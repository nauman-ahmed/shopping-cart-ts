import { CartItemId, CartId } from '../../src/cart/domain/cart-ids';
import { Cart, CartStatus } from '../../src/cart/domain/cart';
import { CartAlreadyCheckedOut, CartItemNotFound, EmptyCart, ProductNotInCatalog } from '../../src/cart/domain/cart-errors';
import { CartService } from '../../src/cart/application/cart-service';
import { CustomerId, ProductId } from '../../src/shared/domain/integer-id';
import { Quantity } from '../../src/shared/domain/quantity';
import { InMemoryCarts, noTransaction } from './support/in-memory';

const anna = new CustomerId(25);
const mouse = new ProductId(101);
const newCart = () => Cart.open(new CartId(1), anna);

describe('Cart aggregate', () => {
  it('adding the same product again increases the quantity instead of a second line', () => {
    const cart = newCart();
    cart.addProduct(new CartItemId(1), mouse, new Quantity(2));
    const item = cart.addProduct(new CartItemId(2), mouse, new Quantity(3));

    expect(cart.allItems()).toHaveLength(1);
    expect(item.id.value).toBe(1);
    expect(item.quantity.value).toBe(5);
  });

  it('changes the quantity of an existing item and rejects unknown items', () => {
    const cart = newCart();
    cart.addProduct(new CartItemId(1), mouse, new Quantity(2));
    cart.changeQuantity(new CartItemId(1), new Quantity(7));

    expect(cart.allItems()[0]?.quantity.value).toBe(7);
    expect(() => cart.changeQuantity(new CartItemId(99), new Quantity(1))).toThrow(CartItemNotFound);
  });

  it('cannot check out when empty', () => {
    expect(() => newCart().checkOut()).toThrow(EmptyCart);
  });

  it('cannot change after checkout', () => {
    const cart = newCart();
    cart.addProduct(new CartItemId(1), mouse, new Quantity(1));
    cart.checkOut();

    expect(cart.status).toBe(CartStatus.CheckedOut);
    expect(() => cart.clear()).toThrow(CartAlreadyCheckedOut);
  });
});

describe('CartService', () => {
  const catalog = { exists: async (id: ProductId) => id.value === 101 };

  it('opens a cart on the first add and reports whether the line is new', async () => {
    const carts = new InMemoryCarts();
    const service = new CartService(carts, catalog, noTransaction);

    const first = await service.addItem(anna, mouse, new Quantity(1));
    const second = await service.addItem(anna, mouse, new Quantity(1));

    expect(first.created).toBe(true);
    expect(second.created).toBe(false);
    expect(carts.saved).toHaveLength(1);
  });

  it('rejects products that are not in the catalog', async () => {
    const service = new CartService(new InMemoryCarts(), catalog, noTransaction);
    await expect(service.addItem(anna, new ProductId(999), new Quantity(1))).rejects.toThrow(ProductNotInCatalog);
  });
});
