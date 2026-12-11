import { z } from 'zod';
import { CartItemResponse, CartResponse } from '../../src/cart/ui/cart.schemas';
import { ProductListResponse } from '../../src/catalog/ui/product.schemas';
import { HealthResponse } from '../../src/http/health.controller';
import { ErrorBody } from '../../src/http/openapi';
import { LoginResponse, UserResponse } from '../../src/identity/ui/auth.schemas';
import { OrderDetailResponse, OrderListResponse, PlacedOrderResponse } from '../../src/ordering/ui/order.schemas';
import { PaymentResponse } from '../../src/payment/ui/payment.schemas';
import { ANNA, CABLE, MOUSE, useApi } from './api';

/**
 * The OpenAPI docs are generated from these Zod schemas. The schemas are strict, so a field that
 * is added, removed or renamed in a response without updating the docs makes these tests fail.
 */
describe('API contract (responses match the OpenAPI docs)', () => {
  const api = useApi();

  const matches = (schema: z.ZodType, body: unknown) => {
    const result = schema.safeParse(body);
    if (!result.success) throw new Error(`Response does not match the documented schema:\n${z.prettifyError(result.error)}`);
  };

  it('documents every route', async () => {
    const doc = (await api.raw().get('/docs/openapi.json')).body;
    const routes = Object.entries(doc.paths as Record<string, object>).flatMap(([path, ops]) => Object.keys(ops).map((m) => `${m.toUpperCase()} ${path}`));

    expect(routes.sort()).toEqual(
      [
        'POST /auth/login',
        'POST /auth/refresh',
        'POST /auth/logout',
        'GET /auth/me',
        'GET /health',
        'GET /products',
        'GET /cart',
        'POST /cart/items',
        'DELETE /cart/items',
        'PATCH /cart/items/{id}',
        'DELETE /cart/items/{id}',
        'POST /checkout',
        'GET /orders',
        'GET /orders/{id}',
        'POST /orders/{id}/payments',
      ].sort(),
    );
  });

  it('the happy path returns exactly the documented shapes', async () => {
    const login = await api.raw().post('/auth/login').send(ANNA);
    matches(LoginResponse, login.body);
    const cookie = String(login.headers['set-cookie']?.[0]).split(';')[0] as string;
    matches(LoginResponse, (await api.raw().post('/auth/refresh').set('Cookie', cookie)).body);
    matches(UserResponse, (await api.get('/auth/me', ANNA)).body);
    matches(HealthResponse, (await api.raw().get('/health')).body);
    matches(ProductListResponse, (await api.get('/products')).body);

    const added = await api.post('/cart/items', ANNA, { productId: MOUSE, quantity: 2 });
    matches(CartItemResponse, added.body);
    matches(CartItemResponse, (await api.patch(`/cart/items/${added.body.id}`, ANNA, { quantity: 3 })).body);
    matches(CartResponse, (await api.get('/cart', ANNA)).body);

    const placed = await api.post('/checkout', ANNA);
    matches(PlacedOrderResponse, placed.body);
    matches(OrderListResponse, (await api.get('/orders', ANNA)).body);
    matches(OrderDetailResponse, (await api.get(`/orders/${placed.body.orderId}`, ANNA)).body);
    matches(PaymentResponse, (await api.post(`/orders/${placed.body.orderId}/payments`, ANNA, {})).body);
  });

  it('errors use the documented error shape', async () => {
    await api.addToCart(ANNA, CABLE, 1);
    const res = await api.post('/checkout', ANNA);
    expect(res.status).toBe(409);
    matches(ErrorBody, res.body);
  });
});
