import { Money } from './money';

/** Subtotal + flat shipping. Shipping is free only when there is nothing to ship. */
export class Totals {
  static readonly SHIPPING_CENTS = 500;

  private constructor(
    readonly subtotal: Money,
    readonly shipping: Money,
    readonly total: Money,
  ) {}

  static forLines(lineTotals: Money[]): Totals {
    const subtotal = lineTotals.reduce((sum, line) => sum.add(line), Money.zero());
    const shipping = lineTotals.length === 0 ? Money.zero() : Money.eur(Totals.SHIPPING_CENTS);
    return new Totals(subtotal, shipping, subtotal.add(shipping));
  }

  static restore(subtotal: Money, shipping: Money, total: Money): Totals {
    return new Totals(subtotal, shipping, total);
  }
}
