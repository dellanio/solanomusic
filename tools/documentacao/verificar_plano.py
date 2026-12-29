"""Verifica o plano de execução inteiro, inclusive a ordem das regressões."""

from pathlib import Path
import re


root = Path(__file__).resolve().parents[2]
plano = (root / "docs/solanomusic-plano.md").read_text(encoding="utf-8")
tarefas = (root / "build/documentacao/solanomusic-tarefas.md").read_text(encoding="utf-8")
if tarefas != re.sub(r"^### (\d+) · ", r"### Task \1 · ", plano, flags=re.M):
    raise SystemExit("O plano de execução diverge do documento aprovado.")
if re.findall(r"^### Task (\d+) · ", tarefas, flags=re.M) != [f"{i:02}" for i in range(1, 64)]:
    raise SystemExit("A ordem das tarefas mudou.")
if re.findall(r"^\- \[ \] \*\*([MI]\d\d)\*\*", tarefas, flags=re.M) != [
    f"{grupo}{i:02}" for grupo in "MI" for i in range(1, 12)
]:
    raise SystemExit("O anexo deve incluir as regressões M01–M11 e I01–I11.")
print("Plano integral conferido: 63 tarefas e 22 regressões.")
