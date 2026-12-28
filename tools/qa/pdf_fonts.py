"""Meça em dois leitores a página A4 de controle criada no Vitest."""
from hashlib import sha256
from io import BytesIO
import json
from pathlib import Path
from subprocess import check_output
from unicodedata import normalize

from PIL import Image
import pymupdf


def hashes(image):
    return {"pixels": list(image.size), "rgb": sha256(image.convert("RGB").tobytes()).hexdigest()}


def measure(path):
    with pymupdf.open(path) as doc:
        assert doc.page_count == 1
        page = doc[0]
        assert not page.get_images()
        assert len(page.get_drawings()) >= 14
        fonts = sorted({f[0] for f in page.get_fonts()})
        assert len(fonts) == 3 and all(doc.extract_font(f)[3] for f in fonts)
        text = {}
        for reader, value in {"mupdf": page.get_text(),
                              "poppler": check_output(["pdftotext", "-enc", "UTF-8", path, "-"], text=True)}.items():
            text[reader] = "".join(normalize("NFC", value).split())
            for expected in ("CançãodeSãoLuís", "Órgão,flautaeclarinete", "Ação,café,avô,coraçãoemão.",
                             "0123456789", "Elisãoentresílabas", "Dórémi"):
                assert expected in text[reader], (reader, expected, text[reader])
        raster = page.get_pixmap(dpi=144)
        mupdf = Image.frombytes("RGB", (raster.width, raster.height), raster.samples)
        png = check_output(["pdftoppm", "-r", "144", "-singlefile", "-png", path])
        with Image.open(BytesIO(png)) as poppler:
            return {"mupdf": hashes(mupdf), "poppler": hashes(poppler), "text": text,
                    "vectors": len(page.get_drawings()), "size": [round(n, 3) for n in page.rect]}


path = Path("build/qa/fontes/ensaio.pdf")
report = measure(path)
print("SM61-LEITORES", json.dumps(report, ensure_ascii=False))
path.with_suffix(".json").write_text(json.dumps(report, ensure_ascii=False, indent=2) + "\n")
