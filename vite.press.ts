import { resolve } from "node:path";
import { defineConfig } from "vite";
import { viteSingleFile } from "vite-plugin-singlefile";
import { auditModules, licenseNotices } from "./tools/qa/licenses";

export default defineConfig({
  root:resolve("src/press"),
  publicDir:false,
  envDir:false,
  plugins: [auditModules(), viteSingleFile(), licenseNotices(false)],
  worker: { plugins: () => [auditModules()] },
  build:{target:"es2022",outDir:resolve("build/press"),emptyOutDir:true},
});
