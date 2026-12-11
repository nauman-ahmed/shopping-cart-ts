import { Module } from '@nestjs/common';
import { CartModule } from '../cart/cart.module';
import { SqlCartQuery } from '../cart/infrastructure/pg-cart';
import { Clock } from '../shared/application/clock';
import { Database } from '../shared/infrastructure/database';
import { OutboxEventBus } from '../shared/infrastructure/outbox-event-bus';
import { PgTransactionManager } from '../shared/infrastructure/pg-transaction-manager';
import { CLOCK } from '../shared/shared.module';
import { CheckoutService } from './application/checkout-service';
import { OrderPaymentService } from './application/order-payment-service';
import { OrderQueries } from './application/order-queries';
import { CartCheckoutSource } from './infrastructure/cart-checkout-source';
import { PgOrderRepository } from './infrastructure/pg-order-repository';
import { CheckoutController, OrderController } from './ui/order.controllers';

@Module({
  imports: [CartModule],
  providers: [
    { provide: PgOrderRepository, useFactory: (db: Database) => new PgOrderRepository(db), inject: [Database] },
    { provide: CartCheckoutSource, useFactory: (carts: SqlCartQuery) => new CartCheckoutSource(carts), inject: [SqlCartQuery] },
    {
      provide: CheckoutService,
      useFactory: (source: CartCheckoutSource, orders: PgOrderRepository, bus: OutboxEventBus, tx: PgTransactionManager, clock: Clock) =>
        new CheckoutService(source, orders, bus, tx, clock),
      inject: [CartCheckoutSource, PgOrderRepository, OutboxEventBus, PgTransactionManager, CLOCK],
    },
    {
      provide: OrderPaymentService,
      useFactory: (orders: PgOrderRepository, bus: OutboxEventBus, tx: PgTransactionManager, clock: Clock) => new OrderPaymentService(orders, bus, tx, clock),
      inject: [PgOrderRepository, OutboxEventBus, PgTransactionManager, CLOCK],
    },
    { provide: OrderQueries, useFactory: (orders: PgOrderRepository) => new OrderQueries(orders), inject: [PgOrderRepository] },
  ],
  controllers: [CheckoutController, OrderController],
  exports: [OrderQueries, OrderPaymentService],
})
export class OrderingModule {}
