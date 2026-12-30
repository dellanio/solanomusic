"""Conferir os avisos dos leitores instalados no ambiente de compilação Linux."""
from hashlib import sha256
from importlib.metadata import distribution
import json
from pathlib import Path


def inspect_reader(package):
    return {
        "version": package.version,
        "license": package.metadata.get("License-Expression") or package.metadata.get("License"),
        "files": {
            str(path): sha256(package.locate_file(path).read_bytes()).hexdigest()
            for path in package.files or ()
            if "licenses" in path.parts or path.name.lower().startswith(
                ("license", "licence", "copying", "notice", "copyright")
            )
        },
    }


def verify(report):
    reference = Path(__file__).with_name("pdf-readers.json")
    expected = json.loads(reference.read_text(encoding="utf-8"))
    for name in sorted(expected.keys() | report.keys()):
        if name not in expected or name not in report or expected[name] != report[name]:
            raise ValueError(f"Revise a versão, a licença e os avisos de {name}.")


if __name__ == "__main__":
    data = {name: inspect_reader(distribution(name)) for name in ("fonttools", "Brotli")}
    evidence = Path("build/qa/leitores-fontes.json")
    evidence.parent.mkdir(exist_ok=True, parents=True)
    evidence.write_text(json.dumps(data, indent=2) + "\n", encoding="utf-8")
    print(evidence.read_text(encoding="utf-8"))
    verify(data)
