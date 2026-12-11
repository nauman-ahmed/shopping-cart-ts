import { Global, Inject, Module, OnModuleDestroy } from '@nestjs/common';
import { CustomerGuard } from '../http/current-customer';
import { UserDirectory } from '../identity/infrastructure/user-directory';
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
    { provide: UserDirectory, useFactory: (db: Database) => new UserDirectory(db), inject: [Database] },
    CustomerGuard,
  ],
  exports: [Database, PgTransactionManager, OutboxEventBus, CLOCK, UserDirectory, CustomerGuard],
})
export class SharedModule implements OnModuleDestroy {
  constructor(@Inject(Database) private readonly db: Database) {}

  onModuleDestroy(): Promise<void> {
    return this.db.close();
  }
}
