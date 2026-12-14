import { Client } from 'pg';
import { ANNA, useApi } from './api';

/** Failed logins are limited: 5 per email and IP address, 20 per IP address, in 15 minutes. */
describe('login rate limiting', () => {
  const api = useApi();
  const attempt = (password: string, email = ANNA.email, headers: Record<string, string> = {}) =>
    api.raw().post('/auth/login').set(headers).send({ email, password });

  it('answers 429 with Retry-After after 5 failed logins', async () => {
    for (let i = 0; i < 5; i++) expect((await attempt('wrong')).status).toBe(401);

    const blocked = await attempt(ANNA.password); // even the right password is refused now
    expect(blocked.status).toBe(429);
    expect(blocked.body).toMatchObject({ error: 'TOO_MANY_LOGIN_ATTEMPTS', message: 'Too many failed logins. Try again in 15 minutes.' });
    expect(blocked.body.retryAfterSeconds).toBeGreaterThan(890);
    expect(blocked.headers['retry-after']).toBe(String(blocked.body.retryAfterSeconds));
  });

  it('gives an unknown email exactly the same limit, so it reveals nothing', async () => {
    const statuses = [];
    for (let i = 0; i < 6; i++) statuses.push((await attempt('wrong', 'nobody@example.com')).status);
    expect(statuses).toEqual([401, 401, 401, 401, 401, 429]);
  });

  it('cannot be raced: of 12 parallel wrong passwords only 5 are checked', async () => {
    const statuses = (await Promise.all(Array.from({ length: 12 }, () => attempt('wrong')))).map((r) => r.status);
    expect(statuses.filter((s) => s === 401)).toHaveLength(5);
    expect(statuses.filter((s) => s === 429)).toHaveLength(7);
  });

  it('ignores a faked X-Forwarded-For header unless a proxy is configured', async () => {
    for (let i = 0; i < 5; i++) await attempt('wrong', ANNA.email, { 'X-Forwarded-For': `10.0.0.${i}` });
    expect((await attempt('wrong', ANNA.email, { 'X-Forwarded-For': '10.0.0.99' })).status).toBe(429);
  });

  it('a successful login resets the count for that account', async () => {
    for (let i = 0; i < 4; i++) await attempt('wrong');
    expect((await attempt(ANNA.password)).status).toBe(200);
    for (let i = 0; i < 4; i++) expect((await attempt('wrong')).status).toBe(401);
  });

  it('limits one IP address trying many emails', async () => {
    for (let i = 0; i < 20; i++) await attempt('password123', `user${i}@example.com`);
    expect((await attempt(ANNA.password)).status).toBe(429);
  });

  it('stores only email, IP address and time of a failure, never the password', async () => {
    await attempt('my-secret-guess');
    const db = new Client({ connectionString: process.env.DATABASE_URL });
    await db.connect();
    const { rows } = await db.query('SELECT * FROM login_failures');
    await db.end();

    expect(rows).toHaveLength(1);
    expect(Object.keys(rows[0]).sort()).toEqual(['email', 'failed_at', 'id', 'ip']);
    expect(JSON.stringify(rows)).not.toContain('my-secret-guess');
  });

  it('documents the 429 answer', async () => {
    const doc = (await api.raw().get('/docs/openapi.json')).body;
    expect(doc.paths['/auth/login'].post.responses['429']).toBeDefined();
  });
});
