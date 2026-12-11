import { InsufficientStock, Stock } from '../../src/inventory/domain/stock';
import { ProductId } from '../../src/shared/domain/integer-id';
import { Quantity } from '../../src/shared/domain/quantity';

const laptop = () => new Stock(new ProductId(102), 1, 0, 0);

describe('Stock', () => {
  it('moves units from available to reserved to sold', () => {
    const stock = laptop();
    stock.reserve(new Quantity(1));
    expect([stock.available, stock.reserved, stock.sold]).toEqual([0, 1, 0]);

    stock.confirmSale(new Quantity(1));
    expect([stock.available, stock.reserved, stock.sold]).toEqual([0, 0, 1]);
  });

  it('puts released units back', () => {
    const stock = laptop();
    stock.reserve(new Quantity(1));
    stock.release(new Quantity(1));
    expect([stock.available, stock.reserved]).toEqual([1, 0]);
  });

  it('never oversells', () => {
    const stock = laptop();
    stock.reserve(new Quantity(1));

    const error = (() => {
      try {
        stock.reserve(new Quantity(1));
      } catch (e) {
        return e;
      }
    })();

    expect(error).toBeInstanceOf(InsufficientStock);
    expect((error as InsufficientStock).context()).toEqual({ productId: 102, requestedQuantity: 1, availableQuantity: 0 });
  });
});
