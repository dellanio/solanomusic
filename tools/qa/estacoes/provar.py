"""Importar o mesmo SMF com dois executáveis reais em uma tela virtual isolada."""

from hashlib import sha256
import json
import os
from pathlib import Path
import signal
import subprocess as sp
import time

import mido

from ler import compare, lmms, rosegarden

INPUT = Path("/input/ensaio.mid")
OUT = Path("/out")
HOME = Path("/tmp/casa")


def reference():
    song = mido.MidiFile(INPUT, charset="utf-8")
    if (song.type, song.ticks_per_beat, len(song.tracks)) != (1, 960, 7):
        raise ValueError("Esperado o SMF 1 de seis partes com regência")
    tempos, meters, notes, names = [], [], [], []
    for track in song.tracks:
        tick, active = 0, {}
        for msg in track:
            tick += msg.time
            if msg.type == "set_tempo":
                tempos.append([tick, msg.tempo])
            if msg.type == "time_signature":
                meters.append([tick, msg.numerator, msg.denominator])
            if msg.type not in ("note_on", "note_off"):
                continue
            key = msg.channel + 1, msg.note
            if msg.type == "note_on" and msg.velocity:
                if key in active:
                    raise ValueError("Ataque simultâneo sobre a mesma tecla e canal")
                active[key] = tick
            else:
                start = active.pop(key)
                if start >= tick:
                    raise ValueError("Duração inválida na origem")
                notes.append([start, tick, msg.note, track.name, msg.channel + 1])
        if active or tick != 21120:
            raise ValueError("Faixa do controle incompleta")
        if any(n[3] == track.name for n in notes):
            names.append(track.name)
    if (len(names), len(notes), len(tempos), len(meters)) != (6, 35, 5, 2):
        raise ValueError("Conteúdo inesperado no SMF de controle")
    if [n[2] for n in notes if n[4] == 10] != [38] * 6:
        raise ValueError("Bateria de controle ausente do canal 10")
    return {"ppq": 960, "tempos": tempos, "meters": meters, "names": names,
            "notes": notes, "sha256": sha256(INPUT.read_bytes()).hexdigest()}


def launch(app):
    if app == "lmms":
        work = HOME / "lmms"
        (work / "projects").mkdir(parents=True)
        config = HOME / ".lmmsrc.xml"
        config.write_text(f"""<lmms version="1.2.2">
  <app configured="1" openlastproject="0" language="en" nommpz="1"/>
  <paths workingdir="{work}/" defaultsf2=""/>
  <mixer audiodev="Dummy (no sound output)" mididev="Dummy (no MIDI support)"/>
  <ui enableautosave="1" saveinterval="1" enablerunningautosave="1"/>
</lmms>""")
        return [app, "--config", str(config), "--import", str(INPUT)]
    usage = sp.run([app, "--help"], stdout=sp.PIPE, stderr=sp.STDOUT, timeout=5).stdout
    silent = "--nosound" if b"--nosound" in usage else "--nosequencer"
    return [app, "--nosplash", silent, str(INPUT)]


def xdo(*args, required=True):
    cmd = sp.run(["xdotool", *args], capture_output=True, text=True, timeout=2)
    if required:
        cmd.check_returncode()
    return cmd.stdout.strip()


def windows():
    ids = xdo("search", "--onlyvisible", "--name", ".", required=False).split()
    return [(wid, xdo("getwindowname", wid, required=False)) for wid in ids]


def send(wid, key):
    xdo("windowfocus", "--sync", wid)
    xdo("key", "--clearmodifiers", key)


def capture(app):
    sp.run(["scrot", "--silent", str(OUT / f"{app}.png")], timeout=4, check=False)


def save_project(app, process, destination):
    # A área de trabalho contém somente a estação ativa e seus diálogos.
    # Fechar boas-vindas e o aviso de SoundFont, nunca aprovar erros de leitura.
    deadline = time.monotonic() + (77 if app == "lmms" else 28)
    seen, stable, sent, typed = [], time.monotonic(), 0, False
    encoding_selected = False
    recovery = HOME / "lmms/recover.mmp"
    while time.monotonic() < deadline:
        time.sleep(0.25)
        if process.poll() is not None:
            raise RuntimeError(f"{app} saiu com código {process.returncode}")
        for path in ([destination, recovery] if app == "lmms" else [destination]):
            if path.exists() and path.stat().st_size:
                first = path.read_bytes()
                time.sleep(0.3)
                if path.exists() and first == path.read_bytes():
                    print(app, "gravou", path.name, len(first), "bytes", flush=True)
                    return first, path.name
        visible = windows()
        now = time.monotonic()
        if visible != seen:
            print(app, visible, flush=True)
            seen, stable = visible, now
        if not visible or now - stable < 0.65:
            continue
        # O Rosegarden 22.12 pergunta a codificação de Si♭ e Mi♭ durante
        # a importação. O painel de progresso e o diálogo usam o mesmo
        # título. O segundo fica acima e inicia com a lista em foco.
        dialogs = [wid for wid, title in visible if title == "Rosegarden"]
        if app == "rosegarden" and len(dialogs) == 2 and not encoding_selected:
            send(dialogs[-1], "Home")
            xdo("type", "--clearmodifiers", "--delay", "40", "utf-8")
            time.sleep(0.2)
            capture("codificacao")
            xdo("key", "Tab", "Return")
            encoding_selected, stable = True, now
            continue
        for wid, title in reversed(visible):
            label = title.lower()
            if "welcome" in label or "setup incomplete" in label:
                send(wid, "Escape" if "welcome" in label else "Return")
                stable = now
                break
            if "save" in label and not typed:
                send(wid, "ctrl+a")
                xdo("type", "--clearmodifiers", "--delay", "18", str(destination))
                xdo("key", "Return")
                typed = True
                break
        else:
            if not typed and now - stable > 1.8 and now - sent > 3:
                matches = [wid for wid, title in visible if f" - {app}" in title.lower()]
                if matches:
                    send(matches[-1], "ctrl+shift+s")
                    sent = now
    raise TimeoutError(f"{app} não gravou o projeto no prazo")


def inspect(app, extension, read):
    destination = HOME / ("controle." + extension)
    command = launch(app)
    print(command, flush=True)
    with (OUT / f"{app}.log").open("wb") as log:
        process = sp.Popen(command, stdout=log, stderr=sp.STDOUT, start_new_session=True)
        try:
            data, saved_as = save_project(app, process, destination)
            (OUT / destination.name).write_bytes(data)
            native = read(data)
            return {**native, "sha256": sha256(data).hexdigest(), "savedAs": saved_as}
        except Exception:
            capture(app)
            raise
        finally:
            if process.poll() is None:
                os.killpg(process.pid, signal.SIGTERM)
                try:
                    process.wait(timeout=2)
                except sp.TimeoutExpired:
                    os.killpg(process.pid, signal.SIGKILL)
                    process.wait(timeout=2)


def main():
    source = reference()
    report = {"source": source, "stations": {}, "errors": {}}
    for app, extension, read in (("lmms", "mmp", lmms), ("rosegarden", "rg", rosegarden)):
        try:
            version = sp.check_output(["dpkg-query", "-W", "-f=${Version}", app], text=True)
            native = inspect(app, extension, read)
            comparison = compare(source, native)
            report["stations"][app] = {"version": version, "observed": native, "comparison": comparison}
            print(app, version, len(native["notes"]), "notas", comparison, flush=True)
            if comparison["changed"] or comparison["unknown"] or not comparison["sameNotesByName"]:
                print(f"::warning::{app} exige revisão de fidelidade. Consulte estacoes.json.")
        except Exception as error:
            report["errors"][app] = repr(error)
            print(app, repr(error), flush=True)
        (OUT / "estacoes.json").write_text(json.dumps(report, ensure_ascii=False, indent=2) + "\n")
    if report["errors"] or len(report["stations"]) != 2:
        raise RuntimeError("A prova exige dois projetos nativos válidos e com notas")


if __name__ == "__main__":
    main()
