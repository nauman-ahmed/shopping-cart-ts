import { screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';
import { ApiError } from '../api/client';
import { fakeApi, renderApp } from './render';

describe('login', () => {
  it('sends logged-out visitors to the login page and back after logging in', async () => {
    const login = vi.fn(fakeApi().login);
    const { router } = renderApp('/orders', fakeApi({ login }), { loggedIn: false });

    expect(await screen.findByRole('heading', { name: 'Log in' })).toBeInTheDocument();
    await userEvent.type(screen.getByLabelText('Email'), 'anna@example.com');
    await userEvent.type(screen.getByLabelText('Password'), 'anna-demo-password');
    await userEvent.click(screen.getByRole('button', { name: 'Log in' }));

    expect(login).toHaveBeenCalledWith('anna@example.com', 'anna-demo-password');
    await waitFor(() => expect(router.state.location.pathname).toBe('/orders'));
    expect(screen.getByText('Hi, Anna')).toBeInTheDocument();
  });

  it('shows the error for wrong credentials', async () => {
    renderApp(
      '/login',
      fakeApi({
        login: async () => {
          throw new ApiError(401, 'INVALID_CREDENTIALS', 'Email or password is wrong');
        },
      }),
      { loggedIn: false },
    );

    await userEvent.click(await screen.findByRole('button', { name: 'Continue as Ben' }));

    expect(await screen.findByRole('alert')).toHaveTextContent('Email or password is wrong');
  });

  it('asks logged-out visitors to log in before buying', async () => {
    renderApp('/', fakeApi({ products: async () => [{ id: 101, name: 'Wireless Mouse', price: 25, available: 50 }] }), { loggedIn: false });

    expect(await screen.findByRole('link', { name: 'Log in to buy' })).toHaveAttribute('href', '/login');
  });

  it('logs out', async () => {
    renderApp('/', fakeApi());

    await userEvent.click(await screen.findByRole('button', { name: 'Log out' }));

    expect(screen.getByRole('link', { name: 'Log in' })).toBeInTheDocument();
    expect(sessionStorage.getItem('shop.session')).toBeNull();
  });
});
