import { Body, Controller, Get, HttpCode, Post, UseGuards } from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { z } from 'zod';
import { CurrentCustomer, CustomerGuard } from '../../http/current-customer';
import { Fails, RequestBody, Responds } from '../../http/openapi';
import { ZodBody } from '../../http/pipes';
import { CustomerId } from '../../shared/domain/integer-id';
import { AuthService } from '../application/auth-service';
import { LoginRequest, LoginResponse, UserResponse } from './auth.schemas';

@ApiTags('Auth')
@Controller('auth')
export class AuthController {
  constructor(private readonly auth: AuthService) {}

  @Post('login')
  @HttpCode(200)
  @ApiOperation({ summary: 'Log in', description: 'Returns a JWT access token, valid for 1 hour.' })
  @RequestBody(LoginRequest)
  @Responds(200, 'Logged in', LoginResponse)
  @Fails(400, 'Missing or invalid fields (INVALID_INPUT)')
  @Fails(401, 'Wrong email or password (INVALID_CREDENTIALS); the same answer for both')
  login(@Body(new ZodBody(LoginRequest)) body: z.infer<typeof LoginRequest>) {
    return this.auth.login(body.email, body.password);
  }

  @Get('me')
  @UseGuards(CustomerGuard)
  @ApiBearerAuth()
  @ApiOperation({ summary: 'The logged-in user' })
  @Responds(200, 'The user that owns the token', UserResponse)
  @Fails(401, 'Missing, invalid or expired token (UNAUTHENTICATED)')
  me(@CurrentCustomer() customer: CustomerId) {
    return this.auth.profile(customer);
  }
}
