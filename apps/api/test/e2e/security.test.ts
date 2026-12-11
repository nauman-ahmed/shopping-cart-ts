import jwt from 'jsonwebtoken';
import { ANNA, useApi } from './api';

describe('security', () => {
  const api = useApi();
  const secret = () => process.env.JWT_SECRET ?? '';
  const withToken = (token: string) => api.raw().get('/cart').set('Authorization', `Bearer ${token}`);

  it('rejects requests without a token', async () => {
    const res = await api.raw().get('/cart');
    expect([res.status, res.body.error]).toEqual([401, 'UNAUTHENTICATED']);
  });

  it('no longer trusts the old X-User-Id header', async () => {
    expect((await api.raw().get('/cart').set('X-User-Id', '25')).status).toBe(401);
  });

  it.each([
    ['garbage', 'not-a-jwt'],
    ['wrong signature', () => jwt.sign({}, 'another-secret-that-is-long-enough!!', { subject: '25', issuer: 'shop-api' })],
    ['expired', () => jwt.sign({ exp: Math.floor(Date.now() / 1000) - 60 }, secret(), { subject: '25', issuer: 'shop-api' })],
    ['wrong issuer', () => jwt.sign({}, secret(), { subject: '25', issuer: 'someone-else' })],
    ['unknown user', () => jwt.sign({}, secret(), { subject: '999', issuer: 'shop-api' })],
    ['alg none', () => jwt.sign({}, '', { algorithm: 'none', subject: '25', issuer: 'shop-api' })],
  ])('rejects a token that is %s', async (_, token) => {
    const res = await withToken(typeof token === 'function' ? token() : token);
    expect([res.status, res.body.error]).toEqual([401, 'UNAUTHENTICATED']);
  });

  it('returns JSON 404 for unknown routes', async () => {
    const res = await api.get('/admin', ANNA);
    expect([res.status, res.body.error]).toEqual([404, 'NOT_FOUND']);
  });

  it('never leaks internals on malformed JSON', async () => {
    const res = await api
      .raw()
      .post('/cart/items')
      .set('Authorization', `Bearer ${api.token(ANNA)}`)
      .set('Content-Type', 'application/json')
      .send('{"productId":');
    expect(res.status).toBe(400);
    expect(JSON.stringify(res.body)).not.toMatch(/at |node_modules|stack/);
  });
});
