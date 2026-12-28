"""I08. Dois leitores externos validam o mesmo SMF. Não substitui a avaliação em uma DAW."""

import json
import subprocess
from importlib.metadata import version
from pathlib import Path
from tempfile import TemporaryDirectory

import mido

ROOT = Path("build/qa")
SOURCE = ROOT / "ensaio.mid"
CONCERT = ROOT / "ensaio-concerto.mid"

# O segundo leitor é o do JDK. O arquivo Java temporário apenas enumera
# os eventos que o MidiSystem decodificou, em pulsos absolutos.
JAVA = r"""
import java.io.File;
import java.nio.charset.StandardCharsets;
import javax.sound.midi.*;

public class MidiAudit {
  public static void main(String[] args) throws Exception {
    File input = new File(args[0]);
    Sequence seq = MidiSystem.getSequence(input);
    if (MidiSystem.getMidiFileFormat(input).getType() != 1 ||
        seq.getDivisionType() != Sequence.PPQ || seq.getResolution() != 960 ||
        seq.getTracks().length != Integer.parseInt(args[1]) ||
        seq.getTickLength() != Long.parseLong(args[2]))
      throw new IllegalStateException("Cabeçalho ou duração MIDI divergente no JDK.");
    int index = 0;
    for (Track track : seq.getTracks()) {
      for (int i = 0; i < track.size(); i++) {
        MidiEvent event = track.get(i);
        MidiMessage msg = event.getMessage();
        StringBuilder text = new StringBuilder();
        if (msg instanceof MetaMessage && ((MetaMessage) msg).getType() == 3) {
          text.append("name ").append(new String(((MetaMessage) msg).getData(), StandardCharsets.UTF_8));
        } else {
          for (byte b : msg.getMessage()) text.append(String.format("%02x", b & 255));
        }
        System.out.println(index + "\t" + event.getTick() + "\t" + text);
      }
      index++;
    }
  }
}
"""


def check(ok, label):
    if not ok:
        raise AssertionError(label)


def read_java(source=SOURCE, tracks=7, ticks=21120):
    with TemporaryDirectory(prefix="solano-midi-") as directory:
        file = Path(directory) / "MidiAudit.java"
        file.write_text(JAVA, encoding="utf-8")
        result = subprocess.run(
            ["java", "-Dfile.encoding=UTF-8", str(file), str(source), str(tracks), str(ticks)],
            stdout=subprocess.PIPE, encoding="utf-8", timeout=60, check=True,
        )
        return result.stdout.splitlines()


def exercises():
    source = ROOT / "exercicios.mid"
    song = mido.MidiFile(source, charset="utf-8")
    ppq = song.ticks_per_beat
    check((song.type, ppq, len(song.tracks)) == (1, 960, 2), "Regência e piano da folha")
    records, attacks, releases, tempos, meters = [], [], [], [], []
    for index, track in enumerate(song.tracks):
        tick = 0
        for msg in track:
            tick += msg.time
            text = "name " + msg.name if msg.type == "track_name" else bytes(msg.bytes()).hex()
            records.append(f"{index}\t{tick}\t{text}")
            if msg.type == "set_tempo":
                check(index == 0, "Andamento fora do condutor")
                tempos.append([tick, msg.tempo])
            elif msg.type == "time_signature":
                check(index == 0, "Fórmula fora do condutor")
                meters.append([tick, msg.numerator, msg.denominator])
            elif msg.type in ("note_on", "note_off"):
                check(index == 1 and msg.channel == 0, "Nota fora do piano")
                target = attacks if msg.type == "note_on" and msg.velocity else releases
                target.append([tick, msg.note])
        check(tick == 28 * ppq and track[-1].type == "end_of_track", "Fim da folha")
    keys = [60, 61, 60, 61, 62, 63, 62, 63]
    check(attacks == [[t * ppq, k] for t, k in zip([0, 4, 8, 12, 18, 19, 23, 24], keys)],
          "Ataques da anacruse e dos dois ritornelos")
    check(releases == [[t * ppq, k] for t, k in zip([4, 8, 12, 16, 19, 23, 24, 28], keys)],
          "Liberações da anacruse e dos dois ritornelos")
    check(tempos == [[0, 625000], [16 * ppq, 500000], [18 * ppq, 625000]], "Andamento da pausa")
    check(meters == [[t * ppq, n, 4] for t, n in [(0, 4), (16, 2), (18, 4), (19, 4), (24, 4)]],
          "Fórmulas na pausa e após as anacruses")
    gap = mido.tick2second(attacks[4][0] - releases[3][0], ppq, tempos[1][1])
    check(abs(gap - 1) < 1e-9 and abs(song.length - 17.25) < 1e-9, "Pausa ou duração da folha")
    check(read_java(source, 2, 28 * ppq) == records, "Java MIDI e Mido divergiram na folha")
    return {"file": source.name, "seconds": song.length, "gapSeconds": gap,
            "tempos": tempos, "meters": meters, "attacks": attacks, "releases": releases,
            "eventsCompared": len(records)}


def verify():
    check(SOURCE.read_bytes() == CONCERT.read_bytes(), "As vistas alteraram o som real.")
    song = mido.MidiFile(SOURCE, charset="utf-8")
    check((song.type, song.ticks_per_beat, len(song.tracks)) == (1, 960, 7), "SMF 1, PPQ e faixas.")
    names = [track.name for track in song.tracks]
    check(names == [
        "Ensaio de conjunto", "Clarinete em Si♭", "Sax alto em Mi♭", "Flauta", "Piano", "Voz", "Bateria",
    ], "Nomes das faixas.")
    records = []
    tempos, meters, programs = [], [], []
    played = []
    for index, track in enumerate(song.tracks):
        tick = 0
        active = {}
        notes = []
        for msg in track:
            tick += msg.time
            text = "name " + msg.name if msg.type == "track_name" else bytes(msg.bytes()).hex()
            records.append(f"{index}\t{tick}\t{text}")
            if msg.type == "set_tempo":
                check(index == 0, "Andamento fora da regência.")
                tempos.append((tick, msg.tempo))
            elif msg.type == "time_signature":
                check(index == 0, "Fórmula fora da regência.")
                meters.append((tick, msg.numerator, msg.denominator))
            elif msg.type == "program_change":
                programs.append((tick, msg.channel + 1, msg.program))
            elif msg.type in ("note_on", "note_off"):
                key = (msg.channel + 1, msg.note)
                if msg.type == "note_on" and msg.velocity:
                    check(key not in active, f"Reataque sobre nota ativa em {index}, pulso {tick}.")
                    active[key] = (tick, msg.velocity)
                else:
                    check(key in active, f"Liberação órfã em {index}, pulso {tick}.")
                    start, velocity = active.pop(key)
                    check(start < tick, "Duração de nota nula.")
                    notes.append((start, tick, key[0], key[1], velocity))
        check(not active, f"Notas presas em {names[index]}.")
        check(tick == 21120 and track[-1].type == "end_of_track", f"Fim de faixa {index}.")
        played.append(sorted(notes))

    check(tempos == [(0, 500000), (3840, 666667), (7680, 500000),
                     (11520, 666667), (15360, 1000000)], "Andamentos na volta.")
    check(meters == [(0, 4, 4), (15360, 3, 4)], "Mudança de fórmula.")
    check(programs == [(0, 1, 71), (15360, 1, 72), (0, 2, 65), (0, 3, 73),
                       (0, 4, 0), (0, 5, 0), (0, 6, 52)], "Canais e mudanças de programa.")
    check(not played[0], "A regência contém notas.")
    check(played[1] == [
        (0, 7680, 1, 60, 47), (7680, 15360, 1, 60, 47),
        (15360, 18240, 1, 60, 105), (18240, 19680, 1, 60, 105),
    ], "Som real, ligadura, dinâmica e staccato do clarinete.")
    beats = [0, 3840, 7680, 11520, 15360, 18240, 21120]
    for track, channel, pitch in [(2, 2, 60), (3, 3, 72), (4, 4, 48), (5, 6, 60), (6, 10, 38)]:
        expected = [(a, b, channel, pitch, 77) for a, b in zip(beats, beats[1:])]
        if track == 2:
            expected[4] = (16320, 18240, 2, 60, 77)  # pausa de semínima
        if track == 4:
            expected.append((15360, 18240, 5, 60, 77))  # segunda voz do piano
        check(played[track] == sorted(expected), f"Ataques ou liberações em {names[track]}.")
    check(abs(song.length - 15.333336) < 0.00001, "Duração em segundos.")
    check(read_java() == records, "Java MIDI e Mido divergiram nos eventos ou nos pulsos.")
    result = {
        "readers": ["Mido " + version("mido"), "javax.sound.midi"],
        "exercises": exercises(),
        "format": song.type, "ppq": song.ticks_per_beat, "names": names, "seconds": song.length,
        "sameViews": True, "tempos": tempos, "meters": meters, "programs": programs,
        "eventsCompared": len(records), "attacks": sum(map(len, played)),
        "releases": sum(map(len, played)), "unclosedNotes": 0,
    }
    (ROOT / "midi.json").write_text(json.dumps(result, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
    print(json.dumps(result, ensure_ascii=False))


if __name__ == "__main__":
    verify()
