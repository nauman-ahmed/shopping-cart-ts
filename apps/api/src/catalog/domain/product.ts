import { Money } from '../../shared/domain/money';
import { ProductId } from '../../shared/domain/integer-id';

export class Product {
  constructor(
    readonly id: ProductId,
    readonly name: string,
    readonly price: Money,
  ) {}
}

export interface ProductRepository {
  find(id: ProductId): Promise<Product | null>;
}
