import { defineConfig } from 'vitest/config';

// Database tests share one test database: run files one after another so their clean-ups do not collide.
// The global setup first brings that database to the current schema (vitest.setup-db.ts).
export default defineConfig({ test: { fileParallelism: false, globalSetup: ['./vitest.setup-db.ts'] } });
