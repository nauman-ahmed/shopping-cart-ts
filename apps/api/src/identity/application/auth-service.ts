import { Clock } from '../../shared/application/clock';
import { TransactionManager } from '../../shared/application/transaction-manager';
import { CustomerId } from '../../shared/domain/integer-id';
import { LoginFailures, LoginThrottle } from '../domain/login-throttle';
import { InvalidRefreshToken, RefreshToken, RefreshTokens } from '../domain/refresh-token';
import { InvalidCredentials, UserAccount, UserAccounts } from '../domain/user-account';
import { PasswordHasher, RefreshTokenSecrets, TokenService } from './ports';

export interface LoginResult {
  accessToken: string;
  tokenType: 'Bearer';
  expiresIn: number;
  user: { id: number; name: string; email: string };
}

/** The response body plus the refresh token, which the HTTP layer puts in an httpOnly cookie. */
export interface Session {
  body: LoginResult;
  refreshToken: string;
  refreshExpiresIn: number; // seconds
}

export const REFRESH_TOKEN_LIFETIME = 7 * 24 * 3600;

export class AuthService {
  /** Checked when the email is unknown, so a failed login takes the same time either way. */
  private dummyHash: Promise<string> | null = null;

  constructor(
    private readonly users: UserAccounts,
    private readonly passwords: PasswordHasher,
    private readonly tokens: TokenService,
    private readonly refreshTokens: RefreshTokens,
    private readonly secrets: RefreshTokenSecrets,
    private readonly transactions: TransactionManager,
    private readonly clock: Clock,
    private readonly failures: LoginFailures,
    private readonly throttle = new LoginThrottle(),
    private readonly refreshLifetime = REFRESH_TOKEN_LIFETIME,
  ) {}

  /**
   * Checks the password, rate-limited per email + IP address and per IP address. The limit is
   * checked before the password and applies the same to unknown emails, so it reveals nothing.
   *
   * Every attempt is first recorded as a failure, inside a per-IP lock, and forgiven only when the
   * password is right. So parallel requests cannot slip past the limit between check and record.
   */
  async login(email: string, password: string, ip: string): Promise<Session> {
    const normalized = email.trim().toLowerCase();
    await this.transactions.run(async () => {
      await this.failures.lock(ip);
      const now = this.clock.now();
      const since = this.throttle.windowStart(now);
      this.throttle.check(
        await this.failures.countForAccountAndIp(normalized, ip, since),
        await this.failures.countForIp(ip, since),
        now,
      );
      await this.failures.prune(since);
      await this.failures.record(normalized, ip, now);
    });

    const user = await this.users.findByEmail(normalized);
    const hash = user?.passwordHash ?? (await (this.dummyHash ??= this.passwords.hash('not-a-real-password')));
    const valid = await this.passwords.verify(password, hash);
    if (!user || !valid) throw new InvalidCredentials();
    await this.failures.clear(normalized, ip);

    const { token, hash: tokenHash } = this.secrets.generate();
    const refresh = RefreshToken.start(await this.refreshTokens.nextId(), user.id, tokenHash, this.clock.now(), this.refreshLifetime);
    await this.refreshTokens.save(refresh);
    return this.session(user, token);
  }

  /**
   * Exchanges a refresh token for a new access token and a new refresh token (rotation).
   * Reusing an old token revokes the whole family: the thief and the real user both have to log in again.
   */
  async refresh(refreshToken: string): Promise<Session> {
    const outcome = await this.transactions.run(async () => {
      const now = this.clock.now();
      const current = await this.refreshTokens.findByHashForUpdate(this.secrets.hash(refreshToken));
      if (!current) return null;
      if (current.wasRotated()) {
        await this.refreshTokens.revokeFamily(current.familyId, now);
        return null;
      }
      if (!current.isUsable(now)) return null;

      const user = await this.users.findById(current.userId);
      if (!user) return null;

      const { token, hash } = this.secrets.generate();
      const next = current.rotate(await this.refreshTokens.nextId(), hash, now, this.refreshLifetime);
      await this.refreshTokens.save(current);
      await this.refreshTokens.save(next);
      return { user, token };
    });
    // thrown after the transaction, so revoking a family on reuse is committed and not rolled back
    if (!outcome) throw new InvalidRefreshToken();
    return this.session(outcome.user, outcome.token);
  }

  /** Ends the session of this refresh token. Unknown or already ended tokens are ignored. */
  async logout(refreshToken: string): Promise<void> {
    await this.transactions.run(async () => {
      const current = await this.refreshTokens.findByHashForUpdate(this.secrets.hash(refreshToken));
      if (current) await this.refreshTokens.revokeFamily(current.familyId, this.clock.now());
    });
  }

  /** Returns the customer for a valid token of a user that still exists, otherwise null. */
  async authenticate(token: string): Promise<CustomerId | null> {
    const claims = this.tokens.verify(token);
    if (!claims) return null;
    const user = await this.users.findById(new CustomerId(claims.userId));
    return user ? user.id : null;
  }

  async profile(customerId: CustomerId) {
    const user = await this.users.findById(customerId);
    return user ? AuthService.profile(user) : null;
  }

  private session(user: UserAccount, refreshToken: string): Session {
    const { token, expiresIn } = this.tokens.issue(user.id.value);
    return {
      body: { accessToken: token, tokenType: 'Bearer', expiresIn, user: AuthService.profile(user) },
      refreshToken,
      refreshExpiresIn: this.refreshLifetime,
    };
  }

  private static profile(user: UserAccount) {
    return { id: user.id.value, name: user.name, email: user.email };
  }
}
