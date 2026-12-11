import { ANNA, useApi } from './api';

describe('security', () => {
  const api = useApi();

  it.each(["25' OR '1'='1", '25; DROP TABLE users', '0', '-1', 'abc', '99'])('rejects X-User-Id %p with 401', async (header) => {
    const res = await api.raw().get('/cart').set('X-User-Id', header);
    expect([res.status, res.body.error]).toEqual([401, 'UNAUTHENTICATED']);
  });

  it('returns JSON 404 for unknown routes', async () => {
    const res = await api.get('/admin', ANNA);
    expect([res.status, res.body.error]).toEqual([404, 'NOT_FOUND']);
  });

  it('never leaks internals on malformed JSON', async () => {
    const res = await api.raw().post('/cart/items').set('X-User-Id', ANNA).set('Content-Type', 'application/json').send('{"productId":');
    expect(res.status).toBe(400);
    expect(JSON.stringify(res.body)).not.toMatch(/at |node_modules|stack/);
  });
});
