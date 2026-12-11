import { setupDatabase } from '../../src/setup-database';

describe('setupDatabase', () => {
  it('does nothing when DB_SETUP is not set', async () => {
    await expect(setupDatabase('postgres://unreachable.invalid/x', undefined)).resolves.toBeUndefined();
  });

  it('rejects an unknown mode before connecting', async () => {
    await expect(setupDatabase('postgres://unreachable.invalid/x', 'always')).rejects.toThrow(/if-empty/);
  });
});
