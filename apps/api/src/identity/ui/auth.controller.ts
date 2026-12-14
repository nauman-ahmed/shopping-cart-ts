import { Body, Controller, Get, HttpCode, Post, Req, Res, UseGuards } from '@nestjs/common';
import { ApiBearerAuth, ApiCookieAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { Request, Response } from 'express';
import { z } from 'zod';
import { CurrentCustomer, CustomerGuard } from '../../http/current-customer';
import { Fails, RequestBody, Responds } from '../../http/openapi';
import { clientIp } from '../../http/client-ip';
import { ZodBody } from '../../http/pipes';
import { clearRefreshCookie, readRefreshCookie, REFRESH_COOKIE, setRefreshCookie } from '../../http/refresh-cookie';
import { CustomerId } from '../../shared/domain/integer-id';
import { AuthService, Session } from '../application/auth-service';
import { InvalidRefreshToken } from '../domain/refresh-token';
import { LoginRequest, LoginResponse, UserResponse } from './auth.schemas';

const COOKIE_NOTE = `Also sets the \`${REFRESH_COOKIE}\` cookie (httpOnly, SameSite=Strict, 7 days), used by POST /auth/refresh.`;

@ApiTags('Auth')
@Controller('auth')
export class AuthController {
  constructor(private readonly auth: AuthService) {}

  @Post('login')
  @HttpCode(200)
  @ApiOperation({ summary: 'Log in', description: `Returns a JWT access token, valid for 15 minutes. ${COOKIE_NOTE}` })
  @RequestBody(LoginRequest)
  @Responds(200, 'Logged in', LoginResponse)
  @Fails(400, 'Missing or invalid fields (INVALID_INPUT)')
  @Fails(401, 'Wrong email or password (INVALID_CREDENTIALS); the same answer for both')
  @Fails(429, 'Too many failed logins (TOO_MANY_LOGIN_ATTEMPTS): 5 per email and IP address, 20 per IP address, in 15 minutes. The Retry-After header and retryAfterSeconds say when to try again.')
  async login(
    @Body(new ZodBody(LoginRequest)) body: z.infer<typeof LoginRequest>,
    @Req() req: Request,
    @Res({ passthrough: true }) res: Response,
  ) {
    return AuthController.respond(res, await this.auth.login(body.email, body.password, clientIp(req)));
  }

  @Post('refresh')
  @HttpCode(200)
  @ApiCookieAuth(REFRESH_COOKIE)
  @ApiOperation({
    summary: 'Get a new access token',
    description: `Uses the refresh cookie from login. The refresh token rotates: the old one stops working and a new cookie is set. Using an old token again ends the whole session. ${COOKIE_NOTE}`,
  })
  @Responds(200, 'A new access token', LoginResponse)
  @Fails(401, 'Missing, expired, ended or reused refresh token (INVALID_REFRESH_TOKEN); the cookie is cleared')
  async refresh(@Req() req: Request, @Res({ passthrough: true }) res: Response) {
    try {
      const token = readRefreshCookie(req);
      if (!token) throw new InvalidRefreshToken();
      return AuthController.respond(res, await this.auth.refresh(token));
    } catch (error) {
      clearRefreshCookie(res);
      throw error;
    }
  }

  @Post('logout')
  @HttpCode(204)
  @ApiCookieAuth(REFRESH_COOKIE)
  @ApiOperation({ summary: 'Log out', description: 'Ends the session of the refresh cookie and clears it. Access tokens already issued expire on their own within 15 minutes.' })
  @Responds(204, 'Logged out (also when there was no session)')
  async logout(@Req() req: Request, @Res({ passthrough: true }) res: Response) {
    const token = readRefreshCookie(req);
    if (token) await this.auth.logout(token);
    clearRefreshCookie(res);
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

  private static respond(res: Response, session: Session) {
    setRefreshCookie(res, session.refreshToken, session.refreshExpiresIn);
    return session.body;
  }
}
