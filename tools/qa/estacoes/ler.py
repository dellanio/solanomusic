"""I08. Leitura restrita aos dois projetos nativos produzidos pelo controle."""

from collections import Counter
import json
import sys
import xml.etree.ElementTree as ET
import zlib

LIMIT = 8 * 1024 * 1024


def document(data, signature):
    if len(data) > LIMIT:
        raise ValueError("Projeto nativo excedeu o limite de inspeção")
    if data.startswith(b"\x1f\x8b"):
        reader = zlib.decompressobj(31)
        data = reader.decompress(data, LIMIT + 1)
        if not reader.eof or reader.unused_data or len(data) > LIMIT:
            raise ValueError("Arquivo gzip incompleto ou excessivo")
    if b"<!ENTITY" in data:
        raise ValueError("Entidade XML inesperada")
    root = ET.fromstring(data)
    if root.tag != signature:
        raise ValueError("Raiz inválida no projeto nativo")
    return root


def tempo(bpm):
    return round(60000000 / bpm)


def lmms(data):
    root = document(data, "multimedia-project")
    head = root.find("head")
    if head is None or root.find("song") is None:
        raise ValueError("Projeto LMMS incompleto")
    # O LMMS 1.2 mede uma semínima em 48 pulsos e representa C0 pela chave 0.
    scale = 960 // 48

    def control(name):
        model = head.find(name)
        if model is None:
            return {0: float(head.get(name))} if name in head.attrib else {}
        points = {0: float(model.attrib["value"])}
        for pattern in root.findall(".//automationpattern"):
            if not any(obj.get("id") == model.get("id") for obj in pattern.findall("object")):
                continue
            base = int(pattern.get("pos", "0"))
            for point in pattern.findall("time"):
                tick = base + int(point.attrib["pos"])
                points[tick * scale] = float(point.attrib["value"])
        return points

    tempos = [[t, tempo(b)] for t, b in sorted(control("bpm").items())]
    numerators = control("timesig_numerator")
    denominators = control("timesig_denominator")
    meters = []
    num = den = None
    for tick in sorted(numerators.keys() | denominators.keys()):
        num = numerators.get(tick, num)
        den = denominators.get(tick, den)
        if num and den:
            meters.append([tick, int(num), int(den)])

    tracks, notes = [], []
    for track in root.findall("./song//track"):
        if track.get("type") != "0":
            continue
        name = track.get("name", "")
        events = []
        for pattern in track.findall("pattern"):
            base = int(pattern.attrib["pos"])
            for note in pattern.findall("note"):
                start = (base + int(note.attrib["pos"])) * scale
                end = start + int(note.attrib["len"]) * scale
                # O canal de entrada do teclado não identifica o canal do SMF.
                events.append([start, end, int(note.attrib["key"]) + 12, name, None])
        if events:
            sf = track.find(".//sf2player")
            tracks.append({"name": name, "notes": len(events),
                           "bank": sf.get("bank") if sf is not None else None,
                           "patch": sf.get("patch") if sf is not None else None})
            notes.extend(events)
    return project(tracks, notes, tempos, meters)


def rosegarden(data):
    root = document(data, "rosegarden-data")
    composition = root.find("composition")
    if composition is None:
        raise ValueError("Composição ausente")
    tracks = {e.attrib["id"]: e for e in composition.findall("track")}
    instruments = {e.attrib["id"]: e for e in root.findall("./studio//instrument")
                   if e.get("type") == "midi"}
    tempos = [[int(e.attrib["time"]), tempo(int(e.attrib["tempo"]) / 100000)]
              for e in composition.findall("tempo")]
    meters = [[int(e.attrib["time"]), int(e.attrib["numerator"]), int(e.attrib["denominator"])]
              for e in composition.findall("timesignature")]
    used, notes = {}, []
    for segment in root.findall("segment"):
        track_id = segment.attrib["track"]
        track = tracks[track_id]
        name = track.get("label", "")
        instrument = instruments.get(track.get("instrument"))
        channel, percussion = None, None
        if instrument is not None:
            channel = int(instrument.attrib["channel"]) + 1
            bank = instrument.find("bank")
            if bank is not None:
                percussion = bank.get("percussion")
        # O XML omite o instante se o evento começar no fim do anterior.
        # Um acorde avança a menor duração positiva de todas as suas notas.
        cursor = int(segment.attrib["start"])
        for item in segment:
            if item.tag not in ("event", "chord"):
                continue
            ends = []
            for event in item.findall("event") if item.tag == "chord" else [item]:
                pos = int(event.get("absoluteTime", cursor)) + int(event.get("timeOffset", "0"))
                duration = int(event.get("duration", "0"))
                if event.get("type") == "note":
                    key = event.find("./property[@name='pitch']")
                    if key is None:
                        raise ValueError("Nota sem altura no Rosegarden")
                    notes.append([pos, pos + duration, int(key.attrib["int"]), name, channel])
                    info = used.setdefault(track_id, {"name": name, "notes": 0,
                                                       "channel": channel, "percussion": percussion})
                    info["notes"] += 1
                cursor = pos
                if duration:
                    ends.append(pos + duration)
            if ends:
                cursor = min(ends)
    return project(list(used.values()), notes, tempos, meters)


def project(tracks, notes, tempos, meters):
    if not notes:
        raise ValueError("A estação não gravou nenhuma nota")
    for start, end, key, _, channel in notes:
        if not (0 <= start < end and 0 <= key <= 127 and
                (channel is None or 1 <= channel <= 16)):
            raise ValueError("Altura, duração ou canal inválido")
    return {"tracks": tracks, "names": [t["name"] for t in tracks],
            "notes": notes, "tempos": tempos, "meters": meters}


def compare(expected, observed):
    # Contadores preservam a multiplicidade dos uníssonos. Testar também
    # o par início/fim impede que liberações trocadas passem por coincidência.
    def fields(doc):
        notes = doc["notes"]
        return {
            "names": doc["names"],
            "attacks": [(a, key) for a, _, key, _, _ in notes],
            "releases": [(a, b, key) for a, b, key, _, _ in notes],
            "tempos": map(tuple, doc["tempos"]),
            "meters": map(tuple, doc["meters"]),
            "channels": [(a, key, c) for a, _, key, _, c in notes],
        }

    source, output = fields(expected), fields(observed)
    result = {"equal": [], "changed": [], "unknown": [], "differences": {}}
    for name, reference in source.items():
        if name == "channels" and any(n[4] is None for n in observed["notes"]):
            result["unknown"].append(name)
            continue
        left, right = Counter(reference), Counter(output[name])
        if left == right:
            result["equal"].append(name)
        else:
            result["changed"].append(name)
            result["differences"][name] = {
                "missing": list((left - right).elements()), "extra": list((right - left).elements()),
            }

    def placements(doc):
        return Counter(tuple(note[:4]) for note in doc["notes"])

    result["sameNotesByName"] = placements(expected) == placements(observed)
    result["sameTrackOrder"] = expected["names"] == observed["names"]
    return result


if __name__ == "__main__":
    raw = sys.stdin.buffer.read(LIMIT + 1)
    if sys.argv[1] == "compare":
        output = compare(**json.loads(raw))
    else:
        output = {"lmms": lmms, "rosegarden": rosegarden}[sys.argv[1]](raw)
    print(json.dumps(output, ensure_ascii=False))
