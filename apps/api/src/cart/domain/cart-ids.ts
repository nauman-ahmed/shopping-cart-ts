import { IntegerId } from '../../shared/domain/integer-id';

export class CartId extends IntegerId {
  protected readonly kind = 'CartId';
}

export class CartItemId extends IntegerId {
  protected readonly kind = 'CartItemId';
}
