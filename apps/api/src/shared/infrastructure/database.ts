import { AsyncLocalStorage } from 'node:async_hooks';
import { Pool, PoolClient, QueryResultRow } from 'pg';

/**
 * Thin wrapper around a pg Pool. Inside `transaction()` every query runs on the same client,
 * found through AsyncLocalStorage, so repositories never pass a connection around.
 */
export class Database {
  private readonly current = new AsyncLocalStorage<PoolClient>();

  constructor(private readonly pool: Pool) {}

  static connect(connectionString: string): Database {
    return new Database(new Pool({ connectionString }));
  }

  async query<R extends QueryResultRow = QueryResultRow>(sql: string, params: unknown[] = []): Promise<R[]> {
    const runner = this.current.getStore() ?? this.pool;
    return (await runner.query<R>(sql, params)).rows;
  }

  async one<R extends QueryResultRow = QueryResultRow>(sql: string, params: unknown[] = []): Promise<R | null> {
    return (await this.query<R>(sql, params))[0] ?? null;
  }

  inTransaction(): boolean {
    return this.current.getStore() !== undefined;
  }

  async transaction<T>(work: () => Promise<T>): Promise<T> {
    if (this.inTransaction()) return work(); // join the outer transaction
    const client = await this.pool.connect();
    try {
      await client.query('BEGIN');
      const result = await this.current.run(client, work);
      await client.query('COMMIT');
      return result;
    } catch (error) {
      await client.query('ROLLBACK');
      throw error;
    } finally {
      client.release();
    }
  }

  async nextId(sequence: string): Promise<number> {
    const row = await this.one<{ id: string }>('SELECT nextval($1::regclass) AS id', [sequence]);
    return Number(row?.id);
  }

  close(): Promise<void> {
    return this.pool.end();
  }
}
