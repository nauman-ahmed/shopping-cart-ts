import { randomBytes, scrypt as scryptCallback, ScryptOptions, timingSafeEqual } from 'node:crypto';
import jwt from 'jsonwebtoken';
import { CustomerId } from '../../shared/domain/integer-id';
import { Database } from '../../shared/infrastructure/database';
import { IssuedToken, PasswordHasher, TokenService } from '../application/ports';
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
    private readonly expiresIn = 3600,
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
