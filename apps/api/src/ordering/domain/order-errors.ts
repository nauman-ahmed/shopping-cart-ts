import { DomainError } from '../../shared/domain/domain-error';
import { OrderId } from '../../shared/domain/integer-id';
import { OrderStatus } from './order-status';

export class CannotPlaceEmptyOrder extends DomainError {
  constructor() {
    super('Your cart is empty');
  }
}

export class InvalidOrderStateTransition extends DomainError {
  constructor(from: OrderStatus, to: OrderStatus) {
    super(`Order is ${from} and cannot become ${to}`);
  }
}

export class OrderBelongsToAnotherCustomer extends DomainError {
  constructor() {
    super('This is not your order');
  }
}

export class OrderNotFound extends DomainError {
  constructor(id: OrderId) {
    super(`Order ${id.value} not found`);
  }
}
