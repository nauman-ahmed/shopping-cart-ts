import { InvalidQuantity } from '../../src/shared/domain/domain-error';
import { CustomerId, OrderId } from '../../src/shared/domain/integer-id';
import { Money } from '../../src/shared/domain/money';
import { Quantity } from '../../src/shared/domain/quantity';
import { Totals } from '../../src/shared/domain/totals';

describe('Money', () => {
  it('adds and multiplies in cents', () => {
    expect(Money.eur(2500).multiply(2).add(Money.eur(500)).cents).toBe(5500);
  });

  it.each([-1, 1.5])('rejects %p cents', (cents) => {
    expect(() => Money.eur(cents)).toThrow(RangeError);
  });
});

describe('Quantity', () => {
  it.each([0, -3, 1.5])('rejects %p', (value) => {
    expect(() => new Quantity(value)).toThrow(InvalidQuantity);
  });

  it('adds up', () => {
    expect(new Quantity(2).add(new Quantity(3)).value).toBe(5);
  });
});

describe('Totals', () => {
  it('adds 5 € shipping when there is something to ship', () => {
    const totals = Totals.forLines([Money.eur(5000), Money.eur(99900)]);
    expect([totals.subtotal.cents, totals.shipping.cents, totals.total.cents]).toEqual([104900, 500, 105400]);
  });

  it('is zero for an empty cart', () => {
    expect(Totals.forLines([]).total.cents).toBe(0);
  });
});

describe('typed ids', () => {
  it('compare by value', () => {
    expect(new CustomerId(25).equals(new CustomerId(25))).toBe(true);
    expect(new CustomerId(25).equals(new CustomerId(26))).toBe(false);
  });

  it('reject non-positive values', () => {
    expect(() => new OrderId(0)).toThrow(RangeError);
  });
});
