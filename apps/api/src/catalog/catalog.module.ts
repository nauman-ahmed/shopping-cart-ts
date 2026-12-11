import { Module } from '@nestjs/common';
import { Database } from '../shared/infrastructure/database';
import { PgProductRepository, SqlProductCatalogQuery } from './infrastructure/pg-catalog';
import { ProductController } from './ui/product.controller';

@Module({
  providers: [
    { provide: PgProductRepository, useFactory: (db: Database) => new PgProductRepository(db), inject: [Database] },
    { provide: SqlProductCatalogQuery, useFactory: (db: Database) => new SqlProductCatalogQuery(db), inject: [Database] },
  ],
  controllers: [ProductController],
  exports: [PgProductRepository],
})
export class CatalogModule {}
