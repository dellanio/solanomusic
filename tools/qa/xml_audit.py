"""Auditoria local de controles sintéticos. --prepare baixa somente os XSD."""
import argparse
import base64
from collections import Counter
from fractions import Fraction
import hashlib
from http.client import IncompleteRead
from importlib.metadata import version
from io import BytesIO
import json
import math
from pathlib import Path
import subprocess
from time import sleep
from urllib.request import Request, urlopen
from zipfile import ZipFile, ZIP_STORED

from lxml import etree
import mido
import verovio

XSD = Path("build/xml-xsd")
OUT = Path("build/qa/xml")
REVISION = "799e2defb2ece0ae7bafe08dcbcac25b2c631d53"  # w3c-cg/musicxml v4.0
SHA256 = {
    "musicxml": "bfe37ed25a9ec00e6f2591d53df260b84efe12aed209ba3ac0a76f9287665a99",
    "container": "deddcc2f51e856de21397bbe25e2cf304ca9e3253b0d25dcc6349c390bc22fa6",
    "xml": "616a3077df5cfc954ac74a75abe9697b95eef7a85dbe09367d995a483e840eb5",
    "xlink": "6e601f8eeb41618b50e4c7f944dff754e57ea43b602755470dda24c9c2f6df92"
}

# Ordem do documento, por parte e compasso. Cada tupla delimita voz, início,
# duração em terços de semínima e som MIDI real. Pausa = None, ornamento = 0 de duração.
EXPECTED = {
    "marcos": [[[(1, 0, 12, {200: 53, 201: 55, 203: 57}.get(n))] for n in range(1, 204)]],
    "ornamentos": [[
        [(1, 0, 0, 67), (1, 0, 1, 62), (1, 1, 1, 64), (1, 2, 1, 65), (1, 3, 6, 67), (1, 9, 3, 69)],
        [(1, 0, 12, 72)],
    ]],
    "versos": [[
        [(1, 0, 3, 60), (1, 3, 3, None), (1, 6, 3, 62), (1, 9, 3, 64), (2, 0, 12, 48)],
        [(1, 0, 3, 65), (1, 3, 3, 67), (1, 6, 3, 67), (1, 9, 3, 69), (2, 0, 12, 50)],
    ]],
    "cordas": [[[(1, 0, 12, 62), (1, 0, 12, 66), (1, 0, 12, 69)]]],
    "bateria": [[[
        (1, 0, 0, 42), (1, 0, 3, 38), (1, 3, 3, 37), (1, 6, 3, 42), (1, 9, 3, 46), (2, 0, 12, 36),
    ]]],
    "conjunto": [
        [[(1, 0, 12, 60)]], [[(1, 0, 12, 60)]], [[(1, 0, 12, 72)]],
        [[(1, 0, 12, 48), (5, 0, 12, 36)]], [[(1, 0, 12, 60)]], [[(1, 0, 12, 38)]],
    ],
}


# Duas pautas com oito vozes, incluindo as notas entre pautas nas vozes 12 e 16.
EXPECTED["polifonia"] = [[
    [(voice, 0, 12, key + i) for voice, key in
     zip([1, 2, 3, 4, 9, 10, 11, 12, 5, 6, 7, 8, 13, 14, 15, 16], [*range(60, 68), *range(36, 44)])]
    for i in (0, 1)
]]
EXPECTED["diagrama"] = EXPECTED["cordas"]
EXPECTED["cruzamento"] = [[
    [(1, 0, 12, 72), (5, 0, 12, 48)], [(1, 0, 12, 72), (5, 0, 12, 50)],
]]
EXPECTED["forma"] = [[[(1, 0, 12, key)] for key in range(60, 69)]]
EXPECTED["andamento"] = [[[(1, 0, 12, key)] for key in range(60, 63)]]
ROUTE = [60, 61, 62, 60, 63, 64, 65, 66, 64, 65, 68]
GRADUAL_SECONDS = 5 + 6 * math.log(1.5)
EXPECTED["quintina"] = [[[
    *((1, Fraction(3 * n, 5), Fraction(3, 5), None if n == 2 else 64) for n in range(5)),
    *EXPECTED["versos"][0][0][1:],
], EXPECTED["versos"][0][1]]]


def require(valid, message):
    if not valid:
        raise ValueError(message)


def download_schema(name):
    # Rotas oficiais distintas para o mesmo objeto imutável. Uma resposta
    # completa com hash incorreto sempre encerra o preparo.
    raw = f"https://raw.githubusercontent.com/w3c-cg/musicxml/{REVISION}/schema/{name}.xsd"
    api = f"https://api.github.com/repos/w3c-cg/musicxml/contents/schema/{name}.xsd?ref={REVISION}"
    for attempt, url in enumerate((raw, api, raw), start=1):
        try:
            request = Request(url, headers={"Accept": "application/vnd.github.raw+json"})
            with urlopen(request, timeout=20) as remote:
                data = remote.read(512 * 1024)
                if remote.length:
                    raise IncompleteRead(data)
                return data
        except (OSError, IncompleteRead):
            if attempt == 3:
                raise
            print("SM_XML XSD", name, "indisponível na tentativa", attempt, flush=True)
            sleep(attempt)


def schema_bytes(name, prepare=False):
    path = XSD / (name + ".xsd")
    data = path.read_bytes() if path.is_file() else None
    if prepare and (data is None or hashlib.sha256(data).hexdigest() != SHA256[name]):
        data = download_schema(name)
    require(data is not None, f"Prepare os esquemas antes da auditoria: {name}")
    require(hashlib.sha256(data).hexdigest() == SHA256[name], f"XSD divergente: {name}")
    if prepare:
        XSD.mkdir(parents=True, exist_ok=True)
        path.write_bytes(data)
    return data


class LocalOnly(etree.Resolver):
    def resolve(self, url, public_id, context):
        for name in ("xml", "xlink"):
            if url == f"http://www.musicxml.org/xsd/{name}.xsd":
                return self.resolve_string(schema_bytes(name), context)
        raise ValueError("Importação de recurso externo fora da lista de XSD.")


def parse(data):
    parser = etree.XMLParser(resolve_entities=False, no_network=True, load_dtd=False, huge_tree=False)
    parser.resolvers.add(LocalOnly())
    return etree.fromstring(data, parser)


def check_package(packed, plain, schema):
    with ZipFile(BytesIO(packed)) as archive:
        files = archive.infolist()
        require(len(files) == 3 and sum(f.file_size for f in files) <= 256 * 1024, "Tamanho do MXL de controle")
        first = files[0]
        require(first.filename == "mimetype" and first.compress_type == ZIP_STORED and not first.extra, "Entrada mimetype")
        require(archive.read(first) == b"application/vnd.recordare.musicxml", "Tipo MXL")
        container = parse(archive.read("META-INF/container.xml"))
        schema.assertValid(container)
        root = container.find("./rootfiles/rootfile")
        require(root.get("media-type") == "application/vnd.recordare.musicxml+xml", "Tipo de raiz do MXL")
        require(root.get("full-path") == "score.musicxml" and archive.read(root.get("full-path")) == plain,
                "Documento raiz do MXL diferente do XML")


def pitch(node, prefix=""):
    octave = int(node.findtext(prefix + "octave"))
    step = node.findtext(prefix + "step")
    alter = int(node.findtext(prefix + "alter", "0"))
    return 12 * (octave + 1) + "C D EF G A B".index(step) + alter


def timeline(doc):
    kit = {s.get("id"): int(s.findtext("midi-unpitched")) - 1
           for s in doc.xpath("part-list/score-part/midi-instrument[midi-unpitched]")}
    parts = []
    for part in doc.findall("part"):
        bars = []
        divisions, offset = 1, 0
        for bar in part.findall("measure"):
            cursor, onset, events = 0, 0, []
            for element in bar:
                if element.tag == "attributes":
                    divisions = int(element.findtext("divisions", str(divisions)))
                    transpose = element.find("transpose")
                    if transpose is not None:
                        offset = int(transpose.findtext("chromatic")) + 12 * int(transpose.findtext("octave-change", "0"))
                if element.tag not in {"backup", "forward", "note"}:
                    continue
                length = Fraction(int(element.findtext("duration", "0")) * 3, divisions)
                if element.tag in {"backup", "forward"}:
                    cursor += -length if element.tag == "backup" else length
                    continue
                voice = int(element.findtext("voice"))
                staff = int(element.findtext("staff"))
                home = 2 if voice in (5, 6, 7, 8, 13, 14, 15, 16) else 1
                crossed = element.get("id", "").startswith("SMcross-")
                require(staff == (3 - home if crossed else home), "Voz em pauta incorreta")
                if element.find("chord") is None:
                    onset = cursor
                    cursor += length
                sound = None
                if element.find("pitch") is not None:
                    sound = pitch(element.find("pitch")) + offset
                elif element.find("unpitched") is not None:
                    sound = kit[element.find("instrument").get("id")]
                events.append((voice, onset, length, sound))
            bars.append(events)
        parts.append(bars)
    return parts


def part_review(name, doc, samples, expected):
    require({r["filename"] for r in samples} == {name + ".musicxml", name + ".mxl"}, "Falta um dos formatos")
    reference = samples[0]["report"]["parts"]
    require(len(reference) == len(expected), "Número de fichas por parte")
    for sample in samples:
        require(sample["report"]["parts"] == reference, "Relatórios diferentes em XML e MXL")
        warnings = " ".join(sample["warnings"]).lower()
        reopened = " ".join(sample["report"]["warnings"]).lower()
        if name in {"cordas", "diagrama"}:
            for message in (warnings, reopened):
                require(all(term in message for term in ["c. 1", "tab", "verovio", "capotraste", "transposição"]),
                        "Sem aviso localizado da TAB na escrita ou reabertura")
        if name == "andamento":
            for message in (warnings, reopened):
                require(all(term in message for term in ["c. 2", "gradual", "verovio", "de uma vez"]),
                        "Sem aviso da curva na escrita ou reabertura")
        if name == "cruzamento":
            require("troca de pauta" in warnings and "identificadores" in warnings, "Sem aviso da mão de origem")

    for number, (part, bars, report) in enumerate(zip(doc.findall("part"), expected, reference), 1):
        events = [event for bar in bars for event in bar]
        counts = {
            "parts": 1, "measures": len(bars), "voices": len({e[0] for e in events}),
            "notes": sum(e[2] > 0 and e[3] is not None for e in events),
            "rests": sum(e[3] is None for e in events),
            "grace": sum(e[2] == 0 for e in events),
            "tabs": len(part.xpath(".//technical[string and fret]")),
            "percussion": len(part.xpath(".//note[unpitched and not(grace)]")),
            "chords": len(part.xpath(".//harmony")), "lyrics": len(part.xpath(".//lyric")),
            "dynamics": len(part.xpath(".//dynamics/*")), "ties": len(part.xpath('.//tie[@type="start"]')),
        }
        require(counts == report["source"] == report["result"], f"Contagens da parte {number}")
        require(not report["issues"] and not report["omitted"], f"Alterações na parte {number}")
        checked = {
            "anchors": len(events), "durations": len(events) - counts["grace"],
            "pitches": len(events) - counts["rests"], "measureLengths": len(bars),
        }
        for label, target in checked.items():
            require(report["checks"][label] == {"checked": target, "changed": 0},
                    f"{label} na parte {number}")
        require(not report["checks"]["links"]["changed"], f"Vínculos de sinais na parte {number}")
        directions = report["checks"]["directions"]
        require(not directions["changed"] and directions["checked"] >= counts["chords"] + counts["dynamics"],
                f"Âncoras de indicação na parte {number}")
    print("SM_XML PARTES", name, len(reference), "XML e MXL", flush=True)


def negative_controls(schemas):
    reports = json.loads((OUT / "diferencas.json").read_text(encoding="utf-8"))
    results = {}
    for name in ("deslocamento", "ligadura"):
        raw, packed = ((OUT / (name + "." + ext)).read_bytes() for ext in ("musicxml", "mxl"))
        doc = parse(raw)
        schemas["musicxml"].assertValid(doc)
        check_package(packed, raw, schemas["container"])
        samples = [item for item in reports if item["filename"].startswith(name + ".")]
        require({item["filename"] for item in samples} == {name + ".musicxml", name + ".mxl"}, "Formato ausente")
        require(len(samples) == 2 and samples[0]["report"] == samples[1]["report"], "Divergência no relatório")
        report = samples[0]["report"]
        if name == "deslocamento":
            require(report["source"] == report["result"] and not report["losses"], "Contagem mudou no deslocamento")
            issues = report["parts"][0]["issues"]
            require(issues == [{"kind": "anchors", "staff": 1, "voice": 1, "measure": 2,
                                "source": "0/1", "result": "1/4"}], "Faltou localizar a âncora deslocada")
        if name == "ligadura":
            require(report["source"]["ties"] == 1 and report["result"]["ties"] == 0 and report["losses"],
                    "A ligadura sem fim suprimiu um ataque ou ficou sem alerta")
            require(report["parts"][0]["issues"] == [
                {"kind": "links", "field": "ties", "measure": 2, "staff": 1, "voice": 1,
                 "source": "1", "result": "0"}], "Faltou indicar o local da ligadura perdida")
        require(any("c. 2" in text for text in report["warnings"]), "Faltou identificar o compasso")
        for sample in samples:
            reopened = sample["reopened"]
            require(report["result"] == reopened["result"] and not reopened["losses"] and
                    not reopened["parts"][0]["issues"], "Nova alteração após reexportar")
        results[name] = [item["filename"] for item in samples]
        print("SM_XML DIFERENÇA", name, results[name], flush=True)
    return results


def notation(name, doc):
    q = doc.xpath
    if name == "polifonia":
        starts = q('//slur[@type="start"]/@number')
        stops = q('//slur[@type="stop"]/@number')
        require(set(starts) == {str(i) for i in range(1, 17)} and starts == stops,
                "As 16 ligaduras precisam de números distintos e estáveis")
        require(q('//note[starts-with(@id, "SMcross-")]/voice/text()') == ["12", "16", "12", "16"],
                "Identificação das vozes que atravessam pautas")
    if name == "forma":
        require(q("//ending/@number") == ["1", "1", "2", "2"], "Casas numeradas")
        require(q("//ending/@type") == ["start", "stop", "start", "discontinue"], "Limites das casas")
        require(q("//repeat/@direction") == ["forward", "backward"], "Barras do ritornelo")
        segno = q("//sound/@segno")
        coda = q("//sound/@coda")
        require(len(segno) == len(coda) == 1 and segno != coda, "Destinos distintos de Segno e Coda")
        require(segno == q("//sound/@dalsegno"), "D.S. e Segno")
        require(coda == q("//sound/@tocoda"), "Salto e Coda")
    if name == "andamento":
        require(q("//metronome/beat-unit/text()") == ["quarter", "half", "half"], "Unidade do metrônomo")
        require(len(q("//metronome/beat-unit-dot")) == 1, "Ponto da semínima inicial")
        require(q("//metronome/per-minute/text()") == ["80", "60", "40"], "Pulso escrito")
        require(q("//sound/@tempo") == ["120", "120", "80"], "Semínimas por minuto")
        require(q("//direction-type/words/text()") == ["rit."], "Variação gradual")
    if name == "ornamentos":
        require(q("//grace/@slash") == ["yes"] and len(q("//time-modification[actual-notes=3 and normal-notes=2]")) == 3,
                "Apojatura e tercina")
        require(q("//tuplet/@type") == ["start", "stop"], "Extremos da tercina")
        require([e.tag for e in q("//ornaments/*")] == ["trill-mark", "mordent", "turn"], "Sinais de ornamento")
    if name == "versos":
        require(q("//lyric[@number='1']/text/text()") == ["Ne", "ve", "Luz"], "Estrofe 1")
        require(q("//lyric[@number='2']/text/text()") == ["Sol", "a", "zul"], "Estrofe 2")
        require(q("//lyric/syllabic/text()") == ["begin", "single", "end", "begin", "end", "single"], "Divisão silábica")
        require(q("//extend/@type") == ["start", "continue", "stop"], "Melisma")
        require(len(set(q("//slur[@type='start']/@number"))) == 2 and len(q("//slur[@type='stop']")) == 2,
                "Ligaduras de expressão entre compassos")
        require(q("//tie/@type") == q("//tied/@type") == ["start", "stop"], "Ligadura de duração")
    if name == "quintina":
        group = q("//time-modification[actual-notes=5 and normal-notes=4 and normal-type='16th']")
        require(len(group) == 5 and len(q("//note[rest and time-modification]")) == 1, "Quintina com pausa")
        require(q("//lyric/elision/text()") == ["‿"], "Elisão da estrofe")
        langs = [item.get("{http://www.w3.org/XML/1998/namespace}lang") for item in q("//note[1]/lyric/text")]
        require(langs[:3] == ["pt-BR", "pt-BR", "fr"], "Idiomas das estrofes")
    if name == "diagrama":
        require(q("//frame/frame-strings/text()") == ["6"], "Extensão do diagrama")
        require(q("//frame-note[barre/@type='start']/string/text()") == ["6"] and
                q("//frame-note[barre/@type='stop']/string/text()") == ["1"], "Direção da pestana")
        require(len(q("//frame-note/fingering")) == 6, "Dedilhado no diagrama")
    if name in ("cordas", "diagrama"):
        require(q("//staff-lines/text()") == ["6"] and q("//line-detail[@print-object='no']/@line") == ["6"],
                "Linhas visíveis e cordas")
        strings = {int(n.get("line")): pitch(n, "tuning-") for n in q("//staff-tuning")}
        require(strings == dict(enumerate((40, 45, 50, 55, 59, 64), 1)) and q("//capo/text()") == ["2"], "Afinação")
        fingering = [(int(n.findtext("string")), int(n.findtext("fret"))) for n in q("//technical")]
        require(fingering == [(4, 10), (1, 0), (2, 8)], "TAB do acorde")
    if name == "bateria":
        require(len(q("//unpitched")) == 6 and not q("//pitch"), "Percussão afinada por engano")
        require(q("//note/notehead/text()") == ["x", "x", "x", "circle-x"], "Cabeças da bateria")
        require(set(q("//midi-channel/text()")) == {"10"}, "Canal da bateria")
    if name == "cruzamento":
        require(q("//note/staff/text()") == ["1", "2", "2", "2"], "Transferência de pauta")
        require(q("//note/voice/text()") == ["1", "5", "1", "5"], "Voz de origem da nota transferida")
        require(q("//note/tie/@type") == q("//tied/@type") == ["start", "stop"], "Ligadura entre pautas")
    if name == "conjunto":
        require(q("//part[1]/measure/attributes/key/fifths/text()") == ["2"], "Armadura escrita do clarinete")
        require(q("//part[2]/measure/attributes/key/fifths/text()") == ["3"], "Armadura escrita do sax alto")
        require(q("//part[4]/measure/attributes/staves/text()") == ["2"], "Piano em duas pautas")
        require(q("//part[4]/measure/attributes/clef/sign/text()") == ["G", "F"], "Claves do piano")
        require(q("//part/measure/note/pitch/step/text()") == ["D", "A", "C", "C", "C", "C"], "Alturas escritas")
        require(q("//harmony/root/root-step/text()") == ["D", "A", "C"], "Raízes das cifras escritas")
        require(q("//harmony/bass/bass-step/text()") == ["A", "E"], "Baixos das cifras escritas")
        require(q("//part[5]//lyric/text/text()") == ["Lá"] and q("//part[4]//root-step/text()") == ["C"], "Voz e cifra")


def check_native_midi(name):
    midi = mido.MidiFile(str(OUT / (name + ".mid")))
    keys = [e.note for t in midi.tracks[1:] for e in t if e.type == "note_on" and e.velocity]
    if name == "forma":
        require(keys == ROUTE, "Ordem do MIDI do editor")
    else:
        require(keys == [60, 61, 62], "Ataques durante a variação")
        tempo = [e.tempo for e in midi.tracks[0] if e.type == "set_tempo"]
        require(len(tempo) > 8 and tempo[0] == 500000 and tempo[-1] == 750000, "Extremos do andamento gradual")
        require(tempo == sorted(tempo), "Ritardando invertido")
        require(abs(midi.length - GRADUAL_SECONDS) < 0.001, "Duração integrada do MIDI")
    return {"keys": keys, "seconds": midi.length, "ppq": midi.ticks_per_beat}


def inspect_reader(source):
    # loadFile entrega também o contêiner MXL diretamente ao leitor.
    reader = verovio.toolkit()
    require(reader.loadFile(str(source)), "Verovio não abriu " + source.name)
    pages = reader.getPageCount()
    require(pages and "<svg" in reader.renderToSVG(1), "Página ausente no Verovio")
    mei = parse(reader.getMEI().encode("utf-8"))
    nodes = mei.xpath("//*[local-name()='music']//*")
    counts = Counter(etree.QName(e).localname for e in nodes if isinstance(e.tag, str))
    played = mido.MidiFile(file=BytesIO(base64.b64decode(reader.renderToMIDI())))
    attacks, spans, tempos = [], [], []
    for track in played.tracks:
        tick = 0
        active = {}
        for event in track:
            tick += event.time
            if event.type == "set_tempo":
                tempos.append([tick, event.tempo])
            if event.type not in ("note_on", "note_off"):
                continue
            key = (event.note, event.channel + 1)
            if event.type == "note_on" and event.velocity:
                attacks.append([tick, *key])
                active.setdefault(key, []).append(tick)
            else:
                require(active.get(key), f"{source.name} com liberação sem ataque em {tick}")
                start = active[key].pop(0)
                require(start < tick, f"{source.name} com nota sem duração em {tick}")
                spans.append([start, tick, *key])
        require(not any(active.values()), source.name + " com nota sem liberação")
    return {
        "pages": pages,
        "mei": {k: counts[k] for k in (
            "measure", "staff", "layer", "note", "rest", "slur", "tie", "syl", "tuplet", "trill", "turn", "mordent",
        )},
        "grace": len(mei.xpath("//*[local-name()='note'][@grace]")),
        "lyrics": [e.text for e in mei.xpath("//*[local-name()='syl']") if e.text],
        "verses": [
            {"text": e.text, "number": e.getparent().get("n"), "word": e.get("wordpos"),
             "lang": e.get("{http://www.w3.org/XML/1998/namespace}lang"), "connection": e.get("con")}
            for e in mei.xpath("//*[local-name()='verse']/*[local-name()='syl']") if e.text
        ],
        "chords": ["".join(e.itertext()).strip() for e in mei.xpath("//*[local-name()='harm']")],
        "tablature": [[e.get("tab.course"), e.get("tab.fret")] for e in mei.xpath("//*[@tab.fret]")],
        "ppq": played.ticks_per_beat,
        "attacks": sorted(attacks),
        "spans": sorted(spans),
        "tempos": tempos,
    }


def reader_differences(name, data):
    # Não confundir perda na leitura do destino com arquivo estruturalmente inválido.
    warnings = []
    def compare(label, actual, expected):
        if actual != expected:
            warnings.append({"field": label, "expected": expected, "observed": actual})

    mei = data["mei"]
    ppq = data["ppq"]
    starts = [t for t, _, _ in data["attacks"]]
    if name == "ornamentos":
        compare("pitches", [key for _, key, _ in data["attacks"]], [67, 62, 64, 65, 67, 69, 72])
        compare("pulses", starts[:1] + starts[2:], [0, ppq // 3, 2 * ppq // 3, ppq, 3 * ppq, 4 * ppq])
        require(len(starts) == 7 and 0 < starts[1] < ppq // 3, "Apojatura fora da primeira tercina")
        for key in ("tuplet", "trill", "mordent", "turn"):
            compare(key, mei[key], 1)
        compare("grace", data["grace"], 1)
    if name == "conjunto":
        compare("chords", sorted(data["chords"]), ["A/E", "C", "D/A"])
    if name in {"versos", "quintina"}:
        verses = {v["text"]: v for v in data["verses"]}
        expected_verses = {"ve": "1", "a": "2", "zul": "2", "Luz": "1"}
        expected_verses.update({"Ne": "1", "Sol": "2"} if name == "versos" else {"A": "1", "e": "1", "Un": "2"})
        compare("verseNumbers", {key: v["number"] for key, v in verses.items()}, expected_verses)
        compare("melisma", verses.get("Luz", {}).get("connection"), "u")
        if name == "quintina":
            compare("elision", verses.get("A", {}).get("connection"), "b")
            compare("languages", [verses.get(k, {}).get("lang") for k in ("A", "e", "Un")], ["pt-BR", "pt-BR", "fr"])
        else:
            compare("syllabic", [verses.get(k, {}).get("word") for k in ("Ne", "ve", "a", "zul")], ["i", "t", "i", "t"])
    if name == "versos":
        compare("pulses", starts, [n * ppq for n in (0, 0, 2, 3, 4, 4, 5, 7)])
        compare("slur", mei["slur"], 2)
        compare("tie", mei["tie"], 1)
        compare("lyrics", sorted(data["lyrics"]), sorted(["Ne", "ve", "Luz", "Sol", "a", "zul"]))
    if name == "quintina":
        compare("pulses", starts, [n * ppq // 5 for n in (0, 0, 1, 3, 4, 10, 15, 20, 20, 25, 35)])
        compare("tuplet", mei["tuplet"], 1)
    if name in ("cordas", "diagrama"):
        compare("tab.course/tab.fret", sorted(data["tablature"]), [["1", "0"], ["2", "8"], ["4", "10"]])
    if name == "polifonia":
        compare("pulses", starts, [0] * 16 + [4 * ppq] * 16)
        compare("slur", mei["slur"], 16)
    if name == "bateria":
        compare("grace", data["grace"], 1)
        compare("channels", [c for _, _, c in data["attacks"]], [10] * 6)
        compare("pulses", starts[:2] + starts[3:], [0, 0, ppq, 2 * ppq, 3 * ppq])
        require(len(starts) == 6 and 0 < starts[2] < ppq, "Apojatura fora do primeiro golpe")
    if name == "forma":
        compare("route", [event[1] for event in data["attacks"]], ROUTE)
        compare("pulses", [event[0] for event in data["attacks"]], [4 * data["ppq"] * i for i in range(len(ROUTE))])
    if name == "andamento":
        tempos = data["tempos"]
        require(tempos and tempos[0] == [0, 500000] and tempos[-1][1] == 750000, "Extremos do metrônomo no leitor")
        compare("pulses", [event[0] for event in data["attacks"]], [0, 4 * ppq, 8 * ppq])
        # Integrar as 12 semínimas completas, sem depender do instante de
        # desligamento da última nota que cada instrumento pode abreviar.
        limits = [tick for tick, _ in tempos[1:]] + [12 * ppq]
        seconds = sum((end - start) * us for end, (start, us) in zip(limits, tempos)) / ppq / 1e6
        if abs(seconds - GRADUAL_SECONDS) >= 0.001:
            compare("seconds", seconds, GRADUAL_SECONDS)
    if name == "cruzamento":
        compare("pulses", starts, [0, 0, 4 * ppq])
        compare("tie", mei["tie"], 1)
        require(any(key == 72 and start == 0 and stop > 4 * ppq for start, stop, key, _ in data["spans"]),
                "Duração da ligadura entre pautas")
    if name not in ("ornamentos", "forma"):
        # O segundo ataque de Sol em versos é uma continuação de ligadura.
        expected = {"marcos": [53, 55, 57], "versos": [48, 50, 60, 62, 64, 65, 67, 69], "cordas": [62, 66, 69],
                    "bateria": [36, 37, 38, 42, 42, 46], "conjunto": [36, 38, 48, 60, 60, 60, 72]}
        expected["diagrama"] = expected["cordas"]
        expected["quintina"] = [48, 50, 62, 64, 64, 64, 64, 64, 65, 67, 69]
        expected["andamento"] = [60, 61, 62]
        expected["cruzamento"] = [48, 50, 72]
        expected["polifonia"] = sorted(key + i for key in [*range(36, 44), *range(60, 68)] for i in (0, 1))
        compare("midi", sorted(event[1] for event in data["attacks"]), expected[name])
    return warnings


def tab_probes(schemas):
    comparison = []
    for label, capo, offset in (("base", 0, 0), ("oitava", 0, 12), ("capo", 2, 0), ("ambos", 2, 12)):
        path = OUT / ("cordas.musicxml" if label == "ambos" else f"cordas-{label}.musicxml")
        doc = parse(path.read_bytes())
        schemas["musicxml"].assertValid(doc)
        packed = path.with_suffix(".mxl")
        check_package(packed.read_bytes(), path.read_bytes(), schemas["container"])
        data = inspect_reader(path)
        other = inspect_reader(packed)
        require(data == other, "TAB diferente no MXL em " + label)
        expected = [60 + capo, 64 + capo, 67 + capo]
        pitches = [event[3] for event in timeline(doc)[0][0]]
        require(pitches == expected, "Altura de controle da TAB em " + label)
        require([pitch(e) for e in doc.xpath("//pitch")] == [n + offset for n in expected], "Escrita da TAB")
        observed = sorted(a[1] for a in data["attacks"])
        comparison.append({"label": label, "capo": capo, "writtenOffset": offset,
                           "expected": expected, "observed": observed, "positions": data["tablature"],
                           "mxlObserved": sorted(a[1] for a in other["attacks"]), "sameFormats": data == other})
        print("SM_XML TAB", json.dumps(comparison[-1]), flush=True)
    return comparison


def audit():
    schemas = {key: etree.XMLSchema(parse(schema_bytes(key))) for key in ("musicxml", "container")}
    reloaded = json.loads((OUT / "reabertura.json").read_text(encoding="utf-8"))
    result = {
        "revision": subprocess.check_output(["git", "rev-parse", "HEAD"], text=True).strip(),
        "versions": {package: version(package) for package in ("lxml", "mido", "verovio")},
        "schemaRevision": REVISION,
        "schemaSha256": {key: hashlib.sha256(schema_bytes(key)).hexdigest() for key in SHA256},
        "controls": {},
    }
    failures = []
    for name, expected in EXPECTED.items():
        record = {"failures": []}
        result["controls"][name] = record
        xml, mxl = (OUT / (name + "." + ext) for ext in ("musicxml", "mxl"))
        plain, packed = xml.read_bytes(), mxl.read_bytes()
        record["sha256"] = {f.name: hashlib.sha256(f.read_bytes()).hexdigest() for f in (xml, mxl)}
        def check(label, action):
            try:
                action()
            except Exception as exc:
                failure = f"{name} / {label}: {exc}"
                record["failures"].append(failure)
                failures.append(failure)
                print("SM_XML ERRO", failure, flush=True)
            else:
                record[label] = True

        doc = parse(plain)
        check("scoreXsd", lambda: schemas["musicxml"].assertValid(doc))
        check("mxl", lambda: check_package(packed, plain, schemas["container"]))
        check("timeline", lambda: require(timeline(doc) == expected, "Altura, voz, início ou duração"))
        check("notation", lambda: notation(name, doc))
        if name in ("forma", "andamento"):
            check("nativeMidi", lambda: record.update(midi=check_native_midi(name)))
        samples = [r for r in reloaded if r["filename"] in (xml.name, mxl.name)]
        check("partReview", lambda: part_review(name, doc, samples, expected))
        check("roundTrip", lambda: require(len(samples) == 2 and all(
            not r["report"]["losses"] and r["report"]["result"] == r["expected"] for r in samples
        ), "Perdas na reabertura"))
        if not (record.get("scoreXsd") and record.get("mxl")):
            continue

        def reader():
            data = inspect_reader(xml)
            record["verovio"] = data
            packed_data = inspect_reader(mxl)
            record["verovioMxl"] = packed_data
            changed = [field for field in data if data[field] != packed_data[field]]
            record["formatDifferences"] = changed
            print("SM_XML FORMATOS", name, len(data["spans"]), len(packed_data["spans"]), changed, flush=True)
            require(not changed, "Leituras distintas de XML e MXL em " + ", ".join(changed))
            mei = data["mei"]
            require(mei["measure"] == len(expected[0]), "Quantidade de compassos no destino")
            require(mei["note"] == sum(e[3] is not None for part in expected for bar in part for e in bar),
                    "Quantidade de notas no destino")
            staff_count = {"conjunto": 7, "cruzamento": 4, "polifonia": 4}.get(name, len(expected[0]))
            require(mei["staff"] == staff_count, "Quantidade de pautas no destino")
            if name == "marcos":
                landmarks = [(tick, midi) for tick, midi, _ in data["attacks"]]
                require(landmarks == [(4 * data["ppq"] * i, key) for i, key in [(199, 53), (200, 55), (202, 57)]],
                        "F04: compassos 200, 201 e final")
            if name == "ornamentos":
                require(any(tick == 4 * data["ppq"] and midi == 72 for tick, midi, _ in data["attacks"]),
                        "I09: início do segundo compasso")
            if name == "versos":
                require(mei["layer"] == 4, "Vozes no destino")
            record["readerDifferences"] = reader_differences(name, data)
            if name in {"versos", "quintina"}:
                print("SM_XML ESTROFES", name, json.dumps(data["verses"], ensure_ascii=False), flush=True)
            print("SM_XML LEITOR", name, json.dumps(data, ensure_ascii=False), flush=True)
            for item in record["readerDifferences"]:
                print("SM_XML REVISAR", name, json.dumps(item, ensure_ascii=False), flush=True)
                tab = (name in ("cordas", "diagrama") and item["field"] == "midi"
                       and item["observed"] == [48, 52, 55])
                step = (name == "andamento" and item["field"] == "seconds" and item["observed"] == 8
                        and data["tempos"] == [[0, 500000], [4 * data["ppq"], 750000]])
                require(tab or step, "Diferença inesperada no Verovio")
        check("reader", reader)

    try:
        result["negativeControls"] = negative_controls(schemas)
    except Exception as exc:
        failures.append(str(exc))
        result["negativeError"] = str(exc)
        print("SM_XML ERRO CONTROLES", exc, flush=True)

    def compare_tab():
        probes = tab_probes(schemas)
        result["tabComparison"] = probes
        for sample in probes:
            require(sample["positions"] == [["4", "10"], ["1", "0"], ["2", "8"]], "Digitação do leitor")
            # Uma divergência da leitura só é conhecida se a afinação de base está correta.
            # O Verovio 6.5.0 desconsidera o capo e aplica o intervalo sobre as cordas.
            fallback = [n - sample["capo"] - sample["writtenOffset"] for n in sample["expected"]]
            require(sample["observed"] in (sample["expected"], fallback),
                    "Divergência inédita de leitura para " + sample["label"])
    try:
        compare_tab()
    except Exception as exc:
        failures.append(str(exc))
        result["tabError"] = str(exc)
        print("SM_XML ERRO TAB", exc, flush=True)

    path = OUT / "auditoria.json"
    path.write_text(json.dumps(result, indent=2, ensure_ascii=False) + "\n", encoding="utf-8")
    print("SM_XML", path, result["versions"], len(failures), "falhas")
    if failures:
        raise SystemExit(1)


if __name__ == "__main__":
    args = argparse.ArgumentParser(description=__doc__)
    args.add_argument("--prepare", action="store_true", help="Baixar e verificar somente o esquema MusicXML 4.0.")
    if args.parse_args().prepare:
        for key in SHA256:
            print("SM_XML XSD", key, hashlib.sha256(schema_bytes(key, True)).hexdigest())
    else:
        audit()
