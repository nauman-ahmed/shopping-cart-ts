import type { Cart, CartItem, OrderDetail, OrderSummary, PaymentResult, PlacedOrder, Product } from './types';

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

export function createClient(userId: () => number, fetchImpl: typeof fetch = (...args) => fetch(...args)) {
  async function request<T>(method: string, path: string, body?: unknown): Promise<T> {
    const response = await fetchImpl(`${BASE}${path}`, {
      method,
      headers: {
        'X-User-Id': String(userId()),
        ...(body === undefined ? {} : { 'Content-Type': 'application/json' }),
      },
      body: body === undefined ? undefined : JSON.stringify(body),
    });

    if (response.status === 204) return undefined as T;
    const json = await response.json().catch(() => null);
    if (!response.ok) {
      const { error = 'HTTP_ERROR', message = response.statusText, ...details } = (json ?? {}) as Record<string, unknown>;
      throw new ApiError(response.status, String(error), String(message), details);
    }
    return json as T;
  }

  return {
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
