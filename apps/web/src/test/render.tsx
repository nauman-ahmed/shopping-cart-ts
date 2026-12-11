import { QueryClient } from '@tanstack/react-query';
import { render } from '@testing-library/react';
import { createMemoryRouter, RouterProvider } from 'react-router-dom';
import { ApiError, type ApiClient } from '../api/client';
import { Providers, routes } from '../App';
import type { Cart } from '../api/types';

export const emptyCart: Cart = { cartId: 1, items: [], subtotal: 0, shipping: 0, total: 0, currency: 'EUR' };

export const annaSession = (email = 'anna@example.com') => ({
  accessToken: 'header.payload.signature',
  tokenType: 'Bearer' as const,
  expiresIn: 900,
  user: { id: 25, name: 'Anna', email },
});

export const noSession = async (): Promise<never> => {
  throw new ApiError(401, 'INVALID_REFRESH_TOKEN', 'The session has expired or was ended; log in again');
};

/** A fake API: every method resolves to something harmless unless the test overrides it. */
export function fakeApi(overrides: Partial<ApiClient> = {}): ApiClient {
  return {
    login: async (email) => annaSession(email),
    refresh: async () => annaSession(),
    logout: async () => undefined,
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

/**
 * Renders the whole app at `path`. By default Anna is already logged in: the app restores her
 * session on startup through api.refresh(), as it does with the refresh cookie in the browser.
 */
export function renderApp(path: string, api: ApiClient, { loggedIn = true } = {}) {
  if (!loggedIn) api = { ...api, refresh: noSession };
  const router = createMemoryRouter(routes, { initialEntries: [path] });
  const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false }, mutations: { retry: false } } });
  render(
    <Providers api={api} queryClient={queryClient}>
      <RouterProvider router={router} />
    </Providers>,
  );
  return { router };
}
