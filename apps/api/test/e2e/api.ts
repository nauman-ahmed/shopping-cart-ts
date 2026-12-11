import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { INestApplication } from '@nestjs/common';
import { Client } from 'pg';
import request from 'supertest';

process.env.DATABASE_URL ??= 'postgres://localhost/shopping_cart_test';

import { createApp } from '../../src/app';

export const ANNA = '25';
export const BEN = '26';
export const MOUSE = 101;
export const LAPTOP = 102;
export const CABLE = 103;

const schema = readFileSync(join(__dirname, '..', '..', 'db', 'schema.sql'), 'utf8');

/** Starts the real app against a fresh test database before every test. */
export function useApi() {
  let app: INestApplication;

  beforeAll(async () => {
    app = await createApp();
    await app.init();
  });

  beforeEach(async () => {
    const client = new Client({ connectionString: process.env.DATABASE_URL });
    await client.connect();
    await client.query(schema);
    await client.end();
  });

  afterAll(() => app.close());

  const http = () => request(app.getHttpServer());

  return {
    get: (path: string, user?: string) => (user ? http().get(path).set('X-User-Id', user) : http().get(path)),
    post: (path: string, user: string, body?: object) => http().post(path).set('X-User-Id', user).send(body),
    patch: (path: string, user: string, body: object) => http().patch(path).set('X-User-Id', user).send(body),
    delete: (path: string, user: string) => http().delete(path).set('X-User-Id', user),
    raw: http,
    addToCart: async (user: string, productId: number, quantity: number) =>
      (await http().post('/cart/items').set('X-User-Id', user).send({ productId, quantity })).body as { id: number },
  };
}
