import { AuthService } from '../../src/identity/application/auth-service';
import { FailureWindow, LoginFailures, LoginThrottle, TooManyLoginAttempts } from '../../src/identity/domain/login-throttle';
import { InvalidRefreshToken, RefreshToken, RefreshTokens } from '../../src/identity/domain/refresh-token';
import { InvalidCredentials, UserAccount, UserAccounts } from '../../src/identity/domain/user-account';
import { CryptoRefreshTokenSecrets, JwtTokenService, ScryptPasswordHasher } from '../../src/identity/infrastructure/identity-adapters';
import { CustomerId } from '../../src/shared/domain/integer-id';
import { noTransaction } from './support/in-memory';

const IP = '203.0.113.7';
const SECRET = 'unit-test-secret-that-is-long-enough!!';

describe('ScryptPasswordHasher', () => {
  const hasher = new ScryptPasswordHasher();

  it('verifies the right password and rejects others', async () => {
    const hash = await hasher.hash('correct horse');
    expect(hash).toMatch(/^scrypt\$16384\$8\$1\$/);
    expect(await hasher.verify('correct horse', hash)).toBe(true);
    expect(await hasher.verify('wrong', hash)).toBe(false);
  });

  it('salts every hash', async () => {
    expect(await hasher.hash('same')).not.toBe(await hasher.hash('same'));
  });
});

describe('JwtTokenService', () => {
  it('round-trips the user id', () => {
    const tokens = new JwtTokenService(SECRET);
    expect(tokens.verify(tokens.issue(25).token)).toEqual({ userId: 25 });
  });

  it('rejects tokens signed with another secret', () => {
    const token = new JwtTokenService('another-secret-that-is-long-enough!!').issue(25).token;
    expect(new JwtTokenService(SECRET).verify(token)).toBeNull();
  });

  it('refuses a short secret', () => {
    expect(() => new JwtTokenService('short')).toThrow('at least 32');
  });
});

describe('RefreshToken', () => {
  const now = new Date('2026-12-01T10:00:00Z');
  const later = (seconds: number) => new Date(now.getTime() + seconds * 1000);
  const anna = new CustomerId(25);

  it('starts a family and expires after its lifetime', () => {
    const token = RefreshToken.start(1, anna, 'h1', now, 60);
    expect(token.familyId).toBe(1);
    expect(token.isUsable(later(59))).toBe(true);
    expect(token.isUsable(later(60))).toBe(false);
  });

  it('rotates into a new token of the same family with a fresh lifetime', () => {
    const first = RefreshToken.start(1, anna, 'h1', now, 60);
    const second = first.rotate(2, 'h2', later(30), 60);

    expect(first.wasRotated()).toBe(true);
    expect(first.isUsable(later(31))).toBe(false);
    expect(second).toMatchObject({ id: 2, familyId: 1, tokenHash: 'h2' });
    expect(second.isUsable(later(89))).toBe(true);
  });

  it('cannot rotate an expired or revoked token', () => {
    const expired = RefreshToken.start(1, anna, 'h1', now, 60);
    expect(() => expired.rotate(2, 'h2', later(61), 60)).toThrow(InvalidRefreshToken);

    const revoked = RefreshToken.start(3, anna, 'h3', now, 60);
    revoked.revoke(now);
    expect(() => revoked.rotate(4, 'h4', now, 60)).toThrow(InvalidRefreshToken);
  });
});

describe('CryptoRefreshTokenSecrets', () => {
  it('generates long random tokens and stores only a hash', () => {
    const secrets = new CryptoRefreshTokenSecrets();
    const a = secrets.generate();
    expect(a.token).toMatch(/^[A-Za-z0-9_-]{43}$/);
    expect(a.hash).not.toContain(a.token);
    expect(secrets.hash(a.token)).toBe(a.hash);
    expect(secrets.generate().token).not.toBe(a.token);
  });
});

class InMemoryRefreshTokens implements RefreshTokens {
  readonly rows = new Map<number, RefreshToken>();
  private id = 0;

  async nextId() {
    return ++this.id;
  }
  async findByHashForUpdate(hash: string) {
    return [...this.rows.values()].find((t) => t.tokenHash === hash) ?? null;
  }
  async save(token: RefreshToken) {
    this.rows.set(token.id, token);
  }
  async revokeFamily(familyId: number, now: Date) {
    for (const t of this.rows.values()) if (t.familyId === familyId) t.revoke(now);
  }
}

class InMemoryLoginFailures implements LoginFailures {
  rows: Array<{ email: string; ip: string; at: Date }> = [];

  async lock() {}
  async countForAccountAndIp(email: string, ip: string, since: Date) {
    return this.window((r) => r.email === email && r.ip === ip && r.at > since);
  }
  async countForIp(ip: string, since: Date) {
    return this.window((r) => r.ip === ip && r.at > since);
  }
  async record(email: string, ip: string, at: Date) {
    this.rows.push({ email, ip, at });
  }
  async clear(email: string, ip: string) {
    this.rows = this.rows.filter((r) => !(r.email === email && r.ip === ip));
  }
  async prune(before: Date) {
    this.rows = this.rows.filter((r) => r.at > before);
  }
  private window(match: (r: { email: string; ip: string; at: Date }) => boolean): FailureWindow {
    const hits = this.rows.filter(match).map((r) => r.at.getTime());
    return { count: hits.length, oldest: hits.length ? new Date(Math.min(...hits)) : null };
  }
}

describe('LoginThrottle', () => {
  const throttle = new LoginThrottle({ perAccountAndIp: 3, perIp: 10, windowSeconds: 600 });
  const now = new Date('2026-12-01T10:00:00Z');
  const ago = (seconds: number) => new Date(now.getTime() - seconds * 1000);
  const none: FailureWindow = { count: 0, oldest: null };

  it('allows attempts below both limits', () => {
    expect(() => throttle.check({ count: 2, oldest: ago(100) }, { count: 9, oldest: ago(100) }, now)).not.toThrow();
  });

  it('blocks until the oldest failure leaves the window', () => {
    const error = (() => {
      try {
        throttle.check({ count: 3, oldest: ago(240) }, { count: 3, oldest: ago(240) }, now);
      } catch (e) {
        return e;
      }
    })();
    expect(error).toBeInstanceOf(TooManyLoginAttempts);
    expect(error).toMatchObject({ retryAfterSeconds: 360, message: 'Too many failed logins. Try again in 6 minutes.' });
  });

  it('applies the per-IP limit over all emails', () => {
    expect(() => throttle.check(none, { count: 10, oldest: ago(590) }, now)).toThrow('Try again in 10 seconds');
  });

  it('waits for the longer of two blocks', () => {
    expect(() => throttle.check({ count: 3, oldest: ago(590) }, { count: 10, oldest: ago(60) }, now)).toThrow('9 minutes');
  });
});

describe('AuthService', () => {
  async function setUp() {
    const hasher = new ScryptPasswordHasher();
    const anna = new UserAccount(new CustomerId(25), 'Anna', 'anna@example.com', await hasher.hash('secret-pass'));
    const users: UserAccounts = {
      findByEmail: async (email) => (email === anna.email ? anna : null),
      findById: async (id) => (id.equals(anna.id) ? anna : null),
    };
    const clock = { time: new Date('2026-12-01T10:00:00Z'), now() { return this.time; } };
    const refreshTokens = new InMemoryRefreshTokens();
    const failures = new InMemoryLoginFailures();
    const auth = new AuthService(users, hasher, new JwtTokenService(SECRET), refreshTokens, new CryptoRefreshTokenSecrets(), noTransaction, clock, failures, new LoginThrottle(), 3600);
    const advance = (seconds: number) => (clock.time = new Date(clock.time.getTime() + seconds * 1000));
    return { auth, refreshTokens, failures, advance };
  }

  it('logs in and the token authenticates the same customer', async () => {
    const { auth } = await setUp();
    const session = await auth.login('ANNA@example.com', 'secret-pass', IP);
    expect(session.body.expiresIn).toBe(900);
    expect((await auth.authenticate(session.body.accessToken))?.value).toBe(25);
  });

  it('throws the same error for an unknown email and a wrong password', async () => {
    const { auth } = await setUp();
    await expect(auth.login('anna@example.com', 'nope', IP)).rejects.toThrow(InvalidCredentials);
    await expect(auth.login('ghost@example.com', 'secret-pass', IP)).rejects.toThrow(InvalidCredentials);
  });

  it('stores only the hash of the refresh token', async () => {
    const { auth, refreshTokens } = await setUp();
    const session = await auth.login('anna@example.com', 'secret-pass', IP);
    const [stored] = [...refreshTokens.rows.values()];
    expect(stored?.tokenHash).not.toBe(session.refreshToken);
    expect(stored?.tokenHash).toHaveLength(64);
  });

  it('exchanges a refresh token for a new access token and a new refresh token', async () => {
    const { auth } = await setUp();
    const login = await auth.login('anna@example.com', 'secret-pass', IP);
    const refreshed = await auth.refresh(login.refreshToken);

    expect(refreshed.refreshToken).not.toBe(login.refreshToken);
    expect(refreshed.body.user).toEqual({ id: 25, name: 'Anna', email: 'anna@example.com' });
    expect((await auth.authenticate(refreshed.body.accessToken))?.value).toBe(25);
    await expect(auth.refresh(refreshed.refreshToken)).resolves.toBeDefined();
  });

  it('revokes the whole family when an old refresh token is used again', async () => {
    const { auth } = await setUp();
    const stolen = (await auth.login('anna@example.com', 'secret-pass', IP)).refreshToken;
    const legitimate = (await auth.refresh(stolen)).refreshToken;

    await expect(auth.refresh(stolen)).rejects.toThrow(InvalidRefreshToken); // reuse detected
    await expect(auth.refresh(legitimate)).rejects.toThrow(InvalidRefreshToken); // so the newest token is dead too
  });

  it('keeps other sessions of the same user alive', async () => {
    const { auth } = await setUp();
    const laptop = (await auth.login('anna@example.com', 'secret-pass', IP)).refreshToken;
    const phone = (await auth.login('anna@example.com', 'secret-pass', IP)).refreshToken;
    await auth.logout(laptop);

    await expect(auth.refresh(laptop)).rejects.toThrow(InvalidRefreshToken);
    await expect(auth.refresh(phone)).resolves.toBeDefined();
  });

  it('rejects unknown and expired refresh tokens', async () => {
    const { auth, advance } = await setUp();
    await expect(auth.refresh('made-up')).rejects.toThrow(InvalidRefreshToken);

    const session = await auth.login('anna@example.com', 'secret-pass', IP);
    advance(3600);
    await expect(auth.refresh(session.refreshToken)).rejects.toThrow(InvalidRefreshToken);
  });

  it('blocks an account after 5 failed logins from one IP, for unknown emails too', async () => {
    const { auth } = await setUp();
    for (const email of ['anna@example.com', 'ghost@example.com']) {
      for (let i = 0; i < 5; i++) await expect(auth.login(email, 'wrong', IP)).rejects.toThrow(InvalidCredentials);
      await expect(auth.login(email, 'secret-pass', IP)).rejects.toThrow(TooManyLoginAttempts);
    }
  });

  it('does not lock the real user out from another IP address', async () => {
    const { auth } = await setUp();
    for (let i = 0; i < 5; i++) await auth.login('anna@example.com', 'wrong', IP).catch(() => undefined);
    await expect(auth.login('anna@example.com', 'secret-pass', '198.51.100.1')).resolves.toBeDefined();
  });

  it('lets the user in again once the window has passed', async () => {
    const { auth, advance } = await setUp();
    for (let i = 0; i < 5; i++) await auth.login('anna@example.com', 'wrong', IP).catch(() => undefined);
    advance(15 * 60);
    await expect(auth.login('anna@example.com', 'secret-pass', IP)).resolves.toBeDefined();
  });

  it('forgives earlier failures after a successful login, and successes never count', async () => {
    const { auth, failures } = await setUp();
    for (let i = 0; i < 4; i++) await auth.login('anna@example.com', 'wrong', IP).catch(() => undefined);
    await auth.login('anna@example.com', 'secret-pass', IP);
    expect(failures.rows).toHaveLength(0);
    for (let i = 0; i < 30; i++) await auth.login('anna@example.com', 'secret-pass', IP);
  });

  it('limits one IP address trying many emails', async () => {
    const { auth } = await setUp();
    for (let i = 0; i < 20; i++) await auth.login(`user${i}@example.com`, 'password123', IP).catch(() => undefined);
    await expect(auth.login('anna@example.com', 'secret-pass', IP)).rejects.toThrow(TooManyLoginAttempts);
  });
});
