import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { INestApplication } from '@nestjs/common';
import request from 'supertest';
import { useApi } from './api';
import { createApp } from '../../src/app';
import { serveWebApp } from '../../src/http/web-app';

/** The Docker image serves the React build and the API from one server. */
describe('Hosting the web app next to the API', () => {
  useApi(); // resets the test database
  let app: INestApplication;
  let dist: string;
  const http = () => request(app.getHttpServer());
  const page = (path: string) => http().get(path).set('Accept', 'text/html,application/xhtml+xml');

  beforeAll(async () => {
    dist = mkdtempSync(join(tmpdir(), 'shop-web-'));
    mkdirSync(join(dist, 'assets'));
    writeFileSync(join(dist, 'index.html'), '<div id="root">shop</div>');
    writeFileSync(join(dist, 'assets', 'app.js'), 'console.log("shop")');
    app = await createApp();
    serveWebApp(app, dist);
    await app.init();
  });

  afterAll(async () => {
    await app.close();
    rmSync(dist, { recursive: true, force: true });
  });

  it('serves the React app and its files', async () => {
    expect((await page('/')).text).toContain('shop');
    const js = await http().get('/assets/app.js');
    expect(js.status).toBe(200);
    expect(js.headers['content-type']).toContain('javascript');
  });

  it('answers a reloaded frontend route with index.html', async () => {
    const res = await page('/orders/7');
    expect(res.status).toBe(200);
    expect(res.text).toContain('id="root"');
  });

  it('serves the API under /api, as the frontend calls it', async () => {
    const res = await http().get('/api/products');
    expect(res.status).toBe(200);
    expect(res.body).toHaveLength(3);

    const login = await http().post('/api/auth/login').send({ email: 'anna@example.com', password: 'wrong' });
    expect(login.status).toBe(401);
  });

  it('keeps the docs and the unprefixed API working', async () => {
    expect((await page('/docs')).text).toContain('swagger');
    expect((await http().get('/docs/openapi.json')).body.openapi).toMatch(/^3\./);
    expect((await http().get('/products').set('Accept', 'application/json')).body).toHaveLength(3);
    expect((await http().get('/health')).body).toEqual({ status: 'ok' });
  });

  it('still returns API errors for unknown API paths', async () => {
    const res = await http().get('/api/nope');
    expect(res.status).toBe(404);
    expect(res.body.error).toBeDefined();
  });

  it('refuses a WEB_DIST without a build', () => {
    expect(() => serveWebApp(app, join(dist, 'assets'))).toThrow(/index.html/);
  });
});
