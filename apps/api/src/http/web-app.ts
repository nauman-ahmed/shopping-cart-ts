import { existsSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { INestApplication } from '@nestjs/common';
import express, { NextFunction, Request, Response } from 'express';

/**
 * Lets one server host both the API and the built React app (used by the Docker image).
 *
 * - `/api/...` is the API: the prefix is stripped, so the frontend calls the API the same way as
 *   behind the Vite dev proxy.
 * - Files from the web build (JS, CSS, images) are served as they are.
 * - Any other page a browser asks for (`Accept: text/html`, e.g. /cart after a reload) gets
 *   index.html, and React Router shows the right page.
 * - Everything else, including /docs and unprefixed API calls, goes to the API as before.
 */
export function serveWebApp(app: INestApplication, webDist: string): void {
  const root = resolve(webDist);
  const indexHtml = join(root, 'index.html');
  if (!existsSync(indexHtml)) throw new Error(`WEB_DIST has no index.html: ${root}`);

  const files = express.static(root, { index: false, maxAge: '1h' });
  const isDocs = (path: string) => path === '/docs' || path.startsWith('/docs/') || path.startsWith('/docs-');

  app.use((req: Request, res: Response, next: NextFunction) => {
    if (req.url === '/api' || req.url.startsWith('/api/') || req.url.startsWith('/api?')) {
      req.url = req.url.slice('/api'.length) || '/';
      return next();
    }
    if ((req.method !== 'GET' && req.method !== 'HEAD') || isDocs(req.path)) return next();

    files(req, res, () => {
      if (req.headers.accept?.includes('text/html')) return res.sendFile(indexHtml, { headers: { 'Cache-Control': 'no-cache' } });
      next();
    });
  });
}
