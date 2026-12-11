import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { Client } from 'pg';

/** Recreates all tables and the demo data. Usage: DATABASE_URL=... npm run db:reset */
async function main(): Promise<void> {
  const client = new Client({ connectionString: process.env.DATABASE_URL ?? 'postgres://localhost/shopping_cart' });
  await client.connect();
  await client.query(readFileSync(join(__dirname, '..', 'db', 'schema.sql'), 'utf8'));
  await client.end();
  console.log('Database reset with demo data');
}

void main();
