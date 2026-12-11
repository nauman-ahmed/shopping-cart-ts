import { Module } from '@nestjs/common';
import { OrderPaymentService } from '../ordering/application/order-payment-service';
import { OrderQueries } from '../ordering/application/order-queries';
import { OrderingModule } from '../ordering/ordering.module';
import { Clock } from '../shared/application/clock';
import { Database } from '../shared/infrastructure/database';
import { PgTransactionManager } from '../shared/infrastructure/pg-transaction-manager';
import { CLOCK } from '../shared/shared.module';
import { PaymentService } from './application/payment-service';
import { OrderingAdapter, PgPaymentRepository } from './infrastructure/payment-adapters';
import { PaymentController } from './ui/payment.controller';

@Module({
  imports: [OrderingModule],
  providers: [
    { provide: PgPaymentRepository, useFactory: (db: Database) => new PgPaymentRepository(db), inject: [Database] },
    {
      provide: OrderingAdapter,
      useFactory: (queries: OrderQueries, commands: OrderPaymentService) => new OrderingAdapter(queries, commands),
      inject: [OrderQueries, OrderPaymentService],
    },
    {
      provide: PaymentService,
      useFactory: (orders: OrderingAdapter, payments: PgPaymentRepository, tx: PgTransactionManager, clock: Clock) =>
        new PaymentService(orders, payments, tx, clock),
      inject: [OrderingAdapter, PgPaymentRepository, PgTransactionManager, CLOCK],
    },
  ],
  controllers: [PaymentController],
})
export class PaymentModule {}
