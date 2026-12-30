import { fileURLToPath } from "node:url";
import { defineConfig } from "vitest/config";

const at = (path: string) => fileURLToPath(new URL(path, import.meta.url));

export default defineConfig({
  resolve: { alias: { "@": at("./src"), "server-only": at("./tests/empty.ts") } },
  // The tests must never send a real email or open a real database, whatever is set on this computer.
  test: {
    env: { SMTP_HOST: "", SMTP_PORT: "", SMTP_USER: "", SMTP_PASSWORD: "", MAIL_FROM: "", MONGODB_URI: "mongodb://127.0.0.1:1/none", STORE_REAL_LOGIN: "" },
    include: ["tests/**/*.test.ts"], globalSetup: "./tests/global.ts", testTimeout: 20_000, hookTimeout: 60_000 },
});
