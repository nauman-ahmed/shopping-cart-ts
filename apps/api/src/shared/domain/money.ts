/** Money as integer cents, never floats. */
export class Money {
  private constructor(
    readonly cents: number,
    readonly currency: string,
  ) {
    if (!Number.isInteger(cents)) throw new RangeError('Money must be whole cents');
    if (cents < 0) throw new RangeError('Money cannot be negative');
  }

  static eur(cents: number): Money {
    return new Money(cents, 'EUR');
  }

  static zero(): Money {
    return Money.eur(0);
  }

  add(other: Money): Money {
    if (other.currency !== this.currency) {
      throw new RangeError(`Cannot add ${other.currency} to ${this.currency}`);
    }
    return new Money(this.cents + other.cents, this.currency);
  }

  multiply(factor: number): Money {
    return new Money(this.cents * factor, this.currency);
  }

  equals(other: Money): boolean {
    return this.cents === other.cents && this.currency === other.currency;
  }
}
