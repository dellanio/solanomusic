"""Gera as tabelas do relatório e os dois formatos do plano a partir das mesmas tarefas."""
from pathlib import Path
import re

HERE = Path(__file__).resolve().parent
OUTPUT = HERE.parents[1] / "build" / "documentacao"


def read(name):
    return (HERE / name).read_text(encoding="utf-8").strip()


def fixture(index):
    if index in (1, 20, 21, 52, 62):
        return "F03"
    if 22 <= index <= 35 or index in (51, 56, 60):
        return "F05"
    if 43 <= index <= 49:
        return "F04"
    if index in (58, 59):
        return "F06"
    if index in (2, 3, 4) or 8 <= index <= 17:
        return "F01"
    return "F02"


def checklist(code, name, deps, path, contract, action, expected):
    prerequisites = "Nenhum" if deps == "—" else ", ".join(deps.split())
    text = f"### {code} · {name}\n\n**Pré-requisitos** — {prerequisites}. "
    if path.endswith(".md"):
        return text + (
            f"**Registro** — `docs/{path}` · {contract}.\n\n"
            "- [ ] Preparar a coleta com amostras autorizadas e registrar a condição inicial.\n"
            f"- [ ] {action}\n"
            f"- [ ] **Critério de decisão** — {expected}\n"
            f"- [ ] Documentar os resultados, as limitações, o responsável e a decisão de avançar ou repetir. Revisar e registrar em `docs/{path}`.\n\n"
        )
    browser = path.startswith("web/")
    test = f"tests/{path}" + (".spec.ts" if browser else ".test.ts")
    command = ("npx playwright test " if browser else "npx vitest run ") + test
    return text + (
        f"**Amostra** — {fixture(int(code))}. **Contrato proposto** — `{contract}`.\n\n"
        f"- [ ] Escrever em `{test}` a prova seguinte. {action}\n"
        f"- [ ] Rodar `{command}` e confirmar a falha da asserção de comportamento.\n"
        f"- [ ] Criar ou ajustar `src/{path}.ts` para atender ao caso. **Aceite** — {expected}\n"
        f"- [ ] Repetir `{command}`, obter sucesso e verificar regressões da etapa.\n"
        f"- [ ] Revisar os dois arquivos e registrar o resultado com o assunto `SM-{code} {name}`.\n\n"
    )


def assemble():
    body = read("conteudo.txt")
    if body.count("!tarefas") != 1:
        raise ValueError("O relatório deve conter um marcador !tarefas.")
    md = read("plano-introducao.md") + "\n\n"
    groups, known = [], set()
    for group in re.split(r"^@", read("tarefas.txt"), flags=re.M)[1:]:
        first, *lines = group.strip().splitlines()
        title, description, gate, evidence = first.split("|")
        table = [f"@Plano|{title}|{description}", "|29 13 58|Tarefa|Após|Condição de aceite"]
        md += f"## {title}\n\n{description}\n\n"
        for line in lines:
            row = line.split("|")
            code, name, deps, path, contract, action, expected = row
            if code != f"{len(known) + 1:02}" or (deps != "—" and not set(deps.split()) <= known):
                raise ValueError(f"Tarefa ou dependência inválida em {line}")
            known.add(code)
            table.append(f"|{code} · {name}|{deps.replace(' ', ', ')}|{action} {expected}")
            md += checklist(*row)
        table.append(f"^{gate}|{evidence}")
        # As tabelas do PDF e do protótipo reproduzem a especificação 2.0.
        # Adendos posteriores integram os dois planos executáveis em Markdown.
        if not title.startswith("Adendo · "):
            groups.append("\n".join(table))
        md += f"**{gate}** — {evidence}\n\n"

    md += ("## Anexo · regressões obrigatórias\n\nExecutar em homologação e anexar evidências à decisão 63. "
           "Os identificadores entre colchetes remetem às fontes do relatório.\n\n")
    for code, action, expected in re.findall(r"^\|([MI]\d\d)\|([^|]+)\|(.+)$", body, re.M):
        md += f"- [ ] **{code}** · {action} {expected}\n"
    return body.replace("!tarefas", "\n\n".join(groups)), md


pages_text, markdown = assemble()


def write_plans():
    OUTPUT.mkdir(exist_ok=True, parents=True)
    # O leitor de tarefas do Superpowers exige a palavra inglesa Task no título.
    tasks = re.sub(r"^### (\d+) · ", r"### Task \1 · ", markdown, flags=re.M)
    for suffix, content in (("plano", markdown), ("tarefas", tasks)):
        (OUTPUT / f"solanomusic-{suffix}.md").write_text(content, encoding="utf-8", newline="\n")


if __name__ == "__main__":
    write_plans()
