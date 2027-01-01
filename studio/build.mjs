import { build } from "esbuild";
import { readFileSync, writeFileSync } from "node:fs";
import { resolve } from "node:path";

const read = (path) => readFileSync(path, "utf8");
const enc = (path) => readFileSync(path).toString("base64");
const dep = (path) => read("node_modules/" + path);
const stems = { piano:"Piano", guitar:"Violão / guitarra", bass:"Baixo", drums:"Bateria", other:"Outros", vocals:"Voz" };

function demo(title, i) {
  const prefix = "studio/amostras/" + i + "/";
  const json = name => JSON.parse(read(prefix + name + ".json"));
  const raw = json("notas"), filtered = json("filtrado");
  return {title, src: enc(prefix + "estudo.mp3"), duration: json("demucs").duration,
    tracks: Object.entries(stems).map(([k,name]) => ({
      k, name, src: enc(prefix + k + ".mp3"), raw: raw[k], rows: filtered[k],
    }))};
}

async function bundle(name, options) {
  const result = await build({ entryPoints:["studio/"+name], bundle:true, write:false,
    target:"es2022", minify:true, legalComments:"inline", ...options });
  return result.outputFiles[0].text;
}
async function studio() {
  const bridge = await bundle("bridge.ts", {globalName:"Solano"});
  const worker = await bundle("worker.js", {loader:{".bin":"binary"}});
  const examples = ["Estudo de ritmo","Estudo com acordes","Estudo em 96 bpm"].map(demo);
  const app = read("studio/studio.js")
    .replace("@@BP@@", Buffer.from(worker).toString("base64"))
    .replace("/*BUNDLED_DEMOS*/ []", () => JSON.stringify(examples));
  const slots = {
    INTERFONT:enc("node_modules/@fontsource-variable/inter/files/inter-latin-wght-normal.woff2"),
    MUSICFONT:dep("vexflow/build/esm/src/fonts/bravura.js").split("base64,")[1].split("'")[0],
    LUCIDELIB:dep("lucide/dist/umd/lucide.min.js").split("//# sourceMappingURL")[0],
    "@@BRIDGE@@":bridge, "@@ABC@@":dep("abcjs/dist/abcjs-basic-min.js"),
    "@@CSS@@":read("studio/estilo.css"), "@@APP@@":app,
  };
  const licenses = ["abcjs/LICENSE.md","lucide/LICENSE","@fontsource-variable/inter/LICENSE",
    "vexflow/licenses/Bravura.txt","zod/LICENSE","fflate/LICENSE","@spotify/basic-pitch/LICENSE"].map(dep);
  const html = read("studio/shell.html").replace(/INTERFONT|MUSICFONT|LUCIDELIB|@@[A-Z]+@@/g, key=>slots[key]);
  return html+"<!-- Basic Pitch, TensorFlow.js (Apache 2.0), abcjs, Lucide, Inter, Bravura, Zod, fflate\n"+
    [read("LICENSE"),...licenses].join("\n").replaceAll("--","—")+"-->";
}

// Write separately so the portable editor never inlines the model or demonstration audio.
export function studioPlugin() {
  return {
    name:"solanomusic-studio",
    configureServer(server) {
      server.middlewares.use(async (req,res,next)=>{
        if(req.url?.split("?")[0]!=="/studio.html")return next();
        try {
          const html=await studio();
          res.setHeader("Content-Type","text/html; charset=utf-8");
          res.end(html);
        } catch(err) {next(err)}
      });
    },
    async writeBundle(options) {
      writeFileSync(resolve(options.dir,"studio.html"),await studio());
    }
  };
}
