import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { createBrowserRouter, RouterProvider } from 'react-router-dom';
import type { ApiClient } from './api/client';
import { SessionProvider } from './api/session';
import { Layout } from './components/Layout';
import { CartPage } from './pages/CartPage';
import { OrderPage } from './pages/OrderPage';
import { OrdersPage } from './pages/OrdersPage';
import { ProductsPage } from './pages/ProductsPage';

export const routes = [
  {
    element: <Layout />,
    children: [
      { path: '/', element: <ProductsPage /> },
      { path: '/cart', element: <CartPage /> },
      { path: '/orders', element: <OrdersPage /> },
      { path: '/orders/:id', element: <OrderPage /> },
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
