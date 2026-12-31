"""Gera a documentação localmente e verifica a equivalência com a edição 2.0."""
import argparse
import re
import subprocess
import sys

import fitz
from plano import HERE, OUTPUT, write_plans
import renderweb

PUBLISHED = HERE.parents[1] / "docs"
PDF = "solanomusic-especificacao.pdf"
HTML = "solanomusic-interativo.html"
PLAN = "solanomusic-plano.md"


def verify_pdf(doc):
    urls = set()
    for number, page in enumerate(doc, start=1):
        text = page.get_text()
        assert "solanomusic" in text, number
        assert not re.search(r"!(?:bars|ref|tarefas|paleta)|\*\*|\{Y\d", text), number
        for block in page.get_text("blocks"):
            assert block[0] > 20 and block[2] < page.rect.width - 20, number
            assert 0 <= block[1] and block[3] < page.rect.height - 10, number
        for link in page.get_links():
            if "uri" in link:
                assert link["uri"].startswith("https://")
                urls.add(link["uri"])
            if "page" in link:
                # PyMuPDF usa base zero para inteiros e base um em destinos nomeados.
                dest = link["page"]
                if isinstance(dest, str):
                    assert 1 <= int(dest) <= len(doc)
                else:
                    assert 0 <= dest < len(doc)
    assert {row[-1] for row in renderweb.refs} <= urls
    assert renderweb.all_times | renderweb.all_comments <= urls


def verify_published(doc):
    for name in (PLAN, HTML):
        assert (OUTPUT / name).read_bytes() == (PUBLISHED / name).read_bytes(), name
    with fitz.open(PUBLISHED / PDF) as published:
        assert len(doc) == len(published) == 75
        for idx in range(len(doc)):
            a, b = doc[idx], published[idx]
            assert a.rect == b.rect and a.get_text() == b.get_text(), idx + 1
            assert links(a) == links(b), idx + 1
            assert a.get_pixmap(dpi=72).samples == b.get_pixmap(dpi=72).samples, idx + 1
    print("Conferência com docs/ aprovada. HTML e plano idênticos. PDF equivalente nas 75 páginas.")


def links(page):
    return [(item["kind"], item["from"], item.get("uri"), item.get("page"))
            for item in page.get_links()]


def main():
    if not __debug__:
        sys.exit("Execute sem a opção -O para manter as verificações ativas.")
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--conferir", action="store_true", help="Comparar com os arquivos publicados em docs/")
    args = parser.parse_args()
    write_plans()
    for file in ("renderweb.py", "renderpdf.py"):
        subprocess.run([sys.executable, str(HERE / file)], check=True)

    md = (OUTPUT / PLAN).read_text(encoding="utf-8")
    sp = (OUTPUT / "solanomusic-tarefas.md").read_text(encoding="utf-8")
    ids = [f"{n:02}" for n in range(1, 65)]
    assert re.findall(r"^### (\d+) · ", md, re.M) == ids
    assert re.findall(r"^### Task (\d+) · ", sp, re.M) == ids
    assert re.findall(r"^- \[ \] \*\*([MI]\d+)\*\*", md, re.M) == [
        f"{group}{n:02}" for group in "MI" for n in range(1, 12)
    ]
    assert sum(len(group["candidatos"]) for group in renderweb.catalog) == 194
    with fitz.open(OUTPUT / PDF) as doc:
        assert len(doc) == len(renderweb.pages) + 2
        verify_pdf(doc)
        if args.conferir:
            verify_published(doc)
        print(f"PDF com {len(doc)} páginas. Plano com 64 tarefas e 22 testes de aceitação propostos.")


if __name__ == "__main__":
    main()
