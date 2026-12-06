import { defineConfig } from 'vitest/config'

/** API tests run serially in one forked worker against a separate test database (see scripts/test-db.mjs); coverage reports on services and integrations. */
export default defineConfig({
  test: {
    globals: true,
    environment: 'node',
    testTimeout: 30000,
    hookTimeout: 30000,
    passWithNoTests: true,
    pool: 'forks',
    maxWorkers: 1,
    globalSetup: ['./test/global-setup.ts'],
    setupFiles: ['./test/setup.ts'],
    coverage: {
      provider: 'v8',
      include: ['src/services/**/*.ts', 'src/integrations/**/*.ts'],
      exclude: ['**/*.d.ts'],
      reportsDirectory: './coverage',
      reporter: ['text', 'text-summary', 'json-summary', 'html']
    }
  }
})
