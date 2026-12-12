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
  optimizeDeps: {
    include: ["@pdf-lib/fontkit", "tesseract.js"],
  },
  build: {
    rolldownOptions: {
      output: {
        codeSplitting: {
          groups: [
            { name: "pdfjs", test: /[\\/]pdfjs-dist[\\/]build[\\/]pdf\.mjs$/ },
            { name: "pdf-lib", test: /[\\/]node_modules[\\/]pdf-lib[\\/]/ },
          ],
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
          src: "node_modules/@fontsource-variable/ibm-plex-sans/LICENSE",
          dest: "licenses/ibm-plex-sans",
          rename: { stripBase: true },
        },
        {
          src: [
            "node_modules/tesseract.js/dist/worker.min.js",
            "node_modules/tesseract.js-core/tesseract-core{,-simd,-relaxedsimd}-lstm.wasm.js",
            "node_modules/@tesseract.js-data/eng/4.0.0_best_int/eng.traineddata.gz",
            "node_modules/@fontsource/noto-sans/files/noto-sans-latin-400-normal.woff",
          ],
          dest: "ocr",
          rename: { stripBase: true },
        },
        {
          src: "node_modules/tesseract.js/{LICENSE.md,dist/worker.min.js.LICENSE.txt}",
          dest: "licenses/tesseract.js",
          rename: { stripBase: true },
        },
        {
          src: "node_modules/tesseract.js-core/LICENSE",
          dest: "licenses/tesseract.js-core",
          rename: { stripBase: true },
        },
        {
          src: "node_modules/@fontsource/noto-sans/LICENSE",
          dest: "licenses/noto-sans",
          rename: { stripBase: true },
        },
      ],
    }),
  ],
});
