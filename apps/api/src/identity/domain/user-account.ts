import { DomainError } from '../../shared/domain/domain-error';
import { CustomerId } from '../../shared/domain/integer-id';

export class UserAccount {
  constructor(
    readonly id: CustomerId,
    readonly name: string,
    readonly email: string,
    readonly passwordHash: string,
  ) {}
}

/** Same answer for an unknown email and a wrong password, so attackers cannot find out which emails exist. */
export class InvalidCredentials extends DomainError {
  constructor() {
    super('Email or password is wrong');
  }
}

export interface UserAccounts {
  findByEmail(email: string): Promise<UserAccount | null>;
  findById(id: CustomerId): Promise<UserAccount | null>;
}
