import { Database } from '../../shared/infrastructure/database';

export class UserDirectory {
  constructor(private readonly db: Database) {}

  async exists(id: number): Promise<boolean> {
    return (await this.db.one('SELECT 1 FROM users WHERE id = $1', [id])) !== null;
  }
}
