import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { createBrowserRouter, RouterProvider } from 'react-router-dom';
import type { ApiClient } from './api/client';
import { SessionProvider } from './api/session';
import { Layout } from './components/Layout';
import { RequireAuth } from './components/RequireAuth';
import { CartPage } from './pages/CartPage';
import { LoginPage } from './pages/LoginPage';
import { OrderPage } from './pages/OrderPage';
import { OrdersPage } from './pages/OrdersPage';
import { ProductsPage } from './pages/ProductsPage';

export const routes = [
  {
    element: <Layout />,
    children: [
      { path: '/', element: <ProductsPage /> },
      { path: '/login', element: <LoginPage /> },
      { path: '/cart', element: <RequireAuth><CartPage /></RequireAuth> },
      { path: '/orders', element: <RequireAuth><OrdersPage /></RequireAuth> },
      { path: '/orders/:id', element: <RequireAuth><OrderPage /></RequireAuth> },
    ],
  },
];

const router = createBrowserRouter(routes);

export function Providers({ children, api, queryClient }: { children: React.ReactNode; api?: ApiClient; queryClient: QueryClient }) {
  return (
    <QueryClientProvider client={queryClient}>
      <SessionProvider api={api}>{children}</SessionProvider>
    </QueryClientProvider>
  );
}

const queryClient = new QueryClient({ defaultOptions: { queries: { retry: 1, refetchOnWindowFocus: false } } });

export function App() {
  return (
    <Providers queryClient={queryClient}>
      <RouterProvider router={router} />
    </Providers>
  );
}
