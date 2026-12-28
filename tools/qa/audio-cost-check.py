"""Recalcular cópias temporárias no Calc sem alterar o arquivo de entrega."""
import json
import math
from pathlib import Path
from subprocess import run
from tempfile import TemporaryDirectory
from xml.etree import ElementTree as xml
from zipfile import ZipFile

base = Path("build/qa/audio-service")
summary = json.loads((base / "service.json").read_text(encoding="utf-8"))["summary"]
ns = "{http://schemas.openxmlformats.org/spreadsheetml/2006/main}"
sheet = "xl/worksheets/sheet1.xml"
keys = ("vcpuSecond", "gibSecond", "apiCall", "read", "write", "delete", "egressGiB", "storageGiBHour")


def cells(root):
    return {c.attrib["r"]: c for c in root.iter(ns + "c")}


def copy_case(target, case):
    with ZipFile(base / "custo.xlsx") as src, ZipFile(target, "w") as dst:
        for name in src.namelist():
            data = src.read(name)
            if name == sheet and case != "vazia":
                root = xml.fromstring(data)
                values = cells(root)
                # Forçar o leitor a recalcular a partir das fórmulas da planilha.
                for c in values.values():
                    cached = c.find(ns + "v")
                    if c.find(ns + "f") is not None and cached is not None:
                        c.remove(cached)
                values["B2"].set("t", "inlineStr")
                xml.SubElement(xml.SubElement(values["B2"], ns + "is"), ns + "t").text = (
                    "xts" if case == "moeda" else "XTS"
                )
                for i, key in enumerate(keys, 7):
                    if case == "parcial" and i == 14:
                        continue
                    value = -1 if case == "negativo" and i == 8 else int(case == key)
                    xml.SubElement(values[f"C{i}"], ns + "v").text = str(value)
                data = xml.tostring(root, encoding="utf-8", xml_declaration=True)
            dst.writestr(name, data)


def check(file, expected):
    with ZipFile(file) as book:
        result = cells(xml.fromstring(book.read(sheet)))
    assert all(c.get("t") != "e" for c in result.values()), file
    for key, value in {
        "B3": 90, "D3": summary["serviceMs"]["p95"] / 1000,
        "B22": summary["perMinute"]["processCpuSeconds"],
        "B23": summary["measured"]["rssPeakBytes"] / 2**20,
        "D2": expected, "D15": expected, "D16": None if expected is None else expected * 90,
    }.items():
        read = result[key].findtext(ns + "v")
        if value is None:
            assert read in (None, ""), (file, key, read)
        else:
            assert math.isclose(float(read), value, rel_tol=1e-9, abs_tol=1e-12), (file, key, read, value)


# Os coeficientes de teste isolam cada unidade e nunca saem do diretório temporário.
with TemporaryDirectory() as temp:
    work = Path(temp).resolve()
    out = work / "recalc"
    out.mkdir()
    cases = dict.fromkeys(["vazia", "parcial", "negativo", "moeda"])
    cases["zero"] = 0
    cases.update({key: summary["perMinute"][key] for key in keys})
    for case in cases:
        copy_case(work / f"{case}.xlsx", case)
    run(["libreoffice", "-env:UserInstallation=" + (work / "perfil").as_uri(),
         "--headless", "--convert-to", "xlsx", "--outdir", str(out),
         *(str(p) for p in sorted(work.glob("*.xlsx")))], check=True, timeout=120)
    for case, expected in cases.items():
        check(out / f"{case}.xlsx", expected)
    print("SM59_PLANILHA", len(cases), "cenários conferidos no LibreOffice Calc.")
