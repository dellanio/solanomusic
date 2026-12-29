"""Prepara a documentação, as verificações e o núcleo musical em uma nova worktree."""

import os
from pathlib import Path
import shutil
import subprocess
import sys
import venv


ROOT = Path(__file__).resolve().parents[1]
ENV = ROOT / ".venv"
DOCS = ROOT / "tools" / "documentacao"


def main():
    if sys.version_info < (3, 10):
        sys.exit("Use Python 3.10 ou superior. Recomendado: Python 3.12.")
    if ENV.is_symlink() or ENV.resolve() != ENV:
        sys.exit("A pasta .venv deve ser local a esta worktree. Remova o compartilhamento no Orca.")
    if ENV.exists() and not (ENV / "pyvenv.cfg").is_file():
        sys.exit("A pasta .venv já existe e não é um ambiente virtual. Verifique seu conteúdo.")

    node = shutil.which("node")
    npm = shutil.which("npm")
    if not node or not npm:
        sys.exit("Instale Node.js 24.24.0 com npm para preparar o núcleo musical.")
    modules = ROOT / "node_modules"
    if modules.is_symlink() or modules.resolve() != modules:
        sys.exit("A pasta node_modules deve pertencer a esta worktree.")

    python = ENV / ("Scripts/python.exe" if os.name == "nt" else "bin/python")
    if not python.is_file():
        venv.create(ENV, with_pip=True)

    print("SolanoMusic · Instalando dependências da documentação e das provas em .venv", flush=True)
    subprocess.run(
        [str(python), "-m", "pip", "--disable-pip-version-check", "--require-virtualenv",
         "install", "-r", str(DOCS / "requirements.txt"),
         "-r", str(ROOT / "tools" / "qa" / "requirements.txt"),
         "-r", str(ROOT / "tools" / "qa" / "requirements-pdf.txt")],
        cwd=ROOT, check=True,
    )
    subprocess.run(
        [str(python), "-c", "import fitz, mido, reportlab"],
        cwd=ROOT, check=True,
    )
    print("SolanoMusic · Instalando as dependências travadas do núcleo musical", flush=True)
    subprocess.run(
        [npm, "ci", "--ignore-scripts", "--no-audit", "--no-fund", "--engine-strict"],
        cwd=ROOT, check=True,
    )
    print("SolanoMusic · Conferindo as fontes de impressão", flush=True)
    subprocess.run([str(python), "tools/qa/pdf_table.py"], cwd=ROOT, check=True)
    print("SolanoMusic · Ambiente pronto. Verifique o núcleo com npm run check.")


if __name__ == "__main__":
    main()
