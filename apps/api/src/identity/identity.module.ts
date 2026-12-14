import { Global, Module } from '@nestjs/common';
import { CustomerGuard } from '../http/current-customer';
import { Clock } from '../shared/application/clock';
import { Database } from '../shared/infrastructure/database';
import { PgTransactionManager } from '../shared/infrastructure/pg-transaction-manager';
import { CLOCK } from '../shared/shared.module';
import { AuthService } from './application/auth-service';
import {
  CryptoRefreshTokenSecrets,
  jwtSecretFromEnv,
  JwtTokenService,
  PgLoginFailures,
  PgRefreshTokens,
  PgUserAccounts,
  ScryptPasswordHasher,
} from './infrastructure/identity-adapters';
import { AuthController } from './ui/auth.controller';

@Global()
@Module({
  providers: [
    {
      provide: AuthService,
      useFactory: (db: Database, transactions: PgTransactionManager, clock: Clock) =>
        new AuthService(
          new PgUserAccounts(db),
          new ScryptPasswordHasher(),
          new JwtTokenService(jwtSecretFromEnv()),
          new PgRefreshTokens(db),
          new CryptoRefreshTokenSecrets(),
          transactions,
          clock,
          new PgLoginFailures(db),
        ),
      inject: [Database, PgTransactionManager, CLOCK],
    },
    CustomerGuard,
  ],
  controllers: [AuthController],
  exports: [AuthService, CustomerGuard],
})
export class IdentityModule {}
