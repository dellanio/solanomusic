import { execFileSync } from "node:child_process";
import { existsSync } from "node:fs";
import { expect, test } from "vitest";

test("SM-52 a preparação do Orca inclui os leitores das provas de PDF e MIDI", () => {
  const python = process.platform === "win32" ? ".venv/Scripts/python.exe" : ".venv/bin/python";
  // A suíte também roda com npm isolado, sem a parte de documentação.
  const runtime = existsSync(python) ? python : process.platform === "win32" ? "python" : "python3";
  const requirements = execFileSync(runtime, ["-c", `
import runpy, subprocess
from pathlib import Path
from unittest.mock import patch
script = runpy.run_path("tools/orca_setup.py")
with patch.object(subprocess, "run") as run, patch("venv.create"):
    script["main"]()
calls = [c.args[0] for c in run.call_args_list]
for args in calls:
    if "pip" in args and "install" in args:
        for index, arg in enumerate(args):
            if arg == "-r":
                print(Path(args[index + 1]).read_text(encoding="utf-8"))
`], { encoding: "utf-8" });
  expect(requirements).toContain("PyMuPDF==");
  expect(requirements).toContain("mido==1.3.3");
});
