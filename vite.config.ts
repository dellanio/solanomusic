import { defineConfig } from "vite";
import { viteSingleFile } from "vite-plugin-singlefile";
import { auditModules, licenseNotices } from "./tools/qa/licenses";

export default defineConfig({
  plugins: [auditModules(), viteSingleFile(), licenseNotices()],
  worker: { plugins: () => [auditModules()] },
  build: { target: "es2022" },
});
