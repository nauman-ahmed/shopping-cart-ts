import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { INestApplication } from '@nestjs/common';
import { Client } from 'pg';
import request from 'supertest';

process.env.DATABASE_URL ??= 'postgres://localhost/shopping_cart_test';
process.env.JWT_SECRET ??= 'test-secret-that-is-long-enough-for-hs256';

import { createApp } from '../../src/app';

/** Demo accounts from db/schema.sql. Tests log in once and reuse the tokens. */
export const ANNA = { email: 'anna@example.com', password: 'anna-demo-password' };
export const BEN = { email: 'ben@example.com', password: 'ben-demo-password' };
type User = typeof ANNA;
export const MOUSE = 101;
export const LAPTOP = 102;
export const CABLE = 103;

const schema = readFileSync(join(__dirname, '..', '..', 'db', 'schema.sql'), 'utf8');

async function resetDatabase(): Promise<void> {
  const client = new Client({ connectionString: process.env.DATABASE_URL });
  await client.connect();
  await client.query(schema);
  await client.end();
}

/** Starts the real app against a fresh test database before every test. */
export function useApi() {
  let app: INestApplication;
  const tokens = new Map<User, string>();

  beforeAll(async () => {
    await resetDatabase(); // the users must exist before logging in, even on a brand-new database
    app = await createApp();
    await app.init();
    for (const user of [ANNA, BEN]) {
      const res = await request(app.getHttpServer()).post('/auth/login').send(user);
      if (res.status !== 200) throw new Error(`Test login failed for ${user.email}: ${res.status} ${JSON.stringify(res.body)}`);
      tokens.set(user, res.body.accessToken);
    }
  });

  beforeEach(resetDatabase);

  afterAll(() => app.close());

  const http = () => request(app.getHttpServer());
  const auth = (user: User) => `Bearer ${tokens.get(user)}`;

  return {
    get: (path: string, user?: User) => (user ? http().get(path).set('Authorization', auth(user)) : http().get(path)),
    post: (path: string, user: User, body?: object) => http().post(path).set('Authorization', auth(user)).send(body),
    patch: (path: string, user: User, body: object) => http().patch(path).set('Authorization', auth(user)).send(body),
    delete: (path: string, user: User) => http().delete(path).set('Authorization', auth(user)),
    raw: http,
    token: (user: User) => tokens.get(user) ?? '',
    addToCart: async (user: User, productId: number, quantity: number) =>
      (await http().post('/cart/items').set('Authorization', auth(user)).send({ productId, quantity })).body as { id: number },
  };
}
