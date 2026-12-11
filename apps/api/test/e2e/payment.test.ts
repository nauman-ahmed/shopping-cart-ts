import { ANNA, BEN, MOUSE, useApi } from './api';

describe('payment API', () => {
  const api = useApi();

  async function placeOrder(quantity = 2): Promise<number> {
    await api.addToCart(ANNA, MOUSE, quantity);
    return (await api.post('/checkout', ANNA)).body.orderId;
  }

  const stock = async () => ((await api.get('/products')).body as Array<{ id: number; available: number }>)[0]?.available;

  it('confirms the order after a successful payment', async () => {
    const orderId = await placeOrder();
    const res = await api.post(`/orders/${orderId}/payments`, ANNA, { succeed: true });

    expect(res.status).toBe(201);
    expect(res.body).toEqual({ orderId, paymentStatus: 'SUCCEEDED', orderStatus: 'CONFIRMED' });
    expect(await stock()).toBe(48);
  });

  it('cancels the order and releases the stock after a failed payment', async () => {
    const orderId = await placeOrder();
    const res = await api.post(`/orders/${orderId}/payments`, ANNA, { succeed: false });

    expect(res.body).toMatchObject({ paymentStatus: 'FAILED', orderStatus: 'CANCELLED' });
    expect(await stock()).toBe(50);
  });

  it('cannot pay twice', async () => {
    const orderId = await placeOrder();
    await api.post(`/orders/${orderId}/payments`, ANNA, {});

    const res = await api.post(`/orders/${orderId}/payments`, ANNA, {});
    expect([res.status, res.body.error]).toEqual([409, 'INVALID_ORDER_STATE']);
  });

  it("cannot pay someone else's order (404, so ids are not revealed)", async () => {
    const orderId = await placeOrder();
    expect((await api.post(`/orders/${orderId}/payments`, BEN, {})).status).toBe(404);
  });
});
