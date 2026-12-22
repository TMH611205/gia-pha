import react from "@vitejs/plugin-react";
import { defineConfig } from "electron-vite";
import type { Plugin } from "vite";

const CSP = [
  "default-src 'none'",
  "script-src 'self'",
  // 'self' cho thư viện đọc PDF; blob: vì thư viện Excel nén, giải nén tệp lớn trong worker tạo từ blob.
  "worker-src 'self' blob:",
  "style-src 'self' 'unsafe-inline'",
  "font-src 'self' data:",
  "img-src 'self' data: blob: giapha:",
  "connect-src 'self' giapha:",
].join("; ");

/** Chỉ chèn CSP vào bản đóng gói; máy chủ dev của Vite cần script nội tuyến. */
const csp: Plugin = {
  name: "csp",
  apply: "build",
  transformIndexHtml: () => [
    {
      tag: "meta",
      attrs: { "http-equiv": "Content-Security-Policy", content: CSP },
      injectTo: "head-prepend",
    },
  ],
};

export default defineConfig({
  main: { build: { rollupOptions: { input: "src/main/index.ts" } } },
  preload: {
    build: {
      externalizeDeps: false,
      rollupOptions: {
        input: "src/preload/index.ts",
        // Preload chạy trong sandbox nên phải là CommonJS.
        output: { format: "cjs", entryFileNames: "[name].cjs" },
      },
    },
  },
  renderer: {
    root: "src/renderer",
    plugins: [react(), csp],
    // Giấy phép của các thư viện được gói kèm.
    build: { license: { fileName: "licenses.md" } },
  },
});
