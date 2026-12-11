/** Response shapes of the shopping cart API. Money values are euros (e.g. 25 or 9.5). */

export interface Product {
  id: number;
  name: string;
  price: number;
  available: number;
}

export interface CartItem {
  id: number;
  productId: number;
  productName: string;
  quantity: number;
  unitPrice: number;
  subtotal: number;
}

export interface Cart {
  cartId: number;
  items: CartItem[];
  subtotal: number;
  shipping: number;
  total: number;
  currency: string;
}

export type OrderStatus = 'PENDING_PAYMENT' | 'CONFIRMED' | 'CANCELLED';

export interface OrderSummary {
  id: number;
  total: number;
  status: OrderStatus;
  createdAt: string;
}

export interface OrderDetail {
  id: number;
  status: OrderStatus;
  items: Array<{ productId: number; productName: string; unitPrice: number; quantity: number }>;
  subtotal: number;
  shipping: number;
  total: number;
  currency: string;
  createdAt: string;
}

export interface PlacedOrder {
  orderId: number;
  status: OrderStatus;
  total: number;
  currency: string;
}

export interface PaymentResult {
  orderId: number;
  paymentStatus: 'SUCCEEDED' | 'FAILED';
  orderStatus: OrderStatus;
}

export interface User {
  id: number;
  name: string;
  email: string;
}

export interface LoginResult {
  accessToken: string;
  tokenType: 'Bearer';
  expiresIn: number;
  user: User;
}
