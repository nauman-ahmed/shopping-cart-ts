import { Body, Controller, Param, Post, UseGuards } from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { z } from 'zod';
import { CurrentCustomer, CustomerGuard } from '../../http/current-customer';
import { Fails, RequestBody, Responds } from '../../http/openapi';
import { IdParam, ZodBody } from '../../http/pipes';
import { CustomerId, OrderId } from '../../shared/domain/integer-id';
import { PaymentService } from '../application/payment-service';
import { PaymentResponse, PayRequest as Pay } from './payment.schemas';

@ApiTags('Payments')
@ApiBearerAuth()
@Controller('orders/:id/payments')
@UseGuards(CustomerGuard)
export class PaymentController {
  constructor(private readonly payments: PaymentService) {}

  @Post()
  @ApiOperation({
    summary: 'Pay an order (fake provider)',
    description: 'A successful payment confirms the order and sells the reserved stock; a failed one cancels the order and releases it. The amount always comes from the order.',
  })
  @RequestBody(Pay, 'Optional; an empty body means a successful payment')
  @Responds(201, 'Payment recorded', PaymentResponse)
  @Fails(400, 'succeed is not a boolean (INVALID_INPUT)')
  @Fails(401, 'Missing, invalid or expired token (UNAUTHENTICATED)')
  @Fails(404, "Unknown order or someone else's order (ORDER_NOT_FOUND); the same answer for both")
  @Fails(409, 'The order is not waiting for payment any more (INVALID_ORDER_STATE)')
  async pay(@CurrentCustomer() customer: CustomerId, @Param('id', IdParam) id: number, @Body(new ZodBody(Pay)) body: z.infer<typeof Pay>) {
    const { payment, orderStatus } = await this.payments.pay(customer, new OrderId(id), body.succeed);
    return { orderId: id, paymentStatus: payment.status, orderStatus };
  }
}
