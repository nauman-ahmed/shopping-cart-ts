/**
 * Base for typed ids. Each subclass has its own `kind`, so TypeScript will not accept
 * an OrderId where a CartId is expected, even though both wrap a number.
 */
export abstract class IntegerId {
  protected abstract readonly kind: string;

  constructor(readonly value: number) {
    if (!Number.isInteger(value) || value <= 0) {
      throw new RangeError(`${new.target.name} must be a positive integer, got ${value}`);
    }
  }

  equals(other: this): boolean {
    return other.kind === this.kind && other.value === this.value;
  }
}

export class CustomerId extends IntegerId {
  protected readonly kind = 'CustomerId';
}

export class ProductId extends IntegerId {
  protected readonly kind = 'ProductId';
}

export class OrderId extends IntegerId {
  protected readonly kind = 'OrderId';
}
