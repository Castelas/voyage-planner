import { defineConfig } from "vitest/config";
import path from "path";

const templateRoot = path.resolve(import.meta.dirname);

export default defineConfig({
  root: templateRoot,
  resolve: {
    alias: {
      "@": path.resolve(templateRoot, "client", "src"),
      "@shared": path.resolve(templateRoot, "shared"),
      "@assets": path.resolve(templateRoot, "attached_assets"),
    },
  },
  test: {
    environment: "node",
    include: ["server/**/*.test.ts", "server/**/*.spec.ts"],
    // Session tokens are signed with JWT_SECRET; an empty key cannot sign.
    env: { JWT_SECRET: "test-secret" },
    // The files share one test database, and some tests need it in a known state (no email
    // account yet, for the first-account takeover), so they run one file at a time.
    fileParallelism: false,
  },
});
