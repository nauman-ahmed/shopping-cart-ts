import { CustomerId } from '../../shared/domain/integer-id';
import { OrderPlaced } from '../../ordering/domain/events/order-events';
import { CartRepository } from '../domain/cart';

/** Reacts to Ordering: once an order is placed, the customer's cart is closed. */
export class CheckOutCartWhenOrderPlaced {
  constructor(private readonly carts: CartRepository) {}

  async handle(event: OrderPlaced): Promise<void> {
    const cart = await this.carts.activeCartFor(new CustomerId(event.customerId));
    if (!cart) return;
    cart.checkOut();
    await this.carts.save(cart);
  }
}
