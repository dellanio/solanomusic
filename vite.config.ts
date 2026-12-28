import { readFileSync, readdirSync } from "node:fs";
import { defineConfig } from "vite";
import { viteSingleFile } from "vite-plugin-singlefile";

// O HTML distribuído inclui os avisos das bibliotecas e das fontes que incorpora.
function licenses() {
  const names = [
    "react",
    "react-dom",
    "scheduler",
    "lucide-react",
    "fflate",
    "zod",
    "vexflow",
    "@fontsource/lora",
    "@fontsource-variable/inter",
  ];
  const paths = [
    ...names.map((name) => name + "/LICENSE"),
    ...readdirSync("node_modules/vexflow/licenses").map((name) => "vexflow/licenses/" + name),
  ];
  const firebase =
    "Firebase JS SDK (app, auth) · Copyright Google LLC · Apache License 2.0\n" +
    readFileSync("node_modules/firebase-admin/LICENSE", "utf8");
  return (
    firebase +
    "\n\n" +
    paths.map((path) => path + "\n" + readFileSync("node_modules/" + path, "utf8")).join("\n\n")
  );
}

export default defineConfig({
  plugins: [
    viteSingleFile(),
    {
      name: "creditos",
      apply: "build",
      transformIndexHtml(html) {
        const text = licenses().replaceAll("&", "&amp;").replaceAll("<", "&lt;");
        return html.replace("</body>", () => '<pre id="licencas" hidden>' + text + "</pre></body>");
      },
    },
  ],
  build: { target: "es2022" },
});
