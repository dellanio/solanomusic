import { resolve } from "node:path";
import { defineConfig } from "vite";
import { viteSingleFile } from "vite-plugin-singlefile";

export default defineConfig({
  root:resolve("src/press"),
  publicDir:false,
  envDir:false,
  plugins:[viteSingleFile()],
  build:{target:"es2022",outDir:resolve("build/press"),emptyOutDir:true},
});
