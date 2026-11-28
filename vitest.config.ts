import { defineConfig } from "vitest/config";
import react from "@vitejs/plugin-react";
import path from "path";

const COVERAGE_FLOOR = 90;

export default defineConfig({
  plugins: [react()],
  test: {
    environment: "jsdom",
    globals: true,
    setupFiles: ["./vitest.setup.ts"],
    include: ["tests/**/*.test.{ts,tsx}"],
    restoreMocks: true,
    coverage: {
      provider: "v8",
      reporter: ["text", "json-summary"],
      include: ["src/**/*.{ts,tsx}", "next.config.ts"],
      exclude: [
        // Type-only module: no runtime code to cover.
        "src/lib/domain/types.ts",
        // next/font and the HTML shell only run inside the Next.js runtime.
        "src/app/layout.tsx",
      ],
      // The build (and CI) fails if any metric drops below the floor.
      thresholds: {
        lines: COVERAGE_FLOOR,
        branches: COVERAGE_FLOOR,
        functions: COVERAGE_FLOOR,
        statements: COVERAGE_FLOOR,
      },
    },
  },
  resolve: {
    alias: {
      "@": path.resolve(__dirname, "./src"),
    },
  },
});
