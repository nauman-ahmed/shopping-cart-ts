import { Controller, Get, Inject } from '@nestjs/common';
import { ApiOperation, ApiTags } from '@nestjs/swagger';
import { z } from 'zod';
import { Database } from '../shared/infrastructure/database';
import { Responds } from './openapi';

export const HealthResponse = z.strictObject({ status: z.literal('ok') });

/** Used by Docker and the hosting platform to see that the app and its database are up. */
@ApiTags('Health')
@Controller('health')
export class HealthController {
  constructor(@Inject(Database) private readonly db: Database) {}

  @Get()
  @ApiOperation({ summary: 'Check that the API can reach its database' })
  @Responds(200, 'The API and the database are up', HealthResponse)
  async check() {
    await this.db.query('SELECT 1');
    return { status: 'ok' as const };
  }
}
