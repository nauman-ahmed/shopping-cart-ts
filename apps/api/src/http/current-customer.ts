import { CanActivate, createParamDecorator, ExecutionContext, Injectable, UnauthorizedException } from '@nestjs/common';
import { Request } from 'express';
import { AuthService } from '../identity/application/auth-service';
import { CustomerId } from '../shared/domain/integer-id';

type AuthenticatedRequest = Request & { customerId?: CustomerId };

/** Requires `Authorization: Bearer <access token>` from POST /auth/login. */
@Injectable()
export class CustomerGuard implements CanActivate {
  constructor(private readonly auth: AuthService) {}

  async canActivate(context: ExecutionContext): Promise<boolean> {
    const request = context.switchToHttp().getRequest<AuthenticatedRequest>();
    const [scheme, token] = (request.header('Authorization') ?? '').split(' ');
    const customerId = scheme === 'Bearer' && token ? await this.auth.authenticate(token) : null;
    if (!customerId) throw new UnauthorizedException('Log in and send the access token as "Authorization: Bearer <token>"');
    request.customerId = customerId;
    return true;
  }
}

export const CurrentCustomer = createParamDecorator((_: unknown, context: ExecutionContext): CustomerId => {
  const customerId = context.switchToHttp().getRequest<AuthenticatedRequest>().customerId;
  if (!customerId) throw new UnauthorizedException('Not logged in');
  return customerId;
});
