import { Module } from '@nestjs/common';
import { CatalogModule } from '../catalog/catalog.module';
import { PgProductRepository } from '../catalog/infrastructure/pg-catalog';
import { Database } from '../shared/infrastructure/database';
import { PgTransactionManager } from '../shared/infrastructure/pg-transaction-manager';
import { CartService } from './application/cart-service';
import { CheckOutCartWhenOrderPlaced } from './application/check-out-cart-when-order-placed';
import { CatalogProductAdapter, PgCartRepository, SqlCartQuery } from './infrastructure/pg-cart';
import { CartController } from './ui/cart.controller';

@Module({
  imports: [CatalogModule],
  providers: [
    { provide: PgCartRepository, useFactory: (db: Database) => new PgCartRepository(db), inject: [Database] },
    { provide: SqlCartQuery, useFactory: (db: Database) => new SqlCartQuery(db), inject: [Database] },
    { provide: CatalogProductAdapter, useFactory: (products: PgProductRepository) => new CatalogProductAdapter(products), inject: [PgProductRepository] },
    {
      provide: CartService,
      useFactory: (carts: PgCartRepository, catalog: CatalogProductAdapter, tx: PgTransactionManager) => new CartService(carts, catalog, tx),
      inject: [PgCartRepository, CatalogProductAdapter, PgTransactionManager],
    },
    { provide: CheckOutCartWhenOrderPlaced, useFactory: (carts: PgCartRepository) => new CheckOutCartWhenOrderPlaced(carts), inject: [PgCartRepository] },
  ],
  controllers: [CartController],
  exports: [SqlCartQuery, CheckOutCartWhenOrderPlaced],
})
export class CartModule {}
