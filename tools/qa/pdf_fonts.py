"""Meça em dois leitores a página A4 de controle criada no Vitest."""
from base64 import b64decode
from binascii import Error as DecodeError
from hashlib import sha256
from io import BytesIO
import json
from pathlib import Path
import re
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


def check_build(path):
    html = path.read_bytes()
    assert b"@pdf-lib/fontkit@" not in html
    for name in (b"Bravura", b"Inter Project Authors", b"Lora Project Authors"):
        assert name in html, (path, name)
    # O Vite pode incorporar o worker em base64 ou em JavaScript literal.
    chunks = []
    # Iniciar somente no começo de cada sequência para evitar repetir
    # milhares de comparações quando um fragmento fica abaixo do mínimo.
    for match in re.finditer(rb"(?<![A-Za-z0-9+/])[A-Za-z0-9+/]{16384,}={0,2}", html):
        try:
            chunk = b64decode(match.group(), validate=True)
        except DecodeError:
            continue
        if b"registerFontkit" in chunk:
            chunks.append(chunk)
    literal = b"registerFontkit" in html
    assert chunks or literal, (path, "worker PDF ausente")
    # Verificação adicional ao bloqueio de módulos no Vite. Procurar
    # sequências de dados que sobreviveriam à minificação do analisador.
    for entry in ("es", "umd"):
        module = Path(f"tools/qa/historico/node_modules/@pdf-lib/fontkit/dist/fontkit.{entry}.js").read_bytes()
        markers = {match.group()[:128] for match in re.finditer(rb"(?<![A-Za-z0-9+/])[A-Za-z0-9+/]{512,}", module)
                   if len(set(match.group()[:128])) > 30}
        assert markers, entry
        for chunk in [html, *chunks]:
            assert not any(token in chunk for token in markers), (path, "dados do analisador", entry)
    return {"bytes": len(html), "literal": literal, "pdfWorkersInBase64": len(chunks)}


path = Path("build/qa/fontes/ensaio.pdf")
report = measure(path)
print("SM61-LEITORES", json.dumps(report, ensure_ascii=False))
path.with_suffix(".json").write_text(json.dumps(report, ensure_ascii=False, indent=2) + "\n")
baseline = json.loads(Path("tools/qa/pdf-reference.json").read_text())
assert report == baseline["report"], (report, baseline)
for html in (Path("dist/index.html"), Path("build/press/index.html")):
    print("SM61-HTML", html, json.dumps(check_build(html)))
