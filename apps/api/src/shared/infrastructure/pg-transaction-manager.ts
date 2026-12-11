import { TransactionManager } from '../application/transaction-manager';
import { Database } from './database';

export class PgTransactionManager implements TransactionManager {
  constructor(private readonly db: Database) {}

  run<T>(work: () => Promise<T>): Promise<T> {
    return this.db.transaction(work);
  }
}
