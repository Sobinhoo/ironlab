import { defineConfig } from 'vitest/config';

// Testes que precisam do Supabase local (`npm run db:start`). Fora do `npm test` padrão.
export default defineConfig({
  test: {
    include: ['tests/integration/**/*.test.ts'],
    environment: 'node',
    testTimeout: 30_000,
  },
});
