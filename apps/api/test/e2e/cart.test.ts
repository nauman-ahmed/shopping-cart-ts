import { ANNA, BEN, LAPTOP, MOUSE, useApi } from './api';

describe('cart API', () => {
  const api = useApi();

  it('lists products without login', async () => {
    const res = await api.get('/products');
    expect(res.status).toBe(200);
    expect(res.body[0]).toEqual({ id: 101, name: 'Wireless Mouse', price: 25, available: 50 });
  });

  it('needs a user for the cart', async () => {
    expect((await api.get('/cart')).status).toBe(401);
  });

  it('starts with an empty cart', async () => {
    const res = await api.get('/cart', ANNA);
    expect(res.body).toMatchObject({ items: [], subtotal: 0, shipping: 0, total: 0, currency: 'EUR' });
  });

  it('returns 201 for a new product and 200 when the same product is added again', async () => {
    const first = await api.post('/cart/items', ANNA, { productId: MOUSE, quantity: 2 });
    const second = await api.post('/cart/items', ANNA, { productId: MOUSE, quantity: 1 });

    expect(first.status).toBe(201);
    expect(second.status).toBe(200);
    expect(second.body).toMatchObject({ id: first.body.id, quantity: 3, subtotal: 75 });
  });

  it('calculates totals with 5 € shipping', async () => {
    await api.addToCart(ANNA, MOUSE, 2);
    await api.addToCart(ANNA, LAPTOP, 1);

    expect((await api.get('/cart', ANNA)).body).toMatchObject({ subtotal: 1049, shipping: 5, total: 1054 });
  });

  it.each([
    [{ productId: MOUSE, quantity: 0 }],
    [{ productId: MOUSE, quantity: 1.5 }],
    [{ productId: MOUSE, quantity: '2' }],
    [{ productId: 'abc', quantity: 1 }],
  ])('rejects invalid input %j with 400', async (body) => {
    const res = await api.post('/cart/items', ANNA, body);
    expect(res.status).toBe(400);
    expect(res.body.error).toBe('INVALID_INPUT');
  });

  it('returns 404 for an unknown product', async () => {
    const res = await api.post('/cart/items', ANNA, { productId: 999, quantity: 1 });
    expect([res.status, res.body.error]).toEqual([404, 'PRODUCT_NOT_FOUND']);
  });

  it('PATCH sets the absolute quantity; unknown items are 404', async () => {
    const item = await api.addToCart(ANNA, MOUSE, 2);

    expect((await api.patch(`/cart/items/${item.id}`, ANNA, { quantity: 5 })).body.quantity).toBe(5);
    expect((await api.patch('/cart/items/9999', ANNA, { quantity: 1 })).status).toBe(404);
  });

  it('deletes one item or clears the cart', async () => {
    const mouse = await api.addToCart(ANNA, MOUSE, 1);
    await api.addToCart(ANNA, LAPTOP, 1);

    expect((await api.delete(`/cart/items/${mouse.id}`, ANNA)).status).toBe(204);
    expect((await api.get('/cart', ANNA)).body.items).toHaveLength(1);
    expect((await api.delete('/cart/items', ANNA)).status).toBe(204);
    expect((await api.get('/cart', ANNA)).body.items).toHaveLength(0);
  });

  it("cannot change or delete someone else's cart item", async () => {
    const item = await api.addToCart(ANNA, MOUSE, 2);

    expect((await api.patch(`/cart/items/${item.id}`, BEN, { quantity: 9 })).status).toBe(404);
    await api.delete(`/cart/items/${item.id}`, BEN);
    expect((await api.get('/cart', ANNA)).body.items[0].quantity).toBe(2);
  });
});
