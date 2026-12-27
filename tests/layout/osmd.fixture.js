// Apenas a amostra sintética F02. Este adaptador não é um conversor MusicXML.
window.reference = async (score, width, zoom) => {
  const output = document.getElementById("output");
  output.replaceChildren();
  output.style.width = width + "px";
  output.style.transformOrigin = "0 0";
  output.style.transform = "scale(" + zoom + ")";
  const xml = '<score-partwise version="4.0"><part-list>' +
    score.parts.map(p => '<score-part id="' + p.id + '"><part-name>' + p.instrumentId +
      '</part-name></score-part>').join("") + '</part-list>' +
    score.parts.map(p => {
      const note = p.measures[0].voices[0].events[0];
      const pitch = p.instrumentId === "kit"
        ? '<unpitched><display-step>C</display-step><display-octave>5</display-octave></unpitched>'
        : '<pitch><step>C</step><octave>' + (note.midi / 12 - 1) + '</octave></pitch>';
      const [clef, line] = p.instrumentId === "kit" ? ["percussion", 2] : p.instrumentId === "piano" ? ["F", 4] : ["G", 2];
      return '<part id="' + p.id + '"><measure number="1"><attributes><divisions>1</divisions>' +
        '<time><beats>4</beats><beat-type>4</beat-type></time><clef><sign>' + clef + '</sign><line>' + line +
        '</line></clef></attributes>' +
        (note.chord ? '<harmony><root><root-step>C</root-step></root><kind>major</kind></harmony>' : '') +
        '<note>' + pitch + '<duration>4</duration><type>whole</type>' +
        (note.lyric ? '<lyric><text>Lá</text></lyric>' : '') + '</note></measure></part>';
    }).join("") + '</score-partwise>';
  const start = performance.now();
  const osmd = new opensheetmusicdisplay.OpenSheetMusicDisplay(output, {
    autoResize: false, backend: "svg", drawTitle: false, drawPartNames: false,
  });
  await osmd.load(xml);
  osmd.render();
  osmd.cursor.reset();
  const svg = output.querySelector("svg");
  function box(node) {
    const { left, top, width, height } = node.getBoundingClientRect();
    return { left, top, width, height };
  }
  const heads = osmd.Sheet.Instruments.map(instrument => {
    const part = score.parts.find(p => p.id === instrument.IdString);
    const graphic = osmd.cursor.GNotesUnderCursor(instrument)[0];
    const element = graphic?.getNoteheadSVGs()[0];
    if (!part || !element) throw new Error("Sem referência na parte " + instrument.IdString);
    return { eventId: part.measures[0].voices[0].events[0].id, ...box(element) };
  });
  const hits = [...svg.querySelectorAll(".vf-notehead")].map(box).sort((a, b) => a.top - b.top);
  return { heads, hits, ms: performance.now() - start, bytes: new TextEncoder().encode(svg.outerHTML).length };
};
