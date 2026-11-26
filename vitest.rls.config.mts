import { defineConfig } from "vitest/config";

// Integration tests against the real Supabase project (see tests/rls).
// Run with: npm run test:rls (loads .env.local). Not part of `npm test` or CI.
export default defineConfig({
  test: {
    environment: "node",
    include: ["tests/rls/**/*.rls.test.ts"],
    testTimeout: 60_000,
    hookTimeout: 60_000,
    fileParallelism: false,
  },
});
