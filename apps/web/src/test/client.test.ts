import { describe, expect, it, vi } from 'vitest';
import { ApiError, createClient } from '../api/client';

const json = (status: number, body: unknown) =>
  new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } });

describe('API client', () => {
  it('sends the current user and a JSON body', async () => {
    const fetchMock = vi.fn(async () => json(201, { id: 1 }));
    const api = createClient(() => 26, fetchMock as typeof fetch);

    await api.addToCart(101, 2);

    expect(fetchMock).toHaveBeenCalledWith('/api/cart/items', {
      method: 'POST',
      headers: { 'X-User-Id': '26', 'Content-Type': 'application/json' },
      body: JSON.stringify({ productId: 101, quantity: 2 }),
    });
  });

  it('turns error responses into ApiError with code and details', async () => {
    const api = createClient(() => 25, (async () =>
      json(409, { error: 'INSUFFICIENT_STOCK', message: 'Only 0 units are available.', productId: 103 })) as typeof fetch);

    const error = await api.checkout().catch((e: unknown) => e);

    expect(error).toBeInstanceOf(ApiError);
    expect(error).toMatchObject({ status: 409, code: 'INSUFFICIENT_STOCK', details: { productId: 103 } });
  });

  it('handles 204 No Content', async () => {
    const api = createClient(() => 25, (async () => new Response(null, { status: 204 })) as typeof fetch);
    await expect(api.clearCart()).resolves.toBeUndefined();
  });
});
