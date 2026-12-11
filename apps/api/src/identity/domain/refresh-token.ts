import { DomainError } from '../../shared/domain/domain-error';
import { CustomerId } from '../../shared/domain/integer-id';

/**
 * A long-lived login, kept in an httpOnly cookie and exchanged for new short-lived access tokens.
 *
 * Refresh tokens rotate: each use revokes the token and issues a new one in the same family.
 * Only a hash is stored, so a leaked database does not leak usable tokens. If a token that was
 * already rotated is used again, someone has a copy of it, so the whole family is revoked.
 */
export class RefreshToken {
  private constructor(
    readonly id: number,
    readonly familyId: number,
    readonly userId: CustomerId,
    readonly tokenHash: string,
    readonly expiresAt: Date,
    private revokedAtValue: Date | null,
    private replacedByValue: number | null,
  ) {}

  /** Starts a new family at login. */
  static start(id: number, userId: CustomerId, tokenHash: string, now: Date, lifetimeSeconds: number): RefreshToken {
    return new RefreshToken(id, id, userId, tokenHash, RefreshToken.expiry(now, lifetimeSeconds), null, null);
  }

  static restore(
    id: number,
    familyId: number,
    userId: CustomerId,
    tokenHash: string,
    expiresAt: Date,
    revokedAt: Date | null,
    replacedBy: number | null,
  ): RefreshToken {
    return new RefreshToken(id, familyId, userId, tokenHash, expiresAt, revokedAt, replacedBy);
  }

  get revokedAt(): Date | null {
    return this.revokedAtValue;
  }

  get replacedBy(): number | null {
    return this.replacedByValue;
  }

  /** True when this token was already exchanged for a newer one: using it again means it was copied. */
  wasRotated(): boolean {
    return this.replacedByValue !== null;
  }

  isUsable(now: Date): boolean {
    return this.revokedAtValue === null && now < this.expiresAt;
  }

  /** Exchanges this token for the next one in the family; the new token has a fresh lifetime. */
  rotate(nextId: number, nextHash: string, now: Date, lifetimeSeconds: number): RefreshToken {
    if (!this.isUsable(now)) throw new InvalidRefreshToken();
    this.revokedAtValue = now;
    this.replacedByValue = nextId;
    return new RefreshToken(nextId, this.familyId, this.userId, nextHash, RefreshToken.expiry(now, lifetimeSeconds), null, null);
  }

  revoke(now: Date): void {
    this.revokedAtValue ??= now;
  }

  private static expiry(now: Date, lifetimeSeconds: number): Date {
    return new Date(now.getTime() + lifetimeSeconds * 1000);
  }
}

/** Missing, unknown, expired, revoked or reused: the client has to log in again. */
export class InvalidRefreshToken extends DomainError {
  constructor() {
    super('The session has expired or was ended; log in again');
  }
}

export interface RefreshTokens {
  nextId(): Promise<number>;
  /** Locks the row until the transaction ends, so two requests cannot rotate the same token. */
  findByHashForUpdate(tokenHash: string): Promise<RefreshToken | null>;
  save(token: RefreshToken): Promise<void>;
  /** Revokes every token of the family that is still active. */
  revokeFamily(familyId: number, now: Date): Promise<void>;
}
