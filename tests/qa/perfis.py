"""Confere as saídas sintéticas de tests/qa/perfis.browser.test.ts em leitores independentes."""
from __future__ import annotations

import csv
import json
import math
import re
import unicodedata
from pathlib import Path

import mido
import pymupdf

ROOT = Path("build/qa/perfis-p0")
REPORT = ROOT.with_suffix(".tsv")
VIEWS = ("written", "concert")


def require(condition: bool, message: str) -> None:
    if not condition:
        raise ValueError(message)


def compact(value: str) -> str:
    return "".join(unicodedata.normalize("NFC", value).split())


def midi(path: Path, case: dict) -> int:
    score = mido.MidiFile(path, charset="utf-8")
    require(score.type == 1 and len(score.tracks) == 2, "esperadas uma regência e uma parte")
    require(score.ticks_per_beat > 0, "divisão de tempo MIDI inválida")
    require(score.tracks[1].name == case["name"], "nome da faixa divergente")
    programs, held, attacks = {}, {}, []
    ticks = 0
    for event in score.tracks[1]:
        ticks += event.time
        if event.type == "program_change":
            programs[event.channel] = event.program
        elif event.type == "note_on" and event.velocity:
            key = (event.channel, event.note)
            require(key not in held, "repetição antes de liberar a tecla")
            if case["program"] is None:
                require(event.channel == 9, "golpe fora do canal 10")
            else:
                require(event.channel != 9, "parte melódica no canal 10")
                require(programs.get(event.channel) == case["program"], "programa do timbre divergente")
            attacks.append((ticks, event.note))
            held[key] = ticks
        elif event.type in ("note_off", "note_on"):
            key = (event.channel, event.note)
            require(key in held and held.pop(key) < ticks, "liberação de nota ausente ou sem duração")
    require(not held, "tecla ainda pressionada no fim da faixa")
    expected = [(i * score.ticks_per_beat, n) for i, n in enumerate(case["pitches"])]
    require(attacks == expected, f"ataques diferentes da ficha, obtidos {attacks}")
    require(ticks == 4 * score.ticks_per_beat, "duração MIDI diferente de 4 tempos")
    return len(attacks)


def head(page, paths, point: dict) -> None:
    x, y = point["x"], point["y"]
    require(math.isfinite(x) and math.isfinite(y) and page.rect.contains(pymupdf.Point(x, y)), "nota fora do papel")
    candidates = []
    for item in paths:
        rect = item["rect"]
        # Ignorar linhas de pauta, hastes e o fundo branco da tablatura.
        if not item.get("fill") or min(item["fill"]) > 0.5:
            continue
        if not (1.5 <= rect.width <= 16 and 1.5 <= rect.height <= 14):
            continue
        dx = abs((rect.x0 + rect.x1) / 2 - x)
        dy = abs((rect.y0 + rect.y1) / 2 - y)
        candidates.append((dx, dy, rect))
    # O passo diatônico de uma pauta de 7 mm mede cerca de 2,5 pt.
    within = [r for dx, dy, r in candidates if dx <= 1.5 and dy <= 1.2]
    if not within:
        nearest = min(((round(dx, 2), round(dy, 2)) for dx, dy, _ in candidates),
                      key=lambda distance: sum(distance), default=None)
        raise ValueError(f"sem cabeça vetorial em ({x:.2f}, {y:.2f}), deslocamento mais próximo {nearest}")
    pix = page.get_pixmap(matrix=pymupdf.Matrix(3, 3), colorspace=pymupdf.csGRAY, clip=within[0], alpha=False)
    require(sum(sample < 160 for sample in pix.samples) >= 8, "contorno sem tinta visível no leitor")


def pdf(path: Path, case: dict, view: str, sample: dict) -> int:
    with pymupdf.open(path) as doc:
        require(doc.is_pdf and len(doc) == 1, "PDF ausente ou com paginação diferente")
        page = doc[0]
        require(abs(page.rect.width - 210 * 72 / 25.4) < 0.2 and
                abs(page.rect.height - 297 * 72 / 25.4) < 0.2, "página diferente de A4")
        require(not page.get_images(), "a página contém imagem raster")
        text = compact(page.get_text())
        require(compact("Ficha " + case["id"]) in text, "título da obra ausente")
        require(compact(case["name"]) in text, "nome do instrumento ausente")
        require(("somreal" in text) == (view == "concert"), "vista impressa divergente")
        paper, screen = sample["paper"]["notes"], sample["screen"]["notes"]
        require(len(paper) == len(screen) == 4, "a prova perdeu um dos quatro ataques")
        paths = page.get_drawings()
        for expected, point in zip(screen, paper, strict=True):
            require(point["step"] == expected["step"] and point["tab"] == expected["tab"],
                    "posição ou TAB da tela diferente da prova")
            head(page, paths, point)
        return len(paper)


def screen(path: Path, sample: dict) -> None:
    # Captura independente do SVG. Uma linha da pauta sozinha, uma haste ou
    # um alvo transparente não devem satisfazer os dois lados da cabeça.
    bitmap = pymupdf.Pixmap(path.read_bytes())
    require((bitmap.width, bitmap.height) == (1440, 1080), "captura da tela incompleta")
    require(len(sample["screen"]["notes"]) == 4, "faltou um ataque na tela")
    for i, point in enumerate(sample["screen"]["notes"]):
        x, y, gap = point["px"], point["py"], point["gap"]
        require(gap > 0 and gap < x < bitmap.width-gap and gap < y < bitmap.height-gap,
                f"ataque {i+1} fora da captura")
        for side in (-1, 1):
            # Omitir a linha que passa pelo centro e a linha imediatamente
            # acima ou abaixo de uma nota no espaço.
            dark = sum(
                max(bitmap.pixel(a, b)[:3]) < 160
                for a in range(math.floor(x-gap/2), math.ceil(x+gap/2))
                for b in range(math.floor(y-gap/2), math.ceil(y+gap/2))
                if abs(a+0.5-x) < 0.44*gap and 0.15*gap < side*(b+0.5-y) < 0.41*gap
            )
            require(dark >= 2, f"ataque {i+1} sem tinta na metade {side:+d} da cabeça")


def format_values(values: list) -> str:
    return ",".join(map(str, values))


def inspect(case: dict, run: str) -> tuple[list, bool]:
    key = case["id"]
    output = ROOT / key
    errors = []
    stored = {}
    checks = {"arquivo": False, "tela": False, "written": False, "concert": False, "midi": False}
    written = [pitch + case["offset"] for pitch in case["pitches"]]
    try:
        source = json.loads(output.with_suffix(".json").read_text(encoding="utf-8"))
        require(source["run"] == run and source["id"] == key, "registro de outro ensaio")
        require(source["nativeSize"] > 0 and source["revision"] == 4, "arquivo nativo sem as quatro edições")
        require(source["written"] == written, "transformação das alturas divergente")
        stored = source
        checks["arquivo"] = True
        require(not source["issues"], ", ".join(source["issues"]))
        for view in VIEWS:
            screen(ROOT / f"{key}-{view}.png", source["results"][view])
        checks["tela"] = True
    except Exception as exc:
        errors.append(f"edição e tela · {exc}")
    if stored:
        try:
            path = output.with_suffix(".mid")
            require(path.stat().st_size == stored["midiSize"], "tamanho MIDI divergente")
            checks["midi"] = midi(path, case) == 4
        except Exception as exc:
            errors.append(f"MIDI · {exc}")
        for view in VIEWS:
            try:
                checks[view] = pdf(ROOT / f"{key}-{view}.pdf", case, view, stored["results"][view]) == 4
            except Exception as exc:
                errors.append(f"PDF {view} · {exc}")
    issue = " / ".join(" ".join(message.split())[:400] for message in errors)
    if issue:
        print(key, issue)
    return [
        key, case["name"], format_values(case["pitches"]), format_values(written),
        *["OK" if value else "FALHA" for value in checks.values()], "pendente", issue,
    ], all(checks.values()) and not errors


def main() -> None:
    meta = json.loads((ROOT / "casos.json").read_text(encoding="utf-8"))
    cases = meta["cases"]
    require(len(cases) == len({row["id"] for row in cases}) == 66, "esperados 66 perfis P0 distintos")
    require(all(re.fullmatch("[a-z0-9-]+", row["id"]) for row in cases), "identificador inválido")
    passed = 0
    with REPORT.open("w", newline="", encoding="utf-8") as file:
        writer = csv.writer(file, delimiter="\t", lineterminator="\n")
        writer.writerow(["id", "instrumento", "real_ou_golpes", "escrita_ou_golpes", "edicao_e_reabertura",
                         "tela", "pdf_escrita", "pdf_real", "midi", "revisao_musical", "observacao"])
        for case in cases:
            result, ok = inspect(case, meta["run"])
            writer.writerow(result)
            passed += ok
    print(f"SM-36 · {passed}/{len(cases)} perfis completos. Revisão musical pendente.")
    if passed != len(cases):
        raise SystemExit(1)


if __name__ == "__main__":
    main()
