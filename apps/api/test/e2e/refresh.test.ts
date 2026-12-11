import { ANNA, useApi } from './api';

/** Refresh tokens travel only in an httpOnly cookie and rotate on every use. */
describe('refresh tokens', () => {
  const api = useApi();

  const cookieOf = (res: { headers: Record<string, unknown> }) => {
    const header = ([] as string[]).concat((res.headers['set-cookie'] as string[] | undefined) ?? []).find((c) => c.startsWith('refresh_token='));
    if (!header) throw new Error('no refresh_token cookie was set');
    return { header, pair: header.split(';')[0] as string, value: (header.split(';')[0] as string).slice('refresh_token='.length) };
  };
  const login = async () => cookieOf(await api.raw().post('/auth/login').send(ANNA));
  const refresh = (pair?: string) => (pair ? api.raw().post('/auth/refresh').set('Cookie', pair) : api.raw().post('/auth/refresh'));

  it('login sets an httpOnly, SameSite=Strict cookie and keeps the token out of the body', async () => {
    const res = await api.raw().post('/auth/login').send(ANNA);
    const cookie = cookieOf(res);

    expect(cookie.header).toMatch(/HttpOnly/);
    expect(cookie.header).toMatch(/SameSite=Strict/);
    expect(cookie.header).toMatch(/Path=\//);
    expect(cookie.header).toMatch(/Max-Age=604800/);
    expect(cookie.value).toMatch(/^[A-Za-z0-9_-]{43}$/);
    expect(JSON.stringify(res.body)).not.toContain(cookie.value);
  });

  it('exchanges the cookie for a new access token and a new cookie', async () => {
    const first = await login();
    const res = await refresh(first.pair);

    expect(res.status).toBe(200);
    expect(res.body).toMatchObject({ tokenType: 'Bearer', expiresIn: 900, user: { id: 25 } });
    expect(cookieOf(res).value).not.toBe(first.value);
    const me = await api.raw().get('/auth/me').set('Authorization', `Bearer ${res.body.accessToken}`);
    expect(me.body.email).toBe('anna@example.com');
  });

  it('ends the session when an old refresh token is used again', async () => {
    const stolen = await login();
    const current = cookieOf(await refresh(stolen.pair));

    const reuse = await refresh(stolen.pair);
    expect(reuse.status).toBe(401);
    expect(reuse.body.error).toBe('INVALID_REFRESH_TOKEN');
    expect(cookieOf(reuse).header).toMatch(/Expires=Thu, 01 Jan 1970/); // cookie cleared

    expect((await refresh(current.pair)).status).toBe(401); // the newest token was revoked too
  });

  it('lets only one of two parallel refreshes with the same token win', async () => {
    const { pair } = await login();
    const statuses = (await Promise.all([refresh(pair), refresh(pair)])).map((r) => r.status).sort();
    expect(statuses).toEqual([200, 401]);
  });

  it('rejects a missing or made-up cookie', async () => {
    expect((await refresh()).body.error).toBe('INVALID_REFRESH_TOKEN');
    expect((await refresh('refresh_token=made-up')).status).toBe(401);
  });

  it('logout ends the session and clears the cookie', async () => {
    const { pair } = await login();
    const res = await api.raw().post('/auth/logout').set('Cookie', pair);

    expect(res.status).toBe(204);
    expect(cookieOf(res).header).toMatch(/Expires=Thu, 01 Jan 1970/);
    expect((await refresh(pair)).status).toBe(401);
  });

  it('logout without a session still succeeds', async () => {
    expect((await api.raw().post('/auth/logout')).status).toBe(204);
  });

  it('logging out one session keeps the others', async () => {
    const laptop = await login();
    const phone = await login();
    await api.raw().post('/auth/logout').set('Cookie', laptop.pair);
    expect((await refresh(phone.pair)).status).toBe(200);
  });
});
