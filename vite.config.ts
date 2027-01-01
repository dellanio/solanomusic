import { studioPlugin } from "./studio/build.mjs";
import { defineConfig } from "vite";
import { viteSingleFile } from "vite-plugin-singlefile";
import { auditModules, licenseNotices } from "./tools/qa/licenses";
import { pdfFonts } from "./tools/qa/pdf-fonts";

export default defineConfig({
  plugins: [auditModules(), pdfFonts(), viteSingleFile(), licenseNotices(), studioPlugin()],
  worker: { plugins: () => [auditModules(), pdfFonts()] },
  build: { target: "es2022" },
});
