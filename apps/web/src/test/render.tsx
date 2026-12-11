import { QueryClient } from '@tanstack/react-query';
import { render } from '@testing-library/react';
import { createMemoryRouter, RouterProvider } from 'react-router-dom';
import type { ApiClient } from '../api/client';
import { Providers, routes } from '../App';
import type { Cart } from '../api/types';

export const emptyCart: Cart = { cartId: 1, items: [], subtotal: 0, shipping: 0, total: 0, currency: 'EUR' };

/** A fake API: every method resolves to something harmless unless the test overrides it. */
export function fakeApi(overrides: Partial<ApiClient> = {}): ApiClient {
  return {
    login: async (email) => ({
      accessToken: 'header.payload.signature',
      tokenType: 'Bearer',
      expiresIn: 3600,
      user: { id: 25, name: 'Anna', email },
    }),
    products: async () => [],
    cart: async () => emptyCart,
    addToCart: async () => ({ id: 1, productId: 101, productName: 'Wireless Mouse', quantity: 1, unitPrice: 25, subtotal: 25 }),
    changeQuantity: async () => ({ id: 1, productId: 101, productName: 'Wireless Mouse', quantity: 1, unitPrice: 25, subtotal: 25 }),
    removeItem: async () => undefined,
    clearCart: async () => undefined,
    checkout: async () => ({ orderId: 1, status: 'PENDING_PAYMENT', total: 0, currency: 'EUR' }),
    orders: async () => [],
    order: async () => {
      throw new Error('not stubbed');
    },
    pay: async () => ({ orderId: 1, paymentStatus: 'SUCCEEDED', orderStatus: 'CONFIRMED' }),
    ...overrides,
  };
}

/** Renders the whole app at `path`. By default Anna is already logged in. */
export function renderApp(path: string, api: ApiClient, { loggedIn = true } = {}) {
  sessionStorage.clear();
  if (loggedIn) {
    sessionStorage.setItem(
      'shop.session',
      JSON.stringify({ token: 'test-token', user: { id: 25, name: 'Anna', email: 'anna@example.com' }, expiresAt: Date.now() + 60_000 }),
    );
  }
  const router = createMemoryRouter(routes, { initialEntries: [path] });
  const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false }, mutations: { retry: false } } });
  render(
    <Providers api={api} queryClient={queryClient}>
      <RouterProvider router={router} />
    </Providers>,
  );
  return { router };
}
