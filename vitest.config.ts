import { fileURLToPath } from 'node:url'
import { defineConfig } from 'vitest/config'

export default defineConfig({
  resolve: {
    alias: {
      '~': fileURLToPath(new URL('./src', import.meta.url)),
    },
  },
  test: {
    include: ['src/**/*.test.ts'],
    // the Postgres-in-WebAssembly tests start a database each, which can take a while on a slow disk or a
    // busy laptop. These limits are about being safe on any machine, not about the tests being slow here.
    testTimeout: 60_000,
    hookTimeout: 60_000,
  },
})
