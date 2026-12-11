import { Body, Controller, Get, HttpCode, Post, UseGuards } from '@nestjs/common';
import { z } from 'zod';
import { CurrentCustomer, CustomerGuard } from '../../http/current-customer';
import { ZodBody } from '../../http/pipes';
import { CustomerId } from '../../shared/domain/integer-id';
import { AuthService } from '../application/auth-service';

const Login = z.object({ email: z.string().max(254), password: z.string().max(200) });

@Controller('auth')
export class AuthController {
  constructor(private readonly auth: AuthService) {}

  @Post('login')
  @HttpCode(200)
  login(@Body(new ZodBody(Login)) body: z.infer<typeof Login>) {
    return this.auth.login(body.email, body.password);
  }

  @Get('me')
  @UseGuards(CustomerGuard)
  me(@CurrentCustomer() customer: CustomerId) {
    return this.auth.profile(customer);
  }
}
