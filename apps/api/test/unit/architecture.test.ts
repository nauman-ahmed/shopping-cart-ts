import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join, relative, sep } from 'node:path';

/**
 * Strict DDD rules, checked on every test run:
 * - Domain imports only its own module's domain and shared/domain
 * - Application imports only domains, its own application layer, shared/application,
 *   and other modules' published events (ordering/domain/events)
 * - Neither Domain nor Application imports a framework or a database driver
 */
const SRC = join(__dirname, '..', '..', 'src');
const MODULES = ['identity', 'catalog', 'cart', 'inventory', 'ordering', 'payment', 'shared'];

function files(dir: string): string[] {
  return readdirSync(dir).flatMap((name) => {
    const path = join(dir, name);
    return statSync(path).isDirectory() ? files(path) : path.endsWith('.ts') ? [path] : [];
  });
}

function imports(file: string): string[] {
  const source = readFileSync(file, 'utf8');
  return [...source.matchAll(/from '([^']+)'/g)].map((m) => m[1] ?? '');
}

/** Turns a relative import into "<module>/<layer>/..." so rules can be checked by prefix. */
function target(file: string, spec: string): string {
  if (!spec.startsWith('.')) return `package:${spec}`;
  return relative(SRC, join(file, '..', spec)).split(sep).join('/');
}

function violations(layer: 'domain' | 'application', allowed: (module: string, to: string) => boolean): string[] {
  return MODULES.flatMap((module) => {
    let dir: string;
    try {
      dir = join(SRC, module, layer);
      statSync(dir);
    } catch {
      return [];
    }
    return files(dir).flatMap((file) =>
      imports(file)
        .map((spec) => target(file, spec))
        .filter((to) => !allowed(module, to))
        .map((to) => `${relative(SRC, file)} -> ${to}`),
    );
  });
}

describe('architecture', () => {
  it('keeps the domain pure', () => {
    expect(violations('domain', (module, to) => to.startsWith(`${module}/domain/`) || to.startsWith('shared/domain/'))).toEqual([]);
  });

  it('keeps the application layer free of infrastructure, UI and frameworks', () => {
    const allowed = (module: string, to: string) =>
      to.startsWith('shared/domain/') ||
      to.startsWith('shared/application/') ||
      to.startsWith(`${module}/domain/`) ||
      to.startsWith(`${module}/application/`) ||
      to.startsWith('ordering/domain/events/');
    expect(violations('application', allowed)).toEqual([]);
  });

  it('actually finds the files it checks', () => {
    expect(files(join(SRC, 'ordering', 'domain')).length).toBeGreaterThan(3);
  });
});
