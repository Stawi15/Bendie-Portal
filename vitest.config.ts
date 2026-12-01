import { fileURLToPath } from 'node:url';
import { defineConfig } from 'vitest/config';

// Resolve the app's `@/` import alias (tsconfig paths) in unit tests.
export default defineConfig({
  resolve: { alias: { '@': fileURLToPath(new URL('./src', import.meta.url)) } },
});
