import { DomainError } from '../../shared/domain/domain-error';
import { ProductId } from '../../shared/domain/integer-id';
import { CartId, CartItemId } from './cart-ids';

export class CartAlreadyCheckedOut extends DomainError {
  constructor(id: CartId) {
    super(`Cart ${id.value} is already checked out`);
  }
}

export class CartItemNotFound extends DomainError {
  constructor(id: CartItemId) {
    super(`Cart item ${id.value} not found`);
  }
}

export class EmptyCart extends DomainError {
  constructor() {
    super('Your cart is empty');
  }
}

export class ProductNotInCatalog extends DomainError {
  constructor(id: ProductId) {
    super(`Product ${id.value} does not exist`);
  }
}
