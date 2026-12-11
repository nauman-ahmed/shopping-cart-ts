import { Global, Module } from '@nestjs/common';
import { CustomerGuard } from '../http/current-customer';
import { Database } from '../shared/infrastructure/database';
import { AuthService } from './application/auth-service';
import { jwtSecretFromEnv, JwtTokenService, PgUserAccounts, ScryptPasswordHasher } from './infrastructure/identity-adapters';
import { AuthController } from './ui/auth.controller';

@Global()
@Module({
  providers: [
    {
      provide: AuthService,
      useFactory: (db: Database) => new AuthService(new PgUserAccounts(db), new ScryptPasswordHasher(), new JwtTokenService(jwtSecretFromEnv())),
      inject: [Database],
    },
    CustomerGuard,
  ],
  controllers: [AuthController],
  exports: [AuthService, CustomerGuard],
})
export class IdentityModule {}
