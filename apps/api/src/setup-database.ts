import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { Client } from 'pg';

const SCHEMA = join(__dirname, '..', 'db', 'schema.sql');

/**
 * Creates the tables and the demo data, controlled by DB_SETUP:
 * - `if-empty`: only on a database without tables, so restarts keep orders and carts
 * - `reset`: always start from the demo data (handy for a public demo)
 * - unset: do nothing (tests and local development use `npm run db:reset`)
 */
export async function setupDatabase(connectionString: string, mode = process.env.DB_SETUP): Promise<void> {
  if (!mode) return;
  if (mode !== 'if-empty' && mode !== 'reset') throw new Error(`DB_SETUP must be "if-empty" or "reset", got "${mode}"`);

  const client = new Client({ connectionString });
  await client.connect();
  try {
    const existing = await client.query<{ found: string | null }>(`SELECT to_regclass('public.products') AS found`);
    if (mode === 'reset' || existing.rows[0]?.found == null) {
      await client.query(readFileSync(SCHEMA, 'utf8'));
      console.log('Database created with demo data');
    }
  } finally {
    await client.end();
  }
}
