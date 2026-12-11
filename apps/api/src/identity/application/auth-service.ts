import { CustomerId } from '../../shared/domain/integer-id';
import { InvalidCredentials, UserAccount, UserAccounts } from '../domain/user-account';
import { PasswordHasher, TokenService } from './ports';

export interface LoginResult {
  accessToken: string;
  tokenType: 'Bearer';
  expiresIn: number;
  user: { id: number; name: string; email: string };
}

export class AuthService {
  /** Checked when the email is unknown, so a failed login takes the same time either way. */
  private dummyHash: Promise<string> | null = null;

  constructor(
    private readonly users: UserAccounts,
    private readonly passwords: PasswordHasher,
    private readonly tokens: TokenService,
  ) {}

  async login(email: string, password: string): Promise<LoginResult> {
    const user = await this.users.findByEmail(email.trim().toLowerCase());
    const hash = user?.passwordHash ?? (await (this.dummyHash ??= this.passwords.hash('not-a-real-password')));
    const valid = await this.passwords.verify(password, hash);
    if (!user || !valid) throw new InvalidCredentials();

    const { token, expiresIn } = this.tokens.issue(user.id.value);
    return { accessToken: token, tokenType: 'Bearer', expiresIn, user: AuthService.profile(user) };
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

  private static profile(user: UserAccount) {
    return { id: user.id.value, name: user.name, email: user.email };
  }
}
