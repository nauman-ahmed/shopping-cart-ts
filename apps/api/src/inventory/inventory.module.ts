import { Module } from '@nestjs/common';
import { Database } from '../shared/infrastructure/database';
import { StockReservationHandler } from './application/stock-reservation-handler';
import { PgStockRepository } from './infrastructure/pg-stock-repository';

@Module({
  providers: [
    { provide: PgStockRepository, useFactory: (db: Database) => new PgStockRepository(db), inject: [Database] },
    { provide: StockReservationHandler, useFactory: (stocks: PgStockRepository) => new StockReservationHandler(stocks), inject: [PgStockRepository] },
  ],
  exports: [StockReservationHandler],
})
export class InventoryModule {}
