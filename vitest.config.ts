import { defineConfig, mergeConfig } from 'vitest/config';
import viteConfig from './vite.config';

export default mergeConfig(
  viteConfig,
  defineConfig({
    test: {
      // Integration test suites share one isolated local PostgreSQL test database (TEST_DATABASE_URL).
      // Running files sequentially prevents cross-file TRUNCATE deadlocks during synthetic resets.
      fileParallelism: false,
    },
  }),
);
