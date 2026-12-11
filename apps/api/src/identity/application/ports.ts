export interface PasswordHasher {
  hash(password: string): Promise<string>;
  verify(password: string, hash: string): Promise<boolean>;
}

export interface IssuedToken {
  token: string;
  expiresIn: number; // seconds
}

/** Issues and checks access tokens. Returns null for any token it does not trust. */
export interface TokenService {
  issue(userId: number): IssuedToken;
  verify(token: string): { userId: number } | null;
}
