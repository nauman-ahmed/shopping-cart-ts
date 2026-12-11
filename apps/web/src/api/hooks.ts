import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useSession } from './session';

/** Server state lives in TanStack Query. Every change invalidates exactly the data it affects. */

export const keys = {
  products: ['products'] as const,
  cart: (userId: number) => ['cart', userId] as const,
  orders: (userId: number) => ['orders', userId] as const,
  order: (userId: number, id: number) => ['orders', userId, id] as const,
};

/** The logged-in user's id, or 0 when logged out (queries that need a user are then disabled). */
function useUserId(): number {
  return useSession().user?.id ?? 0;
}

export function useProducts() {
  const { api } = useSession();
  return useQuery({ queryKey: keys.products, queryFn: api.products });
}

export function useCart() {
  const { api } = useSession();
  const userId = useUserId();
  return useQuery({ queryKey: keys.cart(userId), queryFn: api.cart, enabled: userId > 0 });
}

export function useOrders() {
  const { api } = useSession();
  const userId = useUserId();
  return useQuery({ queryKey: keys.orders(userId), queryFn: api.orders, enabled: userId > 0 });
}

export function useOrder(id: number) {
  const { api } = useSession();
  const userId = useUserId();
  return useQuery({ queryKey: keys.order(userId, id), queryFn: () => api.order(id), enabled: userId > 0 });
}

function useInvalidate() {
  const queryClient = useQueryClient();
  const userId = useUserId();
  return {
    cart: () => queryClient.invalidateQueries({ queryKey: keys.cart(userId) }),
    stockAndOrders: () =>
      Promise.all([
        queryClient.invalidateQueries({ queryKey: keys.products }),
        queryClient.invalidateQueries({ queryKey: keys.orders(userId) }),
      ]),
  };
}

export function useAddToCart() {
  const { api } = useSession();
  const invalidate = useInvalidate();
  return useMutation({
    mutationFn: ({ productId, quantity }: { productId: number; quantity: number }) => api.addToCart(productId, quantity),
    onSuccess: invalidate.cart,
  });
}

export function useChangeQuantity() {
  const { api } = useSession();
  const invalidate = useInvalidate();
  return useMutation({
    mutationFn: ({ itemId, quantity }: { itemId: number; quantity: number }) => api.changeQuantity(itemId, quantity),
    onSuccess: invalidate.cart,
  });
}

export function useRemoveItem() {
  const { api } = useSession();
  const invalidate = useInvalidate();
  return useMutation({ mutationFn: (itemId: number) => api.removeItem(itemId), onSuccess: invalidate.cart });
}

export function useClearCart() {
  const { api } = useSession();
  const invalidate = useInvalidate();
  return useMutation({ mutationFn: () => api.clearCart(), onSuccess: invalidate.cart });
}

export function useCheckout() {
  const { api } = useSession();
  const invalidate = useInvalidate();
  return useMutation({
    mutationFn: () => api.checkout(),
    onSuccess: () => Promise.all([invalidate.cart(), invalidate.stockAndOrders()]),
  });
}

export function usePay(orderId: number) {
  const { api } = useSession();
  const invalidate = useInvalidate();
  return useMutation({ mutationFn: (succeed: boolean) => api.pay(orderId, succeed), onSuccess: invalidate.stockAndOrders });
}
