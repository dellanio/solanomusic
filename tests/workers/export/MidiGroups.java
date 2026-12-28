import java.io.*;
import java.nio.charset.StandardCharsets;
import java.util.*;
import java.util.zip.*;
import javax.sound.midi.*;

/** Controle SM-53 independente do leitor SMF do aplicativo. Usa a amostra baixada no Chromium. */
class MidiGroups {
  private static void check(boolean condition, String message) {
    if (!condition) throw new IllegalStateException(message);
  }

  public static void main(String[] args) throws Exception {
    int attacks = 0, releases = 0, drums = 0;
    var names = new ArrayList<String>();
    var clocks = new ArrayList<List<String>>();
    try (var zip = new ZipFile(args[0])) {
      check(zip.size() == 2, "Quantidade de arquivos");
      for (int i = 1; i <= 2; i++) {
        var file = zip.getEntry("0" + i + " de 02 - r18.mid");
        check(file != null && file.getSize() > 0 && file.getSize() < 4096, "Nome e tamanho da amostra");
        byte[] midi;
        try (var in = zip.getInputStream(file)) {
          midi = in.readNBytes(4096);
        }
        check(midi.length == file.getSize(), "Tamanho expandido");
        var seq = MidiSystem.getSequence(new ByteArrayInputStream(midi));
        check(MidiSystem.getMidiFileFormat(new ByteArrayInputStream(midi)).getType() == 1 &&
          seq.getDivisionType() == Sequence.PPQ && seq.getResolution() == 960, "Tipo e resolução");
        check(seq.getTickLength() == 19200 && seq.getTracks().length == (i == 1 ? 4 : 3), "Duração e pistas");
        var clock = new ArrayList<String>();
        var channels = new HashSet<Integer>();
        for (int t = 0; t < seq.getTracks().length; t++) {
          var track = seq.getTracks()[t];
          var live = new HashSet<Integer>();
          boolean kit = i == 2 && t == 2;
          for (int n = 0; n < track.size(); n++) {
            var event = track.get(n);
            var message = event.getMessage();
            if (t == 0) clock.add(event.getTick() + " " + HexFormat.of().formatHex(message.getMessage()));
            if (message instanceof MetaMessage meta && meta.getType() == 3)
              names.add(new String(meta.getData(), StandardCharsets.UTF_8));
            if (!(message instanceof ShortMessage note)) continue;
            check(t > 0 && (note.getChannel() == 9) == kit, "Canal 10 reservado");
            if (!kit) channels.add(note.getChannel());
            int key = note.getChannel() * 128 + note.getData1();
            if (note.getCommand() == ShortMessage.NOTE_ON && note.getData2() > 0) {
              check(live.add(key), "Ataque duplicado");
              attacks++;
              if (kit) {
                check(note.getData1() == 38, "Golpe");
                drums++;
              }
            } else if (note.getCommand() == ShortMessage.NOTE_OFF || note.getCommand() == ShortMessage.NOTE_ON) {
              check(live.remove(key), "Fim sem ataque");
              releases++;
            }
          }
          check(live.isEmpty() && track.ticks() == 19200, "Nota presa ou duração desigual");
        }
        check(channels.size() == (i == 1 ? 12 : 4), "Vozes melódicas independentes");
        check(clock.stream().filter(row -> row.contains(" ff51")).count() == 5, "Andamentos");
        clocks.add(clock);
      }
    }
    check(clocks.get(0).equals(clocks.get(1)), "Condutores diferentes");
    check(names.equals(List.of("Teste / vozes", "Flauta transversal", "Clarinete em Si bemol", "Violoncelo",
      "Teste / vozes", "Piano", "Bateria acústica")), "Nomes e ordem da grade");
    check(attacks == 83 && releases == 83 && drums == 5, "Contagem de eventos");
    System.out.println("SM53_JDK 2 arquivos, 960 PPQ, 19200 pulsos, 5 andamentos, 83 ataques e finais, 5 golpes");
  }
}
