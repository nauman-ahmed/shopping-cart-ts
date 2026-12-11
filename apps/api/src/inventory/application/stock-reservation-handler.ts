import { ProductId } from '../../shared/domain/integer-id';
import { Quantity } from '../../shared/domain/quantity';
import { OrderCancelled, OrderConfirmed, OrderLine, OrderPlaced } from '../../ordering/domain/events/order-events';
import { Stock, StockRepository } from '../domain/stock';

/** Keeps stock in step with the order lifecycle. Runs in the same transaction as the order change. */
export class StockReservationHandler {
  constructor(private readonly stocks: StockRepository) {}

  onOrderPlaced(event: OrderPlaced): Promise<void> {
    return this.forEachLine(event.lines, (stock, quantity) => stock.reserve(quantity));
  }

  onOrderConfirmed(event: OrderConfirmed): Promise<void> {
    return this.forEachLine(event.lines, (stock, quantity) => stock.confirmSale(quantity));
  }

  onOrderCancelled(event: OrderCancelled): Promise<void> {
    return this.forEachLine(event.lines, (stock, quantity) => stock.release(quantity));
  }

  private async forEachLine(lines: OrderLine[], change: (stock: Stock, quantity: Quantity) => void): Promise<void> {
    for (const line of lines) {
      const stock = await this.stocks.get(new ProductId(line.productId));
      change(stock, new Quantity(line.quantity));
      await this.stocks.save(stock);
    }
  }
}
