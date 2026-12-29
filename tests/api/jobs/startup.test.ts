import { execFile } from "node:child_process";
import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { promisify } from "node:util";
import { expect, test } from "vitest";

// A rejeição do cliente de banco ocorre fora da chamada que abriu a fila.
// Exercitar em outro processo, sem herdar credenciais ou emuladores do operador.
test("SM-60 · a primeira varredura sem credencial mantém a API viva e as obras fechadas", async () => {
  const home = await mkdtemp(join(tmpdir(),"solano-api-"));
  try {
    const {stdout}=await promisify(execFile)(process.execPath,[
      "--import","tsx","--input-type=module","-e",`
        import { once } from "node:events";
        import { setTimeout as delay } from "node:timers/promises";
        import { initializeApp, deleteApp } from "firebase-admin/app";
        import { firebaseApi } from "./src/api/firebase.ts";
        const app=initializeApp({projectId:"demo-solano"});
        const server=firebaseApi(app,["https://editor.invalid"]);
        server.listen(0,"127.0.0.1");
        await once(server,"listening");
        const url="http://127.0.0.1:"+server.address().port;
        try {
          const health=async()=> (await (await fetch(url+"/healthz")).json()).ok;
          const alive=await health();
          const anonymous=await fetch(url+"/scores");
          const denied=await fetch(url+"/scores",{headers:{Origin:"https://outra.invalid"}});
          await delay(500);
          console.log(JSON.stringify([alive,anonymous.status,denied.status,await health()]));
        } finally {
          await new Promise(done=>server.close(done));
          await deleteApp(app);
        }
      `,
    ],{env:{
      HOME:home, NODE_ENV:"production",
      GOOGLE_APPLICATION_CREDENTIALS:join(home,"ausente.json"),
    }, timeout:15000});
    expect(JSON.parse(stdout)).toEqual([true,401,403,true]);
  } finally {
    await rm(home,{recursive:true,force:true});
  }
},20000);
