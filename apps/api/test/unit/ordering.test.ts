import { CheckOutCartWhenOrderPlaced } from '../../src/cart/application/check-out-cart-when-order-placed';
import { Cart, CartStatus } from '../../src/cart/domain/cart';
import { CartId, CartItemId } from '../../src/cart/domain/cart-ids';
import { StockReservationHandler } from '../../src/inventory/application/stock-reservation-handler';
import { InsufficientStock } from '../../src/inventory/domain/stock';
import { CheckoutService } from '../../src/ordering/application/checkout-service';
import { OrderPaymentService } from '../../src/ordering/application/order-payment-service';
import { CheckoutLine } from '../../src/ordering/application/ports';
import { OrderCancelled, OrderConfirmed, OrderPlaced } from '../../src/ordering/domain/events/order-events';
import { Order, OrderItem } from '../../src/ordering/domain/order';
import { CannotPlaceEmptyOrder, InvalidOrderStateTransition } from '../../src/ordering/domain/order-errors';
import { OrderStatus } from '../../src/ordering/domain/order-status';
import { CustomerId, OrderId, ProductId } from '../../src/shared/domain/integer-id';
import { Money } from '../../src/shared/domain/money';
import { Quantity } from '../../src/shared/domain/quantity';
import { fixedClock, InMemoryCarts, InMemoryEventBus, InMemoryOrders, InMemoryStocks, noTransaction } from './support/in-memory';

const anna = new CustomerId(25);
const now = new Date('2026-12-01T10:00:00Z');
const mouseLine = (quantity: number) => new OrderItem(new ProductId(101), 'Wireless Mouse', Money.eur(2500), new Quantity(quantity));

describe('Order aggregate', () => {
  it('is placed as PENDING_PAYMENT with totals and records OrderPlaced', () => {
    const order = Order.place(new OrderId(1), anna, [mouseLine(2)], now);

    expect(order.status).toBe(OrderStatus.PendingPayment);
    expect(order.totals.total.cents).toBe(5500);
    const [event] = order.releaseEvents();
    expect(event).toBeInstanceOf(OrderPlaced);
    expect(event?.payload()).toEqual({ orderId: 1, customerId: 25, lines: [{ productId: 101, quantity: 2 }], totalCents: 5500 });
  });

  it('cannot be placed without items', () => {
    expect(() => Order.place(new OrderId(1), anna, [], now)).toThrow(CannotPlaceEmptyOrder);
  });

  it('follows the state machine', () => {
    const order = Order.place(new OrderId(1), anna, [mouseLine(1)], now);
    order.releaseEvents();

    order.confirmPayment(now);
    expect(order.releaseEvents()[0]).toBeInstanceOf(OrderConfirmed);
    expect(() => order.cancel(now)).toThrow(InvalidOrderStateTransition);
  });

  it('records OrderCancelled when cancelled', () => {
    const order = Order.place(new OrderId(1), anna, [mouseLine(1)], now);
    order.releaseEvents();
    order.cancel(now);
    expect(order.releaseEvents()[0]).toBeInstanceOf(OrderCancelled);
  });
});

describe('checkout across modules', () => {
  function setUp(available: Record<number, number>) {
    const carts = new InMemoryCarts();
    const stocks = new InMemoryStocks(available);
    const orders = new InMemoryOrders();
    const bus = new InMemoryEventBus();

    const reservations = new StockReservationHandler(stocks);
    bus.subscribe(OrderPlaced, (e) => reservations.onOrderPlaced(e));
    bus.subscribe(OrderConfirmed, (e) => reservations.onOrderConfirmed(e));
    bus.subscribe(OrderCancelled, (e) => reservations.onOrderCancelled(e));
    const closeCart = new CheckOutCartWhenOrderPlaced(carts);
    bus.subscribe(OrderPlaced, (e) => closeCart.handle(e));

    let lines: CheckoutLine[] = [];
    const source = { linesFor: async () => lines };
    const checkout = new CheckoutService(source, orders, bus, noTransaction, fixedClock());
    const payments = new OrderPaymentService(orders, bus, noTransaction, fixedClock());

    return { carts, stocks, orders, bus, checkout, payments, setLines: (l: CheckoutLine[]) => (lines = l) };
  }

  const line = (quantity: number): CheckoutLine => ({
    productId: new ProductId(101),
    productName: 'Wireless Mouse',
    unitPrice: Money.eur(2500),
    quantity: new Quantity(quantity),
  });

  it('places the order, reserves stock and closes the cart', async () => {
    const t = setUp({ 101: 50 });
    const cart = Cart.open(new CartId(1), anna);
    cart.addProduct(new CartItemId(1), new ProductId(101), new Quantity(2));
    await t.carts.save(cart);
    t.setLines([line(2)]);

    const orderId = await t.checkout.placeOrder(anna);

    expect((await t.orders.find(orderId))?.status).toBe(OrderStatus.PendingPayment);
    expect((await t.stocks.get(new ProductId(101))).reserved).toBe(2);
    expect(cart.status).toBe(CartStatus.CheckedOut);
  });

  it('fails when there is not enough stock', async () => {
    const t = setUp({ 101: 1 });
    t.setLines([line(2)]);
    await expect(t.checkout.placeOrder(anna)).rejects.toThrow(InsufficientStock);
  });

  it('confirming payment turns the reservation into a sale; cancelling releases it', async () => {
    const t = setUp({ 101: 5 });
    t.setLines([line(2)]);
    const paid = await t.checkout.placeOrder(anna);
    const unpaid = await t.checkout.placeOrder(anna);

    await t.payments.confirmPayment(paid);
    await t.payments.cancel(unpaid);

    const stock = await t.stocks.get(new ProductId(101));
    expect([stock.available, stock.reserved, stock.sold]).toEqual([3, 0, 2]);
  });
});
