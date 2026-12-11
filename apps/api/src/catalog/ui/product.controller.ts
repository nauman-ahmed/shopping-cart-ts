import { Controller, Get, Inject } from '@nestjs/common';
import { ApiOperation, ApiTags } from '@nestjs/swagger';
import { Responds } from '../../http/openapi';
import { euros } from '../../http/pipes';
import { ProductCatalogQuery } from '../application/product-catalog-query';
import { SqlProductCatalogQuery } from '../infrastructure/pg-catalog';
import { ProductListResponse } from './product.schemas';

@ApiTags('Products')
@Controller('products')
export class ProductController {
  constructor(@Inject(SqlProductCatalogQuery) private readonly products: ProductCatalogQuery) {}

  @Get()
  @ApiOperation({ summary: 'List products with current stock', description: 'No login needed.' })
  @Responds(200, 'All products', ProductListResponse)
  async list() {
    return (await this.products.all()).map((p) => ({ id: p.id, name: p.name, price: euros(p.price), available: p.available }));
  }
}
