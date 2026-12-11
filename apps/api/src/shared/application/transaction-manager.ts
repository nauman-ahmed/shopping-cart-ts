/** Runs work in one database transaction. Nested calls join the outer transaction. */
export interface TransactionManager {
  run<T>(work: () => Promise<T>): Promise<T>;
}
