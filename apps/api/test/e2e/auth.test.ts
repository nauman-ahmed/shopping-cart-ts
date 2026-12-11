import { ANNA, useApi } from './api';

describe('auth API', () => {
  const api = useApi();

  it('logs in with email and password and returns a Bearer token', async () => {
    const res = await api.raw().post('/auth/login').send(ANNA);

    expect(res.status).toBe(200);
    expect(res.body).toMatchObject({ tokenType: 'Bearer', expiresIn: 3600, user: { id: 25, name: 'Anna', email: 'anna@example.com' } });
    expect(res.body.accessToken.split('.')).toHaveLength(3);
    expect(JSON.stringify(res.body)).not.toContain('password');
  });

  it('accepts the email in any case', async () => {
    expect((await api.raw().post('/auth/login').send({ ...ANNA, email: ' Anna@Example.com ' })).status).toBe(200);
  });

  it.each([
    [{ email: ANNA.email, password: 'wrong' }],
    [{ email: 'nobody@example.com', password: ANNA.password }],
  ])('gives the same 401 for a wrong password or unknown email', async (body) => {
    const res = await api.raw().post('/auth/login').send(body);
    expect(res.status).toBe(401);
    expect(res.body).toEqual({ error: 'INVALID_CREDENTIALS', message: 'Email or password is wrong' });
  });

  it('validates the body', async () => {
    expect((await api.raw().post('/auth/login').send({ email: ANNA.email })).status).toBe(400);
  });

  it('GET /auth/me returns the logged-in user', async () => {
    const res = await api.get('/auth/me', ANNA);
    expect(res.body).toEqual({ id: 25, name: 'Anna', email: 'anna@example.com' });
  });
});
