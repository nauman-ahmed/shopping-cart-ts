import 'reflect-metadata';
import { INestApplication } from '@nestjs/common';
import { NestFactory } from '@nestjs/core';
import { AppModule } from './app.module';
import { ErrorFilter } from './http/error-filter';
import { setupDocs } from './http/openapi';

export async function createApp(): Promise<INestApplication> {
  const app = await NestFactory.create(AppModule, { logger: ['error', 'warn'] });
  app.useGlobalFilters(new ErrorFilter());
  app.enableCors();
  setupDocs(app); // Swagger UI at /docs, the OpenAPI JSON at /docs/openapi.json
  return app;
}
