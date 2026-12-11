import { Module, OnApplicationBootstrap } from '@nestjs/common';
import { CartModule } from './cart/cart.module';
import { CheckOutCartWhenOrderPlaced } from './cart/application/check-out-cart-when-order-placed';
import { CatalogModule } from './catalog/catalog.module';
import { HealthController } from './http/health.controller';
import { IdentityModule } from './identity/identity.module';
import { InventoryModule } from './inventory/inventory.module';
import { StockReservationHandler } from './inventory/application/stock-reservation-handler';
import { OrderCancelled, OrderConfirmed, OrderPlaced } from './ordering/domain/events/order-events';
import { OrderingModule } from './ordering/ordering.module';
import { PaymentModule } from './payment/payment.module';
import { OutboxEventBus } from './shared/infrastructure/outbox-event-bus';
import { SharedModule } from './shared/shared.module';

@Module({
  imports: [SharedModule, IdentityModule, CatalogModule, CartModule, InventoryModule, OrderingModule, PaymentModule],
  controllers: [HealthController],
})
export class AppModule implements OnApplicationBootstrap {
  constructor(
    private readonly bus: OutboxEventBus,
    private readonly stock: StockReservationHandler,
    private readonly closeCart: CheckOutCartWhenOrderPlaced,
  ) {}

  /** Which module reacts to which event, in one place. Order matters: reserve stock before closing the cart. */
  onApplicationBootstrap(): void {
    this.bus.subscribe(OrderPlaced, (e) => this.stock.onOrderPlaced(e));
    this.bus.subscribe(OrderPlaced, (e) => this.closeCart.handle(e));
    this.bus.subscribe(OrderConfirmed, (e) => this.stock.onOrderConfirmed(e));
    this.bus.subscribe(OrderCancelled, (e) => this.stock.onOrderCancelled(e));
  }
}
