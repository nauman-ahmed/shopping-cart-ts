import { AuthService } from '../../src/identity/application/auth-service';
import { InvalidCredentials, UserAccount, UserAccounts } from '../../src/identity/domain/user-account';
import { JwtTokenService, ScryptPasswordHasher } from '../../src/identity/infrastructure/identity-adapters';
import { CustomerId } from '../../src/shared/domain/integer-id';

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

describe('AuthService', () => {
  async function setUp() {
    const hasher = new ScryptPasswordHasher();
    const anna = new UserAccount(new CustomerId(25), 'Anna', 'anna@example.com', await hasher.hash('secret-pass'));
    const users: UserAccounts = {
      findByEmail: async (email) => (email === anna.email ? anna : null),
      findById: async (id) => (id.equals(anna.id) ? anna : null),
    };
    return new AuthService(users, hasher, new JwtTokenService(SECRET));
  }

  it('logs in and the token authenticates the same customer', async () => {
    const auth = await setUp();
    const result = await auth.login('ANNA@example.com', 'secret-pass');
    expect((await auth.authenticate(result.accessToken))?.value).toBe(25);
  });

  it('throws the same error for an unknown email and a wrong password', async () => {
    const auth = await setUp();
    await expect(auth.login('anna@example.com', 'nope')).rejects.toThrow(InvalidCredentials);
    await expect(auth.login('ghost@example.com', 'secret-pass')).rejects.toThrow(InvalidCredentials);
  });
});
