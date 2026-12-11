import { InvalidQuantity } from './domain-error';

export class Quantity {
  constructor(readonly value: number) {
    if (!Number.isInteger(value) || value <= 0) throw new InvalidQuantity(value);
  }

  add(other: Quantity): Quantity {
    return new Quantity(this.value + other.value);
  }

  isGreaterThan(units: number): boolean {
    return this.value > units;
  }
}
