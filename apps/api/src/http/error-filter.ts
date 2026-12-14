import { ArgumentsHost, Catch, ExceptionFilter, HttpException, Logger } from '@nestjs/common';
import { Response } from 'express';
import { CartAlreadyCheckedOut, CartItemNotFound, EmptyCart, ProductNotInCatalog } from '../cart/domain/cart-errors';
import { TooManyLoginAttempts } from '../identity/domain/login-throttle';
import { InvalidRefreshToken } from '../identity/domain/refresh-token';
import { InvalidCredentials } from '../identity/domain/user-account';
import { InsufficientStock } from '../inventory/domain/stock';
import { CannotPlaceEmptyOrder, InvalidOrderStateTransition, OrderBelongsToAnotherCustomer, OrderNotFound } from '../ordering/domain/order-errors';
import { PayableOrderNotFound } from '../payment/domain/payment';
import { ConcurrencyConflict, DomainError, InvalidQuantity } from '../shared/domain/domain-error';

type ErrorClass = abstract new (...args: never[]) => DomainError;

/** Every business rule has its own HTTP status and machine-readable code. */
const DOMAIN_ERRORS: Array<[ErrorClass, number, string]> = [
  [InvalidQuantity, 400, 'INVALID_INPUT'],
  [EmptyCart, 400, 'EMPTY_CART'],
  [CannotPlaceEmptyOrder, 400, 'EMPTY_CART'],
  [InvalidCredentials, 401, 'INVALID_CREDENTIALS'],
  [InvalidRefreshToken, 401, 'INVALID_REFRESH_TOKEN'],
  [OrderBelongsToAnotherCustomer, 403, 'FORBIDDEN'],
  [ProductNotInCatalog, 404, 'PRODUCT_NOT_FOUND'],
  [CartItemNotFound, 404, 'ITEM_NOT_FOUND'],
  [OrderNotFound, 404, 'ORDER_NOT_FOUND'],
  [PayableOrderNotFound, 404, 'ORDER_NOT_FOUND'],
  [InsufficientStock, 409, 'INSUFFICIENT_STOCK'],
  [InvalidOrderStateTransition, 409, 'INVALID_ORDER_STATE'],
  [CartAlreadyCheckedOut, 409, 'CART_CHECKED_OUT'],
  [ConcurrencyConflict, 409, 'CONCURRENT_MODIFICATION'],
  [TooManyLoginAttempts, 429, 'TOO_MANY_LOGIN_ATTEMPTS'],
];

const HTTP_CODES: Record<number, string> = {
  400: 'INVALID_INPUT',
  401: 'UNAUTHENTICATED',
  403: 'FORBIDDEN',
  404: 'NOT_FOUND',
  405: 'METHOD_NOT_ALLOWED',
  413: 'PAYLOAD_TOO_LARGE',
  415: 'UNSUPPORTED_MEDIA_TYPE',
};

/** One JSON error format for the whole API: { error, message, ...details }. Internal errors never leak. */
@Catch()
export class ErrorFilter implements ExceptionFilter {
  private readonly logger = new Logger(ErrorFilter.name);

  catch(exception: unknown, host: ArgumentsHost): void {
    const response = host.switchToHttp().getResponse<Response>();

    if (exception instanceof DomainError) {
      const match = DOMAIN_ERRORS.find(([type]) => exception instanceof type);
      const [status, code] = match ? [match[1], match[2]] : [422, 'BUSINESS_RULE_VIOLATION'];
      if (exception instanceof TooManyLoginAttempts) response.setHeader('Retry-After', String(exception.retryAfterSeconds));
      response.status(status).json({ error: code, message: exception.message, ...exception.context() });
      return;
    }

    if (exception instanceof HttpException) {
      const status = exception.getStatus();
      const body = exception.getResponse();
      const message = typeof body === 'string' ? body : String((body as { message?: unknown }).message ?? exception.message);
      response.status(status).json({ error: HTTP_CODES[status] ?? 'HTTP_ERROR', message });
      return;
    }

    this.logger.error(exception instanceof Error ? exception.stack : String(exception));
    response.status(500).json({ error: 'SERVER_ERROR', message: 'Something went wrong' });
  }
}
