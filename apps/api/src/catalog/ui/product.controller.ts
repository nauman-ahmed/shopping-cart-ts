import { Controller, Get, Inject } from '@nestjs/common';
import { euros } from '../../http/pipes';
import { ProductCatalogQuery } from '../application/product-catalog-query';
import { SqlProductCatalogQuery } from '../infrastructure/pg-catalog';

@Controller('products')
export class ProductController {
  constructor(@Inject(SqlProductCatalogQuery) private readonly products: ProductCatalogQuery) {}

  @Get()
  async list() {
    return (await this.products.all()).map((p) => ({ id: p.id, name: p.name, price: euros(p.price), available: p.available }));
  }
}
