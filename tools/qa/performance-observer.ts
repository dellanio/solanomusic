// Executado na página antes do editor. O relógio é do documento e não inclui
// a viagem de comandos do Playwright. O observador não desenha nem edita.
export const observer = String.raw`
(() => {
  const key = "solano:obra:qa-media";
  const probe = window.qa = {
    openAt: null, start: null, writeAt: null, drawAt: null, visibleAt: null,
    index: 0, oldId: null, shownId: null, readyId: null, error: "",
  };
  const nativeSet = Storage.prototype.setItem;
  Storage.prototype.setItem = function (name, value) {
    const result = nativeSet.call(this, name, value);
    if (this === localStorage && name === key && probe.start !== null) {
      probe.writeAt = performance.now();
    }
    return result;
  };
  function eventOnPaper(index) {
    const svg = document.querySelector('[data-staff="part-0"] .staff svg');
    if (!svg || !svg.querySelector('[data-measure-id="m-0-0"]')) return null;
    const hit = svg.querySelectorAll("[data-event-id]")[index];
    const glyph = svg.querySelectorAll(".vf-notehead")[index];
    if (!hit || !glyph) return null;
    const style = getComputedStyle(glyph);
    if (style.visibility !== "visible" || style.display === "none" || Number(style.opacity) === 0) return null;
    const box = hit.getBoundingClientRect();
    const ink = glyph.getBoundingClientRect();
    const x = box.x + box.width / 2;
    const y = box.y + box.height / 2;
    if (ink.width <= 0 || ink.height <= 0 || ink.right < box.left || ink.left > box.right ||
        ink.top > box.bottom || ink.bottom < box.top || !svg.contains(document.elementFromPoint(x, y))) {
      return null;
    }
    return hit.dataset.eventId;
  }
  // O segundo quadro só é aceito se o mesmo glifo continuar à vista.
  function afterPaint(check, accept, previous = null) {
    requestAnimationFrame(() => {
      const id = check();
      if (id && id === previous) accept(id);
      else afterPaint(check, accept, id);
    });
  }
  window.addEventListener("load", () => {
    afterPaint(() => {
      if (document.fonts.status !== "loaded" || document.querySelector(".piece")?.textContent !== "Prova local") {
        return null;
      }
      return eventOnPaper(0);
    }, id => {
      probe.readyId = id;
      probe.openAt = performance.now();
    });
  });
  document.addEventListener("keydown", event => {
    if (!event.isTrusted || event.key !== "Enter" || !event.target.closest(".pitch-preview")) return;
    probe.start = event.timeStamp;
    afterPaint(() => {
      if (document.querySelector("dialog[open]")) return null;
      const id = eventOnPaper(probe.index);
      if (!id || id === probe.oldId) return null;
      if (probe.drawAt === null) probe.drawAt = performance.now();
      return id;
    }, id => {
      probe.shownId = id;
      probe.visibleAt = performance.now();
    });
  }, true);
  probe.prepare = index => {
    probe.index = index;
    probe.oldId = eventOnPaper(index);
    return probe.oldId;
  };
  probe.verify = () => {
    const entry = JSON.parse(localStorage.getItem(key));
    const score = entry.project.score;
    const event = score.parts[0].measures[0].voices[0].events[probe.index];
    const expected = probe.index === 0 ? 67 : 64;
    return {
      revision: score.revision,
      visible: probe.shownId === event.id && eventOnPaper(probe.index) === event.id,
      persisted: localStorage.getItem("solano:atual") === "qa-media" && score.parts.length === 12 &&
        score.parts.every(p => p.measures.length === 120) && score.revision === 19 + probe.index &&
        event.kind === "note" && event.midi === expected && event.duration.join("/") === "1/4",
    };
  };
})();
`;
