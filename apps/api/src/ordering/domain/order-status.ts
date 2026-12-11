export enum OrderStatus {
  PendingPayment = 'PENDING_PAYMENT',
  Confirmed = 'CONFIRMED',
  Cancelled = 'CANCELLED',
}

/** The order state machine: only a pending order can move, and only to a final state. */
export function canTransition(from: OrderStatus, to: OrderStatus): boolean {
  switch (from) {
    case OrderStatus.PendingPayment:
      return to === OrderStatus.Confirmed || to === OrderStatus.Cancelled;
    case OrderStatus.Confirmed:
    case OrderStatus.Cancelled:
      return false;
  }
}
