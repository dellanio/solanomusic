import { spawnSync } from "node:child_process";
import { existsSync } from "node:fs";
import { gzipSync } from "node:zlib";
import { expect, test } from "vitest";

// Projetos mínimos controlados. O CI com as duas estações lê os arquivos
// nativos completos gravados pelos aplicativos a partir de ensaio.mid.
function inspect(mode: "lmms" | "rosegarden" | "compare", input: string | Buffer) {
  const path = "tools/qa/estacoes/ler.py";
  if (!existsSync(path)) return null;
  const result = spawnSync("python3", [path, mode], { input, encoding: "utf8", timeout: 4000 });
  if (result.status !== 0) throw new Error(result.stderr || String(result.error));
  return JSON.parse(result.stdout);
}

test("I08 · LMMS lê notas na posição do padrão, bpm automatizado e fórmulas a 48 PPQ", () => {
  const mmp = `<multimedia-project type="song">
    <head timesig_numerator="4" timesig_denominator="4"><bpm id="17" value="120"/></head>
    <song><trackcontainer>
      <track type="0" name="Flauta"><instrumenttrack/>
        <pattern pos="192"><note key="60" pos="48" len="24" vol="121"/></pattern>
      </track>
      <track type="5"><automationpattern pos="0"><time pos="0" value="120"/>
        <time pos="192" value="90"/><object id="17"/></automationpattern>
        <automationpattern><time pos="0" value="7"/><object id="22"/></automationpattern>
      </track>
    </trackcontainer></song>
  </multimedia-project>`;
  expect(inspect("lmms", mmp)).toMatchObject({
    names: ["Flauta"], notes: [[4800, 5280, 72, "Flauta", null]],
    tempos: [[0, 500000], [3840, 666667]], meters: [[0, 4, 4]],
  });
});

test("I08 · Rosegarden lê gzip, tempo, canal de bateria, acordes e deslocamentos relativos", () => {
  const rg = gzipSync(`<rosegarden-data>
    <composition><track id="7" label="Bateria" instrument="2009"/>
      <timesignature time="0" numerator="3" denominator="4"/>
      <tempo time="0" tempo="9000000"/></composition>
    <segment start="3840" track="7">
      <chord>
        <event type="note" duration="960"><property name="pitch" int="38"/></event>
        <event type="note" duration="480"><property name="pitch" int="42"/></event>
      </chord>
      <event type="rest" duration="480"/>
      <event type="note" duration="240" timeOffset="240"><property name="pitch" int="36"/></event>
      <event type="note" duration="480" absoluteTime="6240"><property name="pitch" int="38"/></event>
    </segment>
    <studio><device><instrument id="2009" channel="9" type="midi">
      <bank percussion="true"/></instrument></device></studio>
  </rosegarden-data>`);
  expect(inspect("rosegarden", rg)).toMatchObject({
    names: ["Bateria"], tempos: [[0, 666667]], meters: [[0, 3, 4]],
    notes: [
      [3840, 4800, 38, "Bateria", 10], [3840, 4320, 42, "Bateria", 10],
      [5040, 5280, 36, "Bateria", 10], [6240, 6720, 38, "Bateria", 10],
    ],
  });
});

test("I08 · separa perda de encerramento e andamento de canal não observável", () => {
  const expected = {
    names: ["Voz"], notes: [[0, 960, 60, "Voz", 6]], tempos: [[0, 500000]], meters: [[0, 4, 4]],
  };
  const observed = { ...expected, notes: [[0, 480, 60, "Voz", null]], tempos: [[0, 600000]] };
  expect(inspect("compare", JSON.stringify({ expected, observed }))).toMatchObject({
    equal: ["names", "attacks", "meters"], changed: ["releases", "tempos"], unknown: ["channels"],
  });
  const duplicate = { ...expected, notes: [...expected.notes, ...expected.notes] };
  expect(inspect("compare", JSON.stringify({ expected, observed: duplicate }))).toMatchObject({
    changed: ["attacks", "releases", "channels"],
  });
});

test("I08 · projeto vazio, duração nula e arquivo truncado impedem a prova", () => {
  expect(() => inspect("lmms", "<multimedia-project><head/><song/></multimedia-project>")).toThrow();
  expect(() => inspect("rosegarden", gzipSync("<rosegarden-data/>").subarray(0, 9))).toThrow();
  const rg = `<rosegarden-data><composition><track id="1" label="Som"/></composition>
    <segment start="0" track="1"><event type="note" duration="0">
      <property name="pitch" int="60"/></event></segment></rosegarden-data>`;
  expect(() => inspect("rosegarden", gzipSync(rg))).toThrow();
});
