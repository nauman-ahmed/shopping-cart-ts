import { screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';
import { ApiError } from '../api/client';
import { annaSession, fakeApi, noSession, renderApp } from './render';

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

  it('tells the user when too many logins failed', async () => {
    renderApp(
      '/login',
      fakeApi({
        login: async () => {
          throw new ApiError(429, 'TOO_MANY_LOGIN_ATTEMPTS', 'Too many failed logins. Try again in 15 minutes.', { retryAfterSeconds: 900 });
        },
      }),
      { loggedIn: false },
    );

    await userEvent.click(await screen.findByRole('button', { name: 'Continue as Anna' }));

    expect(await screen.findByRole('alert')).toHaveTextContent('Too many failed logins. Try again in 15 minutes.');
  });

  it('asks logged-out visitors to log in before buying', async () => {
    renderApp('/', fakeApi({ products: async () => [{ id: 101, name: 'Wireless Mouse', price: 25, available: 50 }] }), { loggedIn: false });

    expect(await screen.findByRole('link', { name: 'Log in to buy' })).toHaveAttribute('href', '/login');
  });

  it('logs out on the server and in the app', async () => {
    const logout = vi.fn(async () => undefined);
    renderApp('/', fakeApi({ logout }));

    await userEvent.click(await screen.findByRole('button', { name: 'Log out' }));

    expect(logout).toHaveBeenCalledOnce();
    expect(await screen.findByRole('link', { name: 'Log in' })).toBeInTheDocument();
  });

  it('restores the session after a reload from the refresh cookie, with one refresh call', async () => {
    const refresh = vi.fn(async () => annaSession());
    renderApp('/orders', fakeApi({ refresh }));

    expect(await screen.findByText('Hi, Anna')).toBeInTheDocument();
    expect(screen.getByRole('heading', { name: /orders/i })).toBeInTheDocument();
    expect(refresh).toHaveBeenCalledOnce();
  });

  it('waits for the session check before sending a visitor to the login page', async () => {
    let finish: (value: ReturnType<typeof annaSession>) => void = () => undefined;
    const refresh = () => new Promise<ReturnType<typeof annaSession>>((resolve) => (finish = resolve));
    const { router } = renderApp('/cart', fakeApi({ refresh }));

    expect(await screen.findByText('Loading…')).toBeInTheDocument();
    expect(router.state.location.pathname).toBe('/cart');
    finish(annaSession());
    expect(await screen.findByRole('heading', { name: /cart/i })).toBeInTheDocument();
  });

  it('never stores the access token in web storage', async () => {
    renderApp('/', fakeApi());
    await screen.findByText('Hi, Anna');
    expect(JSON.stringify({ ...sessionStorage })).not.toContain('header.payload.signature');
    expect(JSON.stringify({ ...localStorage })).not.toContain('header.payload.signature');
  });

  it('shows the login page when there is no session to restore', async () => {
    renderApp('/orders', fakeApi({ refresh: noSession }));
    expect(await screen.findByRole('heading', { name: 'Log in' })).toBeInTheDocument();
  });
});
