import { defineConfig } from 'vitest/config'

/** API tests run serially in one forked worker against a shared Postgres; coverage reports on services and integrations. */
export default defineConfig({
  test: {
    globals: true,
    environment: 'node',
    testTimeout: 30000,
    hookTimeout: 30000,
    passWithNoTests: true,
    pool: 'forks',
    maxWorkers: 1,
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
