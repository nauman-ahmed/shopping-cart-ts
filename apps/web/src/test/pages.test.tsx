import { screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';
import { ApiError } from '../api/client';
import type { Cart } from '../api/types';
import { fakeApi, renderApp } from './render';

const cartWithMouse: Cart = {
  cartId: 1,
  items: [{ id: 7, productId: 101, productName: 'Wireless Mouse', quantity: 2, unitPrice: 25, subtotal: 50 }],
  subtotal: 50,
  shipping: 5,
  total: 55,
  currency: 'EUR',
};

describe('products page', () => {
  it('lists products, disables sold-out ones and adds the chosen quantity', async () => {
    const addToCart = vi.fn(fakeApi().addToCart);
    renderApp(
      '/',
      fakeApi({
        addToCart,
        products: async () => [
          { id: 101, name: 'Wireless Mouse', price: 25, available: 50 },
          { id: 103, name: 'USB-C Cable', price: 9, available: 0 },
        ],
      }),
    );

    expect(await screen.findByText('Out of stock')).toBeInTheDocument();
    const [mouseAdd, cableAdd] = screen.getAllByRole('button', { name: 'Add to cart' });
    expect(cableAdd).toBeDisabled();

    await userEvent.click(screen.getAllByRole('button', { name: 'Increase quantity' })[0]!);
    await userEvent.click(mouseAdd!);

    expect(addToCart).toHaveBeenCalledWith(101, 2);
    expect(await screen.findByRole('status')).toHaveTextContent('Added.');
  });
});

describe('cart page', () => {
  it('shows lines and totals', async () => {
    renderApp('/cart', fakeApi({ cart: async () => cartWithMouse }));

    expect(await screen.findByText('Wireless Mouse')).toBeInTheDocument();
    const summary = screen.getByRole('complementary', { name: 'Order summary' });
    expect(summary).toHaveTextContent('50,00 €');
    expect(summary).toHaveTextContent('55,00 €');
  });

  it('goes to the new order after checkout', async () => {
    const { router } = renderApp(
      '/cart',
      fakeApi({ cart: async () => cartWithMouse, checkout: async () => ({ orderId: 42, status: 'PENDING_PAYMENT', total: 55, currency: 'EUR' }) }),
    );

    await userEvent.click(await screen.findByRole('button', { name: 'Checkout' }));

    await waitFor(() => expect(router.state.location.pathname).toBe('/orders/42'));
  });

  it('explains a failed checkout', async () => {
    renderApp(
      '/cart',
      fakeApi({
        cart: async () => cartWithMouse,
        checkout: async () => {
          throw new ApiError(409, 'INSUFFICIENT_STOCK', 'Only 0 units are available.');
        },
      }),
    );

    await userEvent.click(await screen.findByRole('button', { name: 'Checkout' }));

    expect(await screen.findByRole('alert')).toHaveTextContent('Not enough stock: Only 0 units are available.');
  });
});

describe('order page', () => {
  it('pays a pending order', async () => {
    const pay = vi.fn(fakeApi().pay);
    renderApp(
      '/orders/42',
      fakeApi({
        pay,
        order: async () => ({
          id: 42,
          status: 'PENDING_PAYMENT',
          items: [{ productId: 101, productName: 'Wireless Mouse', unitPrice: 25, quantity: 2 }],
          subtotal: 50,
          shipping: 5,
          total: 55,
          currency: 'EUR',
          createdAt: '2026-12-11T10:00:00Z',
        }),
      }),
    );

    await userEvent.click(await screen.findByRole('button', { name: /^Pay 55,00/ }));

    expect(pay).toHaveBeenCalledWith(42, true);
  });
});
