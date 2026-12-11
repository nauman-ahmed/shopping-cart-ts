import { CanActivate, createParamDecorator, ExecutionContext, Injectable, UnauthorizedException } from '@nestjs/common';
import { Request } from 'express';
import { UserDirectory } from '../identity/infrastructure/user-directory';
import { CustomerId } from '../shared/domain/integer-id';

type AuthenticatedRequest = Request & { customerId?: CustomerId };

/**
 * Demo "login": the X-User-Id header must hold the id of an existing user.
 * Swapping this guard for JWT authentication will not touch any controller or use case.
 */
@Injectable()
export class CustomerGuard implements CanActivate {
  constructor(private readonly users: UserDirectory) {}

  async canActivate(context: ExecutionContext): Promise<boolean> {
    const request = context.switchToHttp().getRequest<AuthenticatedRequest>();
    const header = request.header('X-User-Id') ?? '';
    const id = /^[1-9]\d{0,9}$/.test(header) ? Number(header) : null;
    if (id === null || !(await this.users.exists(id))) {
      throw new UnauthorizedException('Send an X-User-Id header with a valid user id');
    }
    request.customerId = new CustomerId(id);
    return true;
  }
}

export const CurrentCustomer = createParamDecorator((_: unknown, context: ExecutionContext): CustomerId => {
  const customerId = context.switchToHttp().getRequest<AuthenticatedRequest>().customerId;
  if (!customerId) throw new UnauthorizedException('Not logged in');
  return customerId;
});
