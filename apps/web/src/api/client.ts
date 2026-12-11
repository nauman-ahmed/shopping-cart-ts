import type { Cart, CartItem, LoginResult, OrderDetail, OrderSummary, PaymentResult, PlacedOrder, Product } from './types';

/** An error response from the API: { error: "INSUFFICIENT_STOCK", message: "...", ...details }. */
export class ApiError extends Error {
  constructor(
    readonly status: number,
    readonly code: string,
    message: string,
    readonly details: Record<string, unknown> = {},
  ) {
    super(message);
    this.name = 'ApiError';
  }
}

const BASE = import.meta.env.VITE_API_URL ?? '/api';

export interface ClientOptions {
  token: () => string | null;
  /**
   * Called when the API rejects the access token (it lives only 15 minutes). Returns a new token,
   * normally from POST /auth/refresh, and the request is sent once more; null means logged out.
   */
  renewToken?: () => Promise<string | null>;
  fetchImpl?: typeof fetch;
}

export function createClient({ token, renewToken, fetchImpl = (...args) => fetch(...args) }: ClientOptions) {
  async function request<T>(method: string, path: string, body?: unknown, retried = false): Promise<T> {
    const accessToken = token();
    const response = await fetchImpl(`${BASE}${path}`, {
      method,
      credentials: 'same-origin', // sends the httpOnly refresh cookie to /auth/refresh and /auth/logout
      headers: {
        ...(accessToken ? { Authorization: `Bearer ${accessToken}` } : {}),
        ...(body === undefined ? {} : { 'Content-Type': 'application/json' }),
      },
      body: body === undefined ? undefined : JSON.stringify(body),
    });

    if (response.status === 401 && accessToken && !retried && renewToken && !path.startsWith('/auth/')) {
      const renewed = await renewToken();
      if (renewed) return request<T>(method, path, body, true);
    }

    if (response.status === 204) return undefined as T;
    const json = await response.json().catch(() => null);
    if (!response.ok) {
      const { error = 'HTTP_ERROR', message = response.statusText, ...details } = (json ?? {}) as Record<string, unknown>;
      throw new ApiError(response.status, String(error), String(message), details);
    }
    return json as T;
  }

  return {
    login: (email: string, password: string) => request<LoginResult>('POST', '/auth/login', { email, password }),
    /** Uses the httpOnly refresh cookie; the server rotates it. */
    refresh: () => request<LoginResult>('POST', '/auth/refresh'),
    logout: () => request<void>('POST', '/auth/logout'),
    products: () => request<Product[]>('GET', '/products'),
    cart: () => request<Cart>('GET', '/cart'),
    addToCart: (productId: number, quantity: number) => request<CartItem>('POST', '/cart/items', { productId, quantity }),
    changeQuantity: (itemId: number, quantity: number) => request<CartItem>('PATCH', `/cart/items/${itemId}`, { quantity }),
    removeItem: (itemId: number) => request<void>('DELETE', `/cart/items/${itemId}`),
    clearCart: () => request<void>('DELETE', '/cart/items'),
    checkout: () => request<PlacedOrder>('POST', '/checkout'),
    orders: async () => (await request<{ data: OrderSummary[] }>('GET', '/orders')).data,
    order: (id: number) => request<OrderDetail>('GET', `/orders/${id}`),
    pay: (orderId: number, succeed: boolean) => request<PaymentResult>('POST', `/orders/${orderId}/payments`, { succeed }),
  };
}

export type ApiClient = ReturnType<typeof createClient>;
