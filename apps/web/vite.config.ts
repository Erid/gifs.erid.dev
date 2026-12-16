import tailwindcss from "@tailwindcss/vite"
import react from "@vitejs/plugin-react"
import { defineConfig } from "vitest/config"

export default defineConfig({
  plugins: [react(), tailwindcss()],
  // `@/` points at src, matching `paths` in tsconfig.json. shadcn/ui components import through it.
  resolve: { alias: { "@": new URL("./src", import.meta.url).pathname } },
  test: {
    environment: "jsdom",
    env: { VITE_API_URL: "http://api.test" },
    setupFiles: ["./test/setup.ts"],
  },
})
