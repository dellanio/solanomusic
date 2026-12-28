"""Compare duas leituras independentes da prova salva pelo navegador."""
import json
from pathlib import Path
import subprocess

import pymupdf
from PIL import Image, ImageChops, ImageStat

root = Path("build/qa")
reports = []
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
            if index == 0:
                original.save(png)
            result = subprocess.check_output(["pdftoppm","-r","96","-f",str(index+1),"-l",str(index+1),"-singlefile","-png",str(path)])
            from io import BytesIO
            with Image.open(BytesIO(result)) as second:
                assert all(abs(a-b)<=1 for a,b in zip(original.size, second.size))
                difference = ImageChops.difference(original, second.convert("RGB"))
                mean = round(sum(ImageStat.Stat(difference).mean)/3, 4)
                assert mean < 6.0, "Diferença visual entre leitores"
            report["sizes"].append({"w":round(page.rect.width,3),"h":round(page.rect.height,3),
                "vectors":len(paths),"fonts":len(fonts),"readerDelta":mean})
        reports.append(report)
assert reports, "Sem PDF de controle"
print("SM_PDF", json.dumps(reports))
(root / "pdf.json").write_text(json.dumps(reports,ensure_ascii=False,indent=2)+"\n")
