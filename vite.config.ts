import { fileURLToPath } from "node:url";
import tailwindcss from "@tailwindcss/vite";
import react from "@vitejs/plugin-react";
import { defineConfig } from "vite";
import { viteStaticCopy } from "vite-plugin-static-copy";
import { resolveSiteUrl, staticPages } from "./build/static-pages.ts";

const siteUrl = resolveSiteUrl(process.env.SITE_URL);

export default defineConfig({
  base: "./",
  define: { __SITE_URL__: JSON.stringify(siteUrl) },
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
    staticPages(siteUrl),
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
          src: "node_modules/@embedpdf/pdfium/{LICENSE,LICENSE.pdfium}",
          dest: "licenses/pdfium",
          rename: { stripBase: true },
        },
        {
          src: "node_modules/@fontsource-variable/inter/LICENSE",
          dest: "licenses/inter",
          rename: { stripBase: true },
        },
        {
          src: "node_modules/@fontsource-variable/manrope/LICENSE",
          dest: "licenses/manrope",
          rename: { stripBase: true },
        },
        {
          src: "node_modules/@heroui/react/LICENSE",
          dest: "licenses/heroui",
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
