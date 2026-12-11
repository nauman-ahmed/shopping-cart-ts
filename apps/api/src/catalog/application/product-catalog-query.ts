import { Money } from '../../shared/domain/money';

export interface ProductListItem {
  id: number;
  name: string;
  price: Money;
  available: number;
}

/** Read model for the product list: catalog data joined with current stock. */
export interface ProductCatalogQuery {
  all(): Promise<ProductListItem[]>;
}
