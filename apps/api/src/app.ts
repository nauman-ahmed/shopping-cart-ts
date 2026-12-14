import 'reflect-metadata';
import { INestApplication } from '@nestjs/common';
import { NestFactory } from '@nestjs/core';
import { NestExpressApplication } from '@nestjs/platform-express';
import { AppModule } from './app.module';
import { trustProxyFromEnv } from './http/client-ip';
import { ErrorFilter } from './http/error-filter';
import { setupDocs } from './http/openapi';

export async function createApp(): Promise<INestApplication> {
  const app = await NestFactory.create<NestExpressApplication>(AppModule, { logger: ['error', 'warn'] });
  app.set('trust proxy', trustProxyFromEnv()); // so req.ip is the visitor, not the load balancer
  app.useGlobalFilters(new ErrorFilter());
  app.enableCors();
  setupDocs(app); // Swagger UI at /docs, the OpenAPI JSON at /docs/openapi.json
  return app;
}
