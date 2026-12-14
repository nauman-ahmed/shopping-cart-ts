import { createHash, randomBytes, scrypt as scryptCallback, ScryptOptions, timingSafeEqual } from 'node:crypto';
import jwt from 'jsonwebtoken';
import { CustomerId } from '../../shared/domain/integer-id';
import { Database } from '../../shared/infrastructure/database';
import { IssuedToken, PasswordHasher, RefreshTokenSecrets, TokenService } from '../application/ports';
import { FailureWindow, LoginFailures } from '../domain/login-throttle';
import { RefreshToken, RefreshTokens } from '../domain/refresh-token';
import { UserAccount, UserAccounts } from '../domain/user-account';

const scrypt = (password: string, salt: Buffer, length: number, options: ScryptOptions) =>
  new Promise<Buffer>((resolve, reject) => scryptCallback(password, salt, length, options, (err, key) => (err ? reject(err) : resolve(key))));

/** scrypt from Node's standard library: memory-hard, salted, no native add-on needed. Format: scrypt$N$r$p$salt$hash */
export class ScryptPasswordHasher implements PasswordHasher {
  async hash(password: string): Promise<string> {
    const salt = randomBytes(16);
    const key = await scrypt(password, salt, 64, { N: 16384, r: 8, p: 1 });
    return ['scrypt', 16384, 8, 1, salt.toString('base64'), key.toString('base64')].join('$');
  }

  async verify(password: string, stored: string): Promise<boolean> {
    const [scheme, n, r, p, salt, hash] = stored.split('$');
    if (scheme !== 'scrypt' || !salt || !hash) return false;
    const expected = Buffer.from(hash, 'base64');
    const actual = await scrypt(password, Buffer.from(salt, 'base64'), expected.length, { N: Number(n), r: Number(r), p: Number(p) });
    return timingSafeEqual(actual, expected);
  }
}

/** HS256 JSON Web Tokens. The algorithm is pinned when verifying, so "alg: none" or swapped algorithms are rejected. */
export class JwtTokenService implements TokenService {
  constructor(
    private readonly secret: string,
    private readonly expiresIn = 15 * 60, // short-lived: the refresh token renews it
  ) {
    if (secret.length < 32) throw new Error('JWT_SECRET must be at least 32 characters');
  }

  issue(userId: number): IssuedToken {
    const token = jwt.sign({}, this.secret, { algorithm: 'HS256', subject: String(userId), expiresIn: this.expiresIn, issuer: 'shop-api' });
    return { token, expiresIn: this.expiresIn };
  }

  verify(token: string): { userId: number } | null {
    try {
      const claims = jwt.verify(token, this.secret, { algorithms: ['HS256'], issuer: 'shop-api' });
      const userId = typeof claims === 'object' ? Number(claims.sub) : NaN;
      return Number.isInteger(userId) && userId > 0 ? { userId } : null;
    } catch {
      return null; // expired, tampered, wrong algorithm, malformed: all the same to the caller
    }
  }
}

/** 256 random bits, so a fast SHA-256 is enough to store them safely (unlike passwords). */
export class CryptoRefreshTokenSecrets implements RefreshTokenSecrets {
  generate(): { token: string; hash: string } {
    const token = randomBytes(32).toString('base64url');
    return { token, hash: this.hash(token) };
  }

  hash(token: string): string {
    return createHash('sha256').update(token).digest('hex');
  }
}

type RefreshTokenRow = {
  id: number;
  family_id: number;
  user_id: number;
  token_hash: string;
  expires_at: Date;
  revoked_at: Date | null;
  replaced_by: number | null;
};

export class PgRefreshTokens implements RefreshTokens {
  constructor(private readonly db: Database) {}

  nextId(): Promise<number> {
    return this.db.nextId('refresh_token_ids');
  }

  async findByHashForUpdate(tokenHash: string): Promise<RefreshToken | null> {
    const row = await this.db.one<RefreshTokenRow>('SELECT * FROM refresh_tokens WHERE token_hash = $1 FOR UPDATE', [tokenHash]);
    return row
      ? RefreshToken.restore(row.id, row.family_id, new CustomerId(row.user_id), row.token_hash, row.expires_at, row.revoked_at, row.replaced_by)
      : null;
  }

  async save(token: RefreshToken): Promise<void> {
    await this.db.query(
      `INSERT INTO refresh_tokens (id, family_id, user_id, token_hash, expires_at, revoked_at, replaced_by)
       VALUES ($1, $2, $3, $4, $5, $6, $7)
       ON CONFLICT (id) DO UPDATE SET revoked_at = EXCLUDED.revoked_at, replaced_by = EXCLUDED.replaced_by`,
      [token.id, token.familyId, token.userId.value, token.tokenHash, token.expiresAt, token.revokedAt, token.replacedBy],
    );
  }

  async revokeFamily(familyId: number, now: Date): Promise<void> {
    await this.db.query('UPDATE refresh_tokens SET revoked_at = $2 WHERE family_id = $1 AND revoked_at IS NULL', [familyId, now]);
  }
}

type WindowRow = { count: string; oldest: Date | null };

export class PgLoginFailures implements LoginFailures {
  constructor(private readonly db: Database) {}

  async lock(ip: string): Promise<void> {
    if (!this.db.inTransaction()) throw new Error('lock() needs a transaction');
    await this.db.query(`SELECT pg_advisory_xact_lock(hashtext('login:' || $1))`, [ip]);
  }

  countForAccountAndIp(email: string, ip: string, since: Date): Promise<FailureWindow> {
    return this.window('email = $1 AND ip = $2 AND failed_at > $3', [email, ip, since]);
  }

  countForIp(ip: string, since: Date): Promise<FailureWindow> {
    return this.window('ip = $1 AND failed_at > $2', [ip, since]);
  }

  async record(email: string, ip: string, at: Date): Promise<void> {
    await this.db.query('INSERT INTO login_failures (email, ip, failed_at) VALUES ($1, $2, $3)', [email, ip, at]);
  }

  async clear(email: string, ip: string): Promise<void> {
    await this.db.query('DELETE FROM login_failures WHERE email = $1 AND ip = $2', [email, ip]);
  }

  async prune(before: Date): Promise<void> {
    await this.db.query('DELETE FROM login_failures WHERE failed_at <= $1', [before]);
  }

  private async window(where: string, params: unknown[]): Promise<FailureWindow> {
    const row = await this.db.one<WindowRow>(`SELECT count(*) AS count, min(failed_at) AS oldest FROM login_failures WHERE ${where}`, params);
    return { count: Number(row?.count ?? 0), oldest: row?.oldest ?? null };
  }
}

type UserRow = { id: number; name: string; email: string; password_hash: string };

export class PgUserAccounts implements UserAccounts {
  constructor(private readonly db: Database) {}

  async findByEmail(email: string): Promise<UserAccount | null> {
    return PgUserAccounts.map(await this.db.one<UserRow>('SELECT * FROM users WHERE email = $1', [email]));
  }

  async findById(id: CustomerId): Promise<UserAccount | null> {
    return PgUserAccounts.map(await this.db.one<UserRow>('SELECT * FROM users WHERE id = $1', [id.value]));
  }

  private static map(row: UserRow | null): UserAccount | null {
    return row ? new UserAccount(new CustomerId(row.id), row.name, row.email, row.password_hash) : null;
  }
}

/** Reads JWT_SECRET. Outside production a fixed development secret is allowed, with a warning. */
export function jwtSecretFromEnv(): string {
  const secret = process.env.JWT_SECRET;
  if (secret) return secret;
  if (process.env.NODE_ENV === 'production') throw new Error('JWT_SECRET is required in production');
  console.warn('JWT_SECRET is not set: using an insecure development secret');
  return 'development-only-secret-do-not-use-in-production';
}
