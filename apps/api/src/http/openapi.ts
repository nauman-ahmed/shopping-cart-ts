import { INestApplication } from '@nestjs/common';
import { ApiBody, ApiResponse, DocumentBuilder, OpenAPIObject, SwaggerModule } from '@nestjs/swagger';
import { z } from 'zod';

/**
 * OpenAPI docs are generated from the same Zod schemas that validate requests (and, in the e2e
 * tests, the responses), so the documentation cannot drift away from what the API really does.
 */
type JsonSchema = Record<string, unknown>;

const toOpenApi = (schema: z.ZodType, io: 'input' | 'output'): JsonSchema => z.toJSONSchema(schema, { target: 'openapi-3.0', io }) as JsonSchema;

export const RequestBody = (schema: z.ZodType, description?: string) => ApiBody({ schema: toOpenApi(schema, 'input'), description });

export const Responds = (status: number, description: string, schema?: z.ZodType) =>
  ApiResponse({ status, description, ...(schema ? { schema: toOpenApi(schema, 'output') } : {}) });

/** Every error has this shape; some add details (e.g. INSUFFICIENT_STOCK adds the product and quantities). */
export const ErrorBody = z
  .object({
    error: z.string().describe('Machine-readable code, e.g. INSUFFICIENT_STOCK'),
    message: z.string().describe('Human-readable explanation'),
  })
  .catchall(z.unknown());

export const Fails = (status: number, description: string) => Responds(status, description, ErrorBody);

export function buildOpenApiDocument(app: INestApplication): OpenAPIObject {
  const config = new DocumentBuilder()
    .setTitle('Shopping Cart API')
    .setDescription(
      [
        'Cart, checkout, orders and a fake payment provider, built with NestJS and strict Domain-Driven Design.',
        '',
        '**Try it:** call `POST /auth/login` with `anna@example.com` / `anna-demo-password`, copy the `accessToken`,',
        'click **Authorize** and paste it. The access token lasts 15 minutes; `POST /auth/refresh` gives a new one using the cookie set at login. Money values are euros (e.g. `25` or `9.5`).',
      ].join('\n'),
    )
    .setVersion('1.0')
    .addBearerAuth({ type: 'http', scheme: 'bearer', bearerFormat: 'JWT' })
    .addCookieAuth('refresh_token')
    .build();
  return SwaggerModule.createDocument(app, config);
}

export function setupDocs(app: INestApplication): void {
  SwaggerModule.setup('docs', app, () => buildOpenApiDocument(app), {
    jsonDocumentUrl: 'docs/openapi.json',
    customSiteTitle: 'Shopping Cart API docs',
    swaggerOptions: { persistAuthorization: true },
  });
}
