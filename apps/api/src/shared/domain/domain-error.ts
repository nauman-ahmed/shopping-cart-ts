/** Base class for every business rule violation. The HTTP layer maps each subclass to a status code. */
export abstract class DomainError extends Error {
  constructor(message: string) {
    super(message);
    this.name = new.target.name;
  }

  /** Extra fields for the error response. */
  context(): Record<string, unknown> {
    return {};
  }
}

export class ConcurrencyConflict extends DomainError {
  static for(what: string, id: number): ConcurrencyConflict {
    return new ConcurrencyConflict(`${what} ${id} was changed by another request, please retry`);
  }
}

export class InvalidQuantity extends DomainError {
  constructor(value: number) {
    super(`Quantity must be a positive whole number, got ${value}`);
  }
}
