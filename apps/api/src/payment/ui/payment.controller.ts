import { Body, Controller, Param, Post, UseGuards } from '@nestjs/common';
import { z } from 'zod';
import { CurrentCustomer, CustomerGuard } from '../../http/current-customer';
import { IdParam, ZodBody } from '../../http/pipes';
import { CustomerId, OrderId } from '../../shared/domain/integer-id';
import { PaymentService } from '../application/payment-service';

const Pay = z.object({ succeed: z.boolean().default(true) }); // empty body = successful fake payment

@Controller('orders/:id/payments')
@UseGuards(CustomerGuard)
export class PaymentController {
  constructor(private readonly payments: PaymentService) {}

  @Post()
  async pay(@CurrentCustomer() customer: CustomerId, @Param('id', IdParam) id: number, @Body(new ZodBody(Pay)) body: z.infer<typeof Pay>) {
    const { payment, orderStatus } = await this.payments.pay(customer, new OrderId(id), body.succeed);
    return { orderId: id, paymentStatus: payment.status, orderStatus };
  }
}
