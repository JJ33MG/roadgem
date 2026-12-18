// Brings the test database (TEST_DATABASE_URL) to the current prisma/schema.prisma before the tests run, so a new
// migration can never leave the database tests failing on a missing column. `db push` rather than `migrate deploy`:
// the local roamgem_test database was never baselined with migration history. Skipped without TEST_DATABASE_URL.
import { execFileSync } from 'node:child_process';

export default function setup() {
  const url = process.env.TEST_DATABASE_URL;
  if (!url) return;
  execFileSync('npx', ['prisma', 'db', 'push', '--skip-generate', '--accept-data-loss'], {
    env: { ...process.env, DATABASE_URL: url },
    stdio: ['ignore', 'ignore', 'inherit'],
  });
}
