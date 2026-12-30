"""Gerar, sem fontkit, as métricas das quatro edições fixadas do PDF.

Ferramenta de compilação do Orca e da imagem de impressão. Não aceita fontes enviadas pelo usuário.
A compilação verifica o tamanho e o SHA-256 de todos os bytes gerados.
"""
from base64 import b64decode
from hashlib import sha256
from io import BytesIO
import json
from math import floor
from pathlib import Path
import re
from tempfile import NamedTemporaryFile

from fontTools.pens.basePen import BasePen
from fontTools.ttLib import TTFont


ROOT = Path("tools/documentacao/fontes")
FACES = {
    "title": ROOT / "lora/Lora_700Bold.ttf",
    "subtitle": ROOT / "lora/Lora_400Regular.ttf",
    "body": ROOT / "inter/Inter_400Regular.ttf",
}
SYMBOLS = Path("node_modules/vexflow/build/esm/src/fonts/bravura.js")
TARGET = Path("build/fontes/tabela-pdf.json")
DIGEST = "35df2dfdfd2936c108ed4b3e9fbb1d435ff5dfbab23ac29a023d5f2306f10a41"


def pair(point):
    # Mesma convenção SVG para meios pontos, inclusive coordenadas negativas.
    return " ".join(str(floor(axis + 0.5)) for axis in point)


class Outline(BasePen):
    """Bravura nesta revisão contém contornos quadráticos simples."""

    def __init__(self, glyphs):
        super().__init__(glyphs)
        self.commands = []

    def _moveTo(self, point):
        self.commands.append("M" + pair(point))

    def _lineTo(self, point):
        self.commands.append("L" + pair(point))

    def _qCurveToOne(self, control, point):
        self.commands.append("Q" + pair(control) + " " + pair(point))

    def _closePath(self):
        self.commands.append("Z")


def music(font):
    rows = []
    glyphs = font.getGlyphSet()
    for point, name in sorted(font.getBestCmap().items()):
        pen = Outline(glyphs)
        glyph = glyphs[name]
        glyph.draw(pen)
        if pen.commands:
            rows.append([point, glyph.width, "".join(pen.commands)])
    return {"unitsPerEm": font["head"].unitsPerEm, "rows": rows}


def variants(font):
    # A revisão em negrito de Lora substitui U+0402 por meio de rvrn.
    rules = {}
    table = font["GSUB"].table
    for feature in table.FeatureList.FeatureRecord:
        if feature.FeatureTag == "rvrn":
            for index in feature.Feature.LookupListIndex:
                for subtable in table.LookupList.Lookup[index].SubTable:
                    rules.update(subtable.mapping)
    return rules


def text(font):
    head, os2, post = font["head"], font["OS/2"], font["post"]
    widths = font["hmtx"]
    cmap = font.getBestCmap()
    rules = variants(font)
    rows = []
    for point, name in sorted(cmap.items()):
        row = [point, font.getGlyphID(name), widths[name][0]]
        # Reproduzir o tratamento dos três escalares invisíveis da tabela
        # atual. Nenhuma regra adicional de composição é aplicada ao texto.
        drawn = cmap[32] if point in (0x034F, 0x200B, 0xFEFF) else rules.get(name, name)
        if drawn != name:
            row.append([[font.getGlyphID(drawn), widths[drawn][0]]])
        rows.append(row)
    return {
        "rows": rows, "unitsPerEm": head.unitsPerEm,
        "postscriptName": font["name"].getDebugName(6),
        "ascent": font["hhea"].ascent, "descent": font["hhea"].descent,
        "capHeight": os2.sCapHeight, "xHeight": os2.sxHeight,
        "italicAngle": int(post.italicAngle),
        "bbox": {"minX": head.xMin, "minY": head.yMin, "maxX": head.xMax, "maxY": head.yMax},
        "post": {"isFixedPitch": bool(post.isFixedPitch)},
        "head": {"macStyle": {"italic": bool(head.macStyle & 2)}},
        "OS/2": {"sFamilyClass": os2.sFamilyClass},
    }


def generate():
    resources = {name: path.read_bytes() for name, path in FACES.items()}
    match = re.search(rb"base64,([A-Za-z0-9+/=]+)", SYMBOLS.read_bytes())
    if not match:
        raise ValueError("Bravura indisponível.")
    resources["music"] = b64decode(match[1], validate=True)
    hashes = {key: sha256(raw).hexdigest() for key, raw in resources.items()}
    reference = json.loads(Path("tools/qa/pdf-reference.json").read_text(encoding="utf-8"))
    if hashes != reference["input"]:
        raise ValueError("A fonte diverge da edição de referência.")
    data = {"hashes": hashes}
    for name in ("music", "body", "title", "subtitle"):
        with TTFont(BytesIO(resources[name])) as font:
            data[name] = music(font) if name == "music" else text(font)
    return json.dumps(data, separators=(",", ":")).encode("ascii")


if __name__ == "__main__":
    result = generate()
    if sha256(result).hexdigest() != DIGEST:
        raise ValueError("A tabela gerada diverge da referência.")
    TARGET.parent.mkdir(parents=True, exist_ok=True)
    # Uma recompilação concorrente só deve encontrar a edição anterior ou a nova.
    stream = NamedTemporaryFile(dir=TARGET.parent, delete=False)
    temporary = Path(stream.name)
    try:
        with stream:
            stream.write(result)
        temporary.replace(TARGET)
    finally:
        temporary.unlink(missing_ok=True)
    print(TARGET, len(result), DIGEST)
