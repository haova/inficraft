import { defineConfig } from "vite";

export default defineConfig({
  server: {
    host: "localhost",
    port: 26173,
    strictPort: true,
  },
  preview: {
    host: "localhost",
    port: 26174,
    strictPort: true,
  },
});
