import { describe, expect, it, vi } from 'vitest';
import { ApiError, createClient } from '../api/client';

const json = (status: number, body: unknown) =>
  new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } });

describe('API client', () => {
  it('sends the access token as a Bearer header with a JSON body', async () => {
    const fetchMock = vi.fn(async () => json(201, { id: 1 }));
    const api = createClient({ token: () => 'abc.def.ghi', fetchImpl: fetchMock as typeof fetch });

    await api.addToCart(101, 2);

    expect(fetchMock).toHaveBeenCalledWith('/api/cart/items', {
      method: 'POST',
      credentials: 'same-origin',
      headers: { Authorization: 'Bearer abc.def.ghi', 'Content-Type': 'application/json' },
      body: JSON.stringify({ productId: 101, quantity: 2 }),
    });
  });

  it('sends no Authorization header when logged out', async () => {
    const fetchMock = vi.fn(async () => json(200, []));
    await createClient({ token: () => null, fetchImpl: fetchMock as typeof fetch }).products();
    expect(fetchMock).toHaveBeenCalledWith('/api/products', expect.objectContaining({ headers: {} }));
  });

  it('turns error responses into ApiError with code and details', async () => {
    const api = createClient({
      token: () => 't',
      fetchImpl: (async () => json(409, { error: 'INSUFFICIENT_STOCK', message: 'Only 0 units are available.', productId: 103 })) as typeof fetch,
    });

    const error = await api.checkout().catch((e: unknown) => e);

    expect(error).toBeInstanceOf(ApiError);
    expect(error).toMatchObject({ status: 409, code: 'INSUFFICIENT_STOCK', details: { productId: 103 } });
  });

  it('renews an expired access token once and repeats the request', async () => {
    let token = 'expired';
    const fetchMock = vi.fn(async (_url: string, init: RequestInit) =>
      (init.headers as Record<string, string>).Authorization === 'Bearer fresh' ? json(200, { items: [] }) : json(401, { error: 'UNAUTHENTICATED', message: 'Log in' }),
    );
    const renewToken = vi.fn(async () => (token = 'fresh'));
    const api = createClient({ token: () => token, renewToken, fetchImpl: fetchMock as unknown as typeof fetch });

    await expect(api.cart()).resolves.toEqual({ items: [] });
    expect(renewToken).toHaveBeenCalledOnce();
    expect(fetchMock).toHaveBeenCalledTimes(2);
  });

  it('gives up when the session cannot be renewed', async () => {
    const renewToken = vi.fn(async () => null);
    const fetchMock = vi.fn(async () => json(401, { error: 'UNAUTHENTICATED', message: 'Log in' }));
    const api = createClient({ token: () => 'expired', renewToken, fetchImpl: fetchMock as typeof fetch });

    await expect(api.cart()).rejects.toMatchObject({ status: 401 });
    expect(fetchMock).toHaveBeenCalledOnce();
  });

  it('does not try to renew for a failed login', async () => {
    const renewToken = vi.fn(async () => 'fresh');
    const api = createClient({
      token: () => 'old',
      renewToken,
      fetchImpl: (async () => json(401, { error: 'INVALID_CREDENTIALS', message: 'Email or password is wrong' })) as typeof fetch,
    });

    await expect(api.login('a@example.com', 'x')).rejects.toMatchObject({ code: 'INVALID_CREDENTIALS' });
    expect(renewToken).not.toHaveBeenCalled();
  });

  it('handles 204 No Content', async () => {
    const api = createClient({ token: () => 't', fetchImpl: (async () => new Response(null, { status: 204 })) as typeof fetch });
    await expect(api.clearCart()).resolves.toBeUndefined();
  });
});
