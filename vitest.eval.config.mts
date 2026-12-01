import { fileURLToPath } from 'node:url';
import { defineConfig } from 'vitest/config';

// Feature 036 — Copilot evaluation (calls the real model; run on demand with `npm run eval:copilot`).
export default defineConfig({
  resolve: { alias: { '@': fileURLToPath(new URL('./src', import.meta.url)) } },
  test: { include: ['src/**/*.eval.ts'], testTimeout: 2_400_000 },
});
