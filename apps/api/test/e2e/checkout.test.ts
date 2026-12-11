import { ANNA, BEN, CABLE, LAPTOP, MOUSE, useApi } from './api';

describe('checkout and orders API', () => {
  const api = useApi();
  const available = async (productId: number) =>
    ((await api.get('/products')).body as Array<{ id: number; available: number }>).find((p) => p.id === productId)?.available;

  it('creates a pending order, reserves stock and empties the cart', async () => {
    await api.addToCart(ANNA, MOUSE, 2);

    const res = await api.post('/checkout', ANNA);

    expect(res.status).toBe(201);
    expect(res.body).toMatchObject({ status: 'PENDING_PAYMENT', total: 55, currency: 'EUR' });
    expect(await available(MOUSE)).toBe(48);
    expect((await api.get('/cart', ANNA)).body.items).toEqual([]);
  });

  it('rejects an empty cart', async () => {
    const res = await api.post('/checkout', ANNA);
    expect([res.status, res.body.error]).toEqual([400, 'EMPTY_CART']);
  });

  it('returns 409 when out of stock and reserves nothing', async () => {
    await api.addToCart(ANNA, MOUSE, 2);
    await api.addToCart(ANNA, CABLE, 1);

    const res = await api.post('/checkout', ANNA);

    expect(res.status).toBe(409);
    expect(res.body).toEqual({
      error: 'INSUFFICIENT_STOCK',
      message: 'Only 0 units are available.',
      productId: CABLE,
      requestedQuantity: 1,
      availableQuantity: 0,
    });
    expect(await available(MOUSE)).toBe(50); // the whole transaction rolled back
    expect((await api.get('/cart', ANNA)).body.items).toHaveLength(2);
    expect((await api.get('/orders', ANNA)).body.data).toEqual([]);
  });

  it('sells the last laptop only once', async () => {
    await api.addToCart(ANNA, LAPTOP, 1);
    await api.addToCart(BEN, LAPTOP, 1);

    expect((await api.post('/checkout', ANNA)).status).toBe(201);
    expect((await api.post('/checkout', BEN)).status).toBe(409);
  });

  it('two parallel checkouts for the last laptop: exactly one wins', async () => {
    await api.addToCart(ANNA, LAPTOP, 1);
    await api.addToCart(BEN, LAPTOP, 1);

    const results = await Promise.all([api.post('/checkout', ANNA), api.post('/checkout', BEN)]);

    expect(results.map((r) => r.status).sort()).toEqual([201, 409]);
    expect(await available(LAPTOP)).toBe(0);
  });

  it('lists only my orders and shows the price snapshot', async () => {
    await api.addToCart(ANNA, MOUSE, 2);
    const { orderId } = (await api.post('/checkout', ANNA)).body;

    expect((await api.get('/orders', ANNA)).body.data).toHaveLength(1);
    expect((await api.get('/orders', BEN)).body.data).toHaveLength(0);
    expect((await api.get(`/orders/${orderId}`, ANNA)).body).toMatchObject({
      items: [{ productId: MOUSE, productName: 'Wireless Mouse', unitPrice: 25, quantity: 2 }],
      subtotal: 50,
      shipping: 5,
      total: 55,
    });
  });

  it("returns 403 for someone else's order and 404 for unknown ones", async () => {
    await api.addToCart(ANNA, MOUSE, 1);
    const { orderId } = (await api.post('/checkout', ANNA)).body;

    expect((await api.get(`/orders/${orderId}`, BEN)).status).toBe(403);
    expect((await api.get('/orders/9999', ANNA)).status).toBe(404);
    expect((await api.get('/orders/abc', ANNA)).status).toBe(404);
  });
});
