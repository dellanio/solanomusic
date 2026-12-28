"""Compare duas leituras independentes da prova salva pelo navegador."""
import json
from pathlib import Path
import subprocess

import pymupdf
from PIL import Image, ImageChops, ImageStat

root = Path("build/qa")
reports = []
problems = []

def audit_lyrics(page, path, index):
    expected = {"clarinete.pdf": 1, "flauta.pdf": 2, "grade.pdf": 4}.get(path.name)
    if not expected:
        return
    chars = [c for block in page.get_text("rawdict")["blocks"]
             for line in block.get("lines", []) for span in line["spans"]
             for c in span["chars"] if not c["c"].isspace()]
    text = "".join(c["c"] for c in chars)
    print("SM_TEXTO", path.name, index + 1, repr(text))
    raster = page.get_pixmap(dpi=288, colorspace=pymupdf.csGRAY)
    pixels = Image.frombytes("L", (raster.width, raster.height), raster.samples)
    for word in ("Luz", "Cor"):
        if text.count(word) != expected:
            problems.append((path.name, index + 1, word, "contagem", text.count(word), expected))
        start = 0
        while (at := text.find(word, start)) >= 0:
            for c in chars[at:at+len(word)]:
                x0, y0, x1, y1 = c["bbox"]
                box = (round(x0*4)+1, round(y0*4), round(x1*4)-1, round(y1*4))
                if box[0] >= box[2] or pixels.crop(box).getextrema()[0] > 165:
                    problems.append((path.name, index + 1, word, c["c"], "sem tinta"))
            start = at + len(word)
    if path.name == "grade.pdf" and ("Fl." not in text or "Cl." not in text):
        problems.append((path.name, "abreviação ausente"))

for path in sorted(root.glob("*.pdf")):
    with pymupdf.open(path) as document:
        info = subprocess.check_output(["pdfinfo", str(path)], text=True)
        count = int(next(line.split()[-1] for line in info.splitlines() if line.startswith("Pages:")))
        assert count == document.page_count > 0
        report = {"name":path.name, "pages": count, "sizes":[]}
        for index, page in enumerate(document):
            assert not page.get_images(), "Foi inserida uma imagem raster na prova vetorial"
            paths = page.get_drawings()
            assert len(paths) > 8, "Faltam linhas e símbolos da pauta"
            content = page.get_text()
            for word in ("Exportar", "Desfazer", "Atalhos", "Confirmar", "Baixar PDF"):
                assert word not in content
            fonts = page.get_fonts()
            assert fonts and all(document.extract_font(item[0])[3] for item in fonts)
            stem = path.with_name(path.stem + "-" + str(index+1))
            ref = page.get_pixmap(dpi=96)
            original = Image.frombytes("RGB", (ref.width, ref.height), ref.samples)
            png = stem.with_suffix(".png")
            original.save(png)
            audit_lyrics(page, path, index)
            result = subprocess.check_output(["pdftoppm","-r","96","-f",str(index+1),"-l",str(index+1),"-singlefile","-png",str(path)])
            from io import BytesIO
            with Image.open(BytesIO(result)) as second:
                assert all(abs(a-b)<=1 for a,b in zip(original.size, second.size))
                difference = ImageChops.difference(original, second.convert("RGB"))
                mean = round(sum(ImageStat.Stat(difference).mean)/3, 4)
                assert mean < 6.0, "Diferença visual entre leitores"
            report["sizes"].append({"w":round(page.rect.width,3),"h":round(page.rect.height,3),
                "vectors":len(paths),"fonts":len({item[0] for item in fonts}),"fontReferences":len(fonts),"readerDelta":mean})
        reports.append(report)
assert reports, "Sem PDF de controle"
print("SM_PDF", json.dumps(reports))
(root / "pdf.json").write_text(json.dumps(reports,ensure_ascii=False,indent=2)+"\n")

assert not problems, f"Texto invisível ou incompleto na prova: {problems}"
