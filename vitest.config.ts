import { defineConfig } from "vitest/config";
import path from "node:path";
import os from "node:os";

export default defineConfig({
  test: {
    setupFiles: ["./src/test-setup.ts"],
    isolate: true,
    pool: "forks",
    testTimeout: 10000, // 10 second timeout for slow disk operations
    exclude: [
      "**/node_modules/**",
      "**/dist/**",
      "**/history/**",
      "**/logs/**",
      "**/ltm/**"
    ]
  },
});
