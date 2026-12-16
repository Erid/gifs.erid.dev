import tailwindcss from "@tailwindcss/vite"
import react from "@vitejs/plugin-react"
import { defineConfig } from "vitest/config"

export default defineConfig({
  plugins: [react(), tailwindcss()],
  test: {
    environment: "jsdom",
    env: { VITE_API_URL: "http://api.test" },
    setupFiles: ["./test/setup.ts"],
  },
})
