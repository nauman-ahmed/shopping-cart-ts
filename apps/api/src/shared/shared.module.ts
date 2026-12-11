import { Global, Inject, Module, OnModuleDestroy } from '@nestjs/common';
import { Clock, systemClock } from './application/clock';
import { Database } from './infrastructure/database';
import { OutboxEventBus } from './infrastructure/outbox-event-bus';
import { PgTransactionManager } from './infrastructure/pg-transaction-manager';

export const CLOCK = Symbol('Clock');

/** Composition root for the shared infrastructure. Domain and application classes stay free of Nest. */
@Global()
@Module({
  providers: [
    { provide: Database, useFactory: () => Database.connect(process.env.DATABASE_URL ?? 'postgres://localhost/shopping_cart') },
    { provide: PgTransactionManager, useFactory: (db: Database) => new PgTransactionManager(db), inject: [Database] },
    { provide: OutboxEventBus, useFactory: (db: Database) => new OutboxEventBus(db), inject: [Database] },
    { provide: CLOCK, useValue: systemClock satisfies Clock },
  ],
  exports: [Database, PgTransactionManager, OutboxEventBus, CLOCK],
})
export class SharedModule implements OnModuleDestroy {
  constructor(@Inject(Database) private readonly db: Database) {}

  onModuleDestroy(): Promise<void> {
    return this.db.close();
  }
}
