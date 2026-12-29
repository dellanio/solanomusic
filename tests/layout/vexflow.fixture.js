// Bancada F02 de um compasso. Nenhuma dependência do editor ou da conta.
window.renderFixture = (score, { zoom, width }) => {
  const output = document.getElementById("output");
  output.replaceChildren();
  output.style.transformOrigin = "0 0";
  output.style.transform = "scale(" + zoom + ")";
  const start = performance.now();
  const model = VexFlow.EasyScore.create({ renderer: { elementId: "output", width, height: 900 } });
  const system = model.system({ width: width - 20 });
  const refs = [];

  for (const part of score.parts) {
    const event = part.measures[0].voices[0].events[0];
    if (event.kind !== "note" || event.duration.join("/") !== "1/1") {
      throw new Error("F02 requer uma semibreve por pauta.");
    }
    const clef = part.instrumentId === "kit" ? "percussion" : part.instrumentId === "piano" ? "bass" : "treble";
    const key = clef === "percussion" ? "C5" : ({ 48: "C3", 60: "C4", 72: "C5" })[event.midi];
    if (!key) throw new Error("Altura fora da amostra.");
    const notes = model.notes(key + "/w", { clef });
    if (event.lyric) notes[0].addModifier(new VexFlow.Annotation(event.lyric).setVerticalJustification("bottom"), 0);
    if (event.chord) notes[0].addModifier(new VexFlow.Annotation(event.chord), 0);
    system.addStave({ voices: [model.voice(notes)] }).addClef(clef);
    refs.push({ eventId: event.id, note: notes[0] });
  }
  model.draw();
  const svg = output.querySelector("svg");
  function box(node) {
    const { left, top, width, height } = node.getBoundingClientRect();
    return { left, top, width, height };
  }
  const heads = refs.map(({ eventId, note }) => ({
    eventId, ...box(note.noteHeads[0].getSVGElement()),
  }));
  // Percurso independente pela ordem vertical das pautas no SVG.
  const glyphs = [...svg.querySelectorAll('g[class*="notehead"]')]
    .map(node => box(node.querySelector("text") ?? node))
    .sort((a, b) => a.top - b.top);
  return {
    heads, glyphs, label: svg.textContent, ms: performance.now() - start,
    bytes: new TextEncoder().encode(svg.outerHTML).length,
  };
};
