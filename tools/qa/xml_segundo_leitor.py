"""Conferência independente opcional dos controles locais gerados por tools/qa/xml.ts."""
from collections import Counter
from importlib.metadata import version
from pathlib import Path

from music21 import converter, note, spanner


def conferir(formato):
    def ler(nome):
        arquivo = Path("build/qa/xml") / f"{nome}.{formato}"
        return converter.parse(arquivo, forceSource=True)

    piano = ler("polifonia")
    assert len(piano.parts) == 2
    for pauta, base, cruzada in zip(piano.parts, (60, 36), (43, 67), strict=True):
        esperado = Counter(
            (4 * compasso, 4, altura + compasso)
            for compasso in range(2)
            for altura in (*range(base, base + 7), cruzada)
        )
        eventos = Counter((n.offset, n.quarterLength, n.pitch.midi) for n in pauta.flatten().notes)
        assert eventos == esperado, (eventos - esperado, esperado - eventos)
    ligaduras = Counter(
        tuple(n.pitch.midi for n in ligadura)
        for ligadura in piano.recurse().getElementsByClass(spanner.Slur)
    )
    assert ligaduras == Counter((p, p + 1) for base in (60, 36) for p in range(base, base + 8))

    violao = ler("cordas").toSoundingPitch()
    alturas = sorted(p.midi for acorde in violao.flatten().notes for p in acorde.pitches)
    assert alturas == [62, 66, 69], alturas
    curva = ler("andamento").flatten()
    fim = max(item["endTimeSeconds"] for item in curva.secondsMap if isinstance(item["element"], note.Note))
    print(f"{formato} · piano 32 ataques e 16 ligaduras · TAB {alturas} · rampa {fim:.3f} s (referência 7,433 s)")


if __name__ == "__main__":
    print("music21", version("music21"))
    for extensao in ("musicxml", "mxl"):
        conferir(extensao)
