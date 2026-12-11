import { createApp } from './app';
import { serveWebApp } from './http/web-app';
import { setupDatabase } from './setup-database';

async function main(): Promise<void> {
  await setupDatabase(process.env.DATABASE_URL ?? 'postgres://localhost/shopping_cart');

  const app = await createApp();
  if (process.env.WEB_DIST) serveWebApp(app, process.env.WEB_DIST); // the Docker image also hosts the React app
  app.enableShutdownHooks();

  const port = Number(process.env.PORT ?? 3000);
  await app.listen(port, '0.0.0.0');
  console.log(`Shopping cart on http://localhost:${port}`);
}

void main();
