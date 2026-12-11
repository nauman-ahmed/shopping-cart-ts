import { createApp } from './app';

async function main(): Promise<void> {
  const app = await createApp();
  app.enableShutdownHooks();
  const port = Number(process.env.PORT ?? 3000);
  await app.listen(port);
  console.log(`Shopping cart API on http://localhost:${port}`);
}

void main();
