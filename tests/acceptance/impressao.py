"""Conferir a prova do editor nos três PDFs e nas duas partes do ZIP da mesma revisão."""
from __future__ import annotations

import io
import json
import math
import subprocess
import sys
from pathlib import Path
from zipfile import ZipFile

import pymupdf
from PIL import Image

# Mesma tolerância da medição dos 66 perfis para o centro e a tinta da cabeça.
sys.path.insert(0, str(Path(__file__).resolve().parents[1] / "qa"))
from perfis import compact, head, require  # noqa: E402

ROOT = Path("build/qa")
SCALE = 4  # 288 dpi
PAGES = {"grade": [(1, 4), (5, 8)], "folha": [(1, 8)], "clarinete": [(1, 2), (3, 6), (7, 8)]}


def poppler(command, source):
    return subprocess.check_output(command, input=source, timeout=45)


def rasters(page, source, number):
    ref = page.get_pixmap(dpi=72 * SCALE, colorspace=pymupdf.csGRAY, alpha=False)
    data = poppler(["pdftoppm", "-r", str(72 * SCALE), "-gray", "-f", str(number),
                    "-l", str(number), "-singlefile", "-"], source)
    with Image.open(io.BytesIO(data)) as other:
        return {"MuPDF": Image.frombytes("L", (ref.width, ref.height), ref.samples),
                "Poppler": other.convert("L")}


def visible(image, box, label):
    x0, y0, x1, y1 = (round(q * SCALE) for q in box)
    require(0 <= x0 < x1 <= image.width and 0 <= y0 < y1 <= image.height, label + " fora da página")
    region = image.crop((x0 + 1, y0, x1 - 1, y1)) if x1 - x0 > 2 else image.crop((x0, y0, x1, y1))
    require(region.getextrema()[0] < 165, label + " sem tinta")


def attack(image, point, reader):
    # Excluir a linha auxiliar que atravessa o Dó. A haste isolada fica fora do centro.
    x, y = point["x"], point["y"]
    for top in (y - 2.0, y + 0.6):
        visible(image, (x - 1.8, top, x + 1.8, top + 1.4), f"{reader} · nota c.{point['index']}")


def check_words(text, words, expected, page_name):
    for token in words:
        count = int(token in expected)
        require(text.count(token) == count, f"{page_name} · {token} · {text.count(token)} ocorrências, esperadas {count}")
    for label in ("Exportar", "Desfazer", "Atalhos", "Confirmar", "BaixarPDF", "Verprova"):
        require(label not in text, f"{page_name} · controle impresso {label}")


def boxes(point, text, chars, images, used):
    x, y = point["x"], point["y"]
    top, lower = point["words"]
    gap = lower["y"] - top["y"]
    require(gap > 0, "As estrofes perderam a ordem vertical na prova")
    count = 0
    for word in (top, lower):
        token = word["text"]
        i = text.index(token)
        letters = chars[i:i + len(token)]
        box = pymupdf.Rect(letters[0]["bbox"])
        for letter in letters:
            box.include_rect(letter["bbox"])
            for reader, image in images.items():
                visible(image, letter["bbox"], f"{reader} · {token} · {letter['c']}")
            count += 1
        require(box.x0 <= x <= box.x1 and y < box.y0, f"{token} fora da coluna de sua nota")
        require(abs((box.y0 + box.y1) / 2 - word["y"]) < gap / 2, f"{token} afastada da linha da estrofe")
        for other, label in used:
            require(not box.intersects(other), f"Caixas de {token} e {label} se sobrepõem")
        used.append((box, token))
    return count


def inspect(source, proof, universe, origin):
    scope = proof["scope"]
    name = f"{origin}/{scope}"
    pages = proof["pages"]
    require([(p["first"], p["last"]) for p in pages] == PAGES[scope], f"{name} · quebra inesperada")
    strings = poppler(["pdftotext", "-raw", "-enc", "UTF-8", "-", "-"], source).decode("utf-8")
    poppler_text = [compact(s) for s in strings.split("\f") if s.strip()]
    report = []
    with pymupdf.open(stream=source, filetype="pdf") as doc:
        require(len(doc) == len(poppler_text) == len(pages), f"{name} · contagem de páginas")
        for index, page in enumerate(doc):
            reference = pages[index]
            identifier = f"{name} · página {index + 1}"
            require(all(math.isclose(actual, expected, abs_tol=0.1) for actual, expected in
                        zip((page.rect.width, page.rect.height), proof["paper"], strict=True)), identifier + " · papel")
            points = reference["points"]
            staffs = [0, 1] if scope == "grade" else [int(scope == "clarinete")]
            expected = [(staff, bar) for staff in staffs
                        for bar in range(reference["first"], reference["last"] + 1)]
            require([(p["staff"], p["index"]) for p in points] == expected, identifier + " · pauta incompleta")
            wanted = {word["text"] for p in points for word in p["words"]}
            require(len(wanted) == len(points) * 2, identifier + " · palavras de controle repetidas")
            chars = [c for block in page.get_text("rawdict")["blocks"]
                     for line in block.get("lines", []) for span in line["spans"]
                     for c in span["chars"] if not c["c"].isspace()]
            text = compact("".join(c["c"] for c in chars))
            check_words(text, universe, wanted, identifier + " · MuPDF")
            check_words(poppler_text[index], universe, wanted, identifier + " · Poppler")
            images = rasters(page, source, index + 1)
            vectors = page.get_drawings()
            glyphs, used = 0, []
            for point in points:
                try:
                    require(point["step"] == (-2 if point["staff"] == 0 else -1), "Altura escrita divergente")
                    head(page, vectors, point)
                    for reader, image in images.items():
                        attack(image, point, reader)
                    glyphs += boxes(point, text, chars, images, used)
                except ValueError as cause:
                    raise ValueError(f"{identifier} · compasso {point['index']} · {cause}") from cause
            report.append({"source": origin, "scope": scope, "page": index + 1,
                           "first": reference["first"], "last": reference["last"],
                           "heads": len(points), "words": len(used), "letters": glyphs})
    return report


def main():
    manifest = json.loads((ROOT / "i06-provas.json").read_text(encoding="utf-8"))
    proofs = {doc["scope"]: doc for doc in manifest["documents"]}
    require(set(proofs) == set(PAGES) and len(manifest["documents"]) == 3, "Faltam provas individuais")
    names = {d["name"] for d in proofs.values()}
    require(manifest["revision"] == 18 and len(names) == 3 and all(n.endswith(" · r18.pdf") for n in names)
            and manifest["zip"].endswith(" · r18.zip"), "Revisão ou nome de arquivo divergente")
    universe = {w["text"] for page in proofs["grade"]["pages"] for p in page["points"] for w in p["words"]}
    require(len(universe) == 32, "Cada palavra da grade identifica uma única pauta, estrofe e compasso")
    # A análise geral de fontes, vetores e diferença visual continua em tools/qa/pdf.py.
    audited = {item["name"]: item for item in json.loads((ROOT / "pdf.json").read_text(encoding="utf-8"))}
    report = []
    for scope, proof in proofs.items():
        path = ROOT / f"i06-{scope}.pdf"
        require(audited[path.name]["pages"] == len(PAGES[scope]), "Faltou a leitura vetorial de " + scope)
        report.extend(inspect(path.read_bytes(), proof, universe, "PDF"))
    with ZipFile(ROOT / "i06-partes.zip") as bundle:
        parts = [proofs["folha"], proofs["clarinete"]]
        require(sorted(bundle.namelist()) == sorted(part["name"] for part in parts), "Nomes repetidos ou parte perdida")
        for part in parts:
            # Abrir em memória, sem extrair entradas no disco.
            report.extend(inspect(bundle.read(part["name"]), part, universe, "ZIP"))
    data = {"revision": 18, "readers": ["MuPDF", "Poppler"], "pages": report}
    print("SM_I06", json.dumps(data, ensure_ascii=False))
    (ROOT / "i06.json").write_text(json.dumps(data, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")


if __name__ == "__main__":
    main()
