import { fileURLToPath } from "node:url";
import tailwindcss from "@tailwindcss/vite";
import react from "@vitejs/plugin-react";
import { defineConfig } from "vite";
import { viteStaticCopy } from "vite-plugin-static-copy";

export default defineConfig({
  base: "./",
  resolve: {
    alias: { "@": fileURLToPath(new URL("./src", import.meta.url)) },
  },
  build: {
    rolldownOptions: {
      output: {
        codeSplitting: {
          groups: [{ name: "pdfjs", test: /[\\/]pdfjs-dist[\\/]build[\\/]pdf\.mjs$/ }],
        },
      },
    },
  },
  plugins: [
    react(),
    tailwindcss(),
    viteStaticCopy({
      targets: [
        {
          src: "node_modules/pdfjs-dist/{cmaps,iccs,standard_fonts,wasm}",
          dest: "pdfjs",
          rename: { stripBase: 2 },
        },
        {
          src: "node_modules/@mssio/qpdf-wasm/{LICENSE,THIRD_PARTY_NOTICES.md}",
          dest: "licenses/qpdf",
          rename: { stripBase: 2 },
        },
        {
          src: "node_modules/@fontsource-variable/space-grotesk/LICENSE",
          dest: "licenses/space-grotesk",
          rename: { stripBase: true },
        },
      ],
    }),
  ],
});
