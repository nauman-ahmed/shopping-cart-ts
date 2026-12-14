import { DomainError } from '../../shared/domain/domain-error';

/** Failed logins inside the window, and when the oldest of them happened. */
export interface FailureWindow {
  count: number;
  oldest: Date | null;
}

export interface ThrottleLimits {
  /** Failures allowed for one email from one IP address: stops guessing one account's password. */
  perAccountAndIp: number;
  /** Failures allowed from one IP address over all emails: stops trying a leaked password list. */
  perIp: number;
  windowSeconds: number;
}

/**
 * Sliding-window limit on failed logins. Only failures count, so a busy office behind one IP is
 * not blocked by its own successful logins. The account limit is per IP on purpose: a global
 * lockout per email would let anyone lock a real user out of their account.
 */
export class LoginThrottle {
  static readonly DEFAULT_LIMITS: ThrottleLimits = { perAccountAndIp: 5, perIp: 20, windowSeconds: 15 * 60 };

  constructor(private readonly limits: ThrottleLimits = LoginThrottle.DEFAULT_LIMITS) {}

  get windowSeconds(): number {
    return this.limits.windowSeconds;
  }

  /** Start of the window that counts at this moment. */
  windowStart(now: Date): Date {
    return new Date(now.getTime() - this.limits.windowSeconds * 1000);
  }

  /** Throws when either limit is used up. Blocked attempts are not recorded, so a count never exceeds its limit. */
  check(accountAndIp: FailureWindow, ip: FailureWindow, now: Date): void {
    const waits = [this.wait(accountAndIp, this.limits.perAccountAndIp, now), this.wait(ip, this.limits.perIp, now)];
    const retryAfter = Math.max(0, ...waits.filter((w): w is number => w !== null));
    if (waits.some((w) => w !== null)) throw new TooManyLoginAttempts(Math.max(1, retryAfter));
  }

  /** Seconds until the oldest failure leaves the window and frees one attempt; null when not blocked. */
  private wait(window: FailureWindow, limit: number, now: Date): number | null {
    if (window.count < limit) return null;
    if (!window.oldest) return this.limits.windowSeconds;
    return Math.ceil((window.oldest.getTime() + this.limits.windowSeconds * 1000 - now.getTime()) / 1000);
  }
}

export class TooManyLoginAttempts extends DomainError {
  constructor(readonly retryAfterSeconds: number) {
    super(`Too many failed logins. Try again in ${TooManyLoginAttempts.describe(retryAfterSeconds)}.`);
  }

  override context(): Record<string, unknown> {
    return { retryAfterSeconds: this.retryAfterSeconds };
  }

  private static describe(seconds: number): string {
    if (seconds < 60) return `${seconds} second${seconds === 1 ? '' : 's'}`;
    const minutes = Math.ceil(seconds / 60);
    return `${minutes} minute${minutes === 1 ? '' : 's'}`;
  }
}

/** Where failed logins are remembered. Shared by all API instances, unlike an in-memory counter. */
export interface LoginFailures {
  /** Serializes login attempts from one IP address until the transaction ends. */
  lock(ip: string): Promise<void>;
  countForAccountAndIp(email: string, ip: string, since: Date): Promise<FailureWindow>;
  countForIp(ip: string, since: Date): Promise<FailureWindow>;
  record(email: string, ip: string, at: Date): Promise<void>;
  /** After a successful login the account's failures from that IP (this attempt included) are forgiven. */
  clear(email: string, ip: string): Promise<void>;
  /** Removes failures older than the window, so the table stays small. */
  prune(before: Date): Promise<void>;
}
