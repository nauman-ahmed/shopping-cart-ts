import { ConcurrencyConflict } from '../domain/domain-error';
import { Database } from './database';

/**
 * Optimistic locking without a version field on the entity: the repository remembers which
 * version it loaded, and the UPDATE only succeeds if nobody changed the row in between.
 */
export class VersionTracker<T extends object> {
  private readonly versions = new WeakMap<T, number>();

  constructor(
    private readonly db: Database,
    private readonly table: string,
    private readonly idColumn: string,
    private readonly label: string,
  ) {}

  remember(entity: T, version: number): void {
    this.versions.set(entity, version);
  }

  isKnown(entity: T): boolean {
    return this.versions.has(entity);
  }

  /** Runs `UPDATE ... SET <assignments>, version = version + 1 WHERE id AND version` and checks one row changed. */
  async update(entity: T, id: number, assignments: string, params: unknown[]): Promise<void> {
    const version = this.versions.get(entity);
    if (version === undefined) throw new Error(`${this.label} ${id} was not loaded by this repository`);
    const n = params.length;
    const rows = await this.db.query(
      `UPDATE ${this.table} SET ${assignments}, version = version + 1 WHERE ${this.idColumn} = $${n + 1} AND version = $${n + 2} RETURNING version`,
      [...params, id, version],
    );
    if (rows.length !== 1) throw ConcurrencyConflict.for(this.label, id);
    this.versions.set(entity, version + 1);
  }
}
