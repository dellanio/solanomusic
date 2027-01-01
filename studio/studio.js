const demos = /*BUNDLED_DEMOS*/ [],
  workerCode = "@@BP@@",
  localEngine = location.origin === "http://127.0.0.1:8787";
let seq = 0,
  z = 40,
  drag = null,
  toastTimer,
  groups = [],
  sizes = {},
  zoom = 100,
  tracks = [],
  current = -1,
  selected = null,
  bpm = 120,
  meter = 4,
  title = "",
  project,
  past = [],
  future = [],
  mix = new Audio(),
  solo = false,
  loop = false,
  ctx,
  uid = 0,
  offset = 0,
  wave = [],
  origin = 0,
  scoreNodes = [],
  scoreTime = null,
  revision = 0,
  dirty = false;
const small = () => innerWidth <= 820,
  T = () => tracks[current],
  N = () => tracks.flatMap((t) => t.notes).find((n) => n.id === selected),
  ownerNote = () =>
    tracks.findIndex((t) => t.notes.some((n) => n.id === selected)),
  unit = () => 15 / bpm,
  step = (a) => Math.max(0, Math.round((a - offset) / unit())),
  pc = [
    "Dó",
    "Dó♯",
    "Ré",
    "Ré♯",
    "Mi",
    "Fá",
    "Fá♯",
    "Sol",
    "Sol♯",
    "Lá",
    "Lá♯",
    "Si",
  ],
  noteName = (n) => pc[n % 12] + (Math.floor(n / 12) - 1),
  colors = ["#08776d", "#3974ad", "#9c6443", "#98568b", "#b17a12", "#6367aa"],
  glyph = ["piano", "guitar", "audio-lines", "drum", "layers", "mic"],
  durations = [1, 2, 4, 8, 16],
  timing = (t) => new Date(Math.max(t, 0) * 1000).toISOString().slice(14, 21),
  opts = (arr, x) =>
    arr
      .map(
        ([v, l]) =>
          `<option value="${v}" ${v == x ? "selected" : ""}>${esc(l)}</option>`,
      )
      .join(""),
  field = (l, s) => `<label class="line">${l}${s}</label>`,
  sep = '<span class="sep"></span>';
function save() {
  if (small()) return;
  try {
    localStorage.setItem(key, JSON.stringify({ groups, sizes, seq, zoom }));
  } catch {}
}
function refresh() {
  draw();
  save();
}
function createNote([a, b, p, c], source) {
  return { id: ++uid, a, b, p, c, source };
}
function loadProject(d) {
  stop();
  project = d;
  title = d.title;
  tracks = d.tracks.map((t, i) => ({
    ...t,
    notes: t.rows.map((n) => createNote(n, i)),
    volume: 80,
    mute: false,
    solo: false,
  }));
  bpm = d.bpm || 120;
  meter = d.meter || 4;
  offset = d.offset || 0;
  wave = d.wave || [];
  current = -1;
  selected = tracks.flatMap((t) => t.notes)[0]?.id;
  past = [];
  future = [];
  dirty = false;
  solo = false;
  origin = 0;
  revision++;
  mix.src = "data:audio/mpeg;base64," + d.src;
  refresh();
  if (!wave.length) analyze(d);
  paper.scrollTop = 0;
}
async function decode(data) {
  const c = new OfflineAudioContext(1, 1, 22050),
    buf = await c.decodeAudioData(data);
  if (buf.duration > 60.1) throw Error("Escolha um trecho de até 60 segundos.");
  const m = buf.getChannelData(0).slice();
  for (let i = 1; i < buf.numberOfChannels; i++) {
    let r = buf.getChannelData(i);
    for (let j = 0; j < r.length; j++) m[j] += r[j];
  }
  for (let j = 0; j < m.length; j++) m[j] /= buf.numberOfChannels;
  return m;
}
function inspect(m) {
  const wave = [],
    env = [];
  for (let i = 0; i < 300; i++) {
    let a = Math.floor((i * m.length) / 300),
      b = Math.floor(((i + 1) * m.length) / 300),
      r = 0;
    for (let j = a; j < b; j++) r += m[j] * m[j];
    wave.push(Math.sqrt(r / (b - a)));
  }
  let prev = 0;
  for (let i = 0; i + 220 < m.length; i += 220) {
    let e = 0;
    for (let j = i; j < i + 220; j++) e += m[j] * m[j];
    e = Math.sqrt(e);
    env.push(Math.max(0, e - prev));
    prev = e;
  }
  let best = 0,
    lag = 0;
  for (let j = 32; j <= 95; j++) {
    let r = 0;
    for (let i = j; i < env.length; i++) r += env[i] * env[i - j];
    r *= Math.exp(-0.35 * Math.log(j / 50) ** 2);
    if (r > best) {
      best = r;
      lag = j;
    }
  }
  let sum = 0,
    weight = 0;
  if (lag)
    for (let j = lag - 2; j <= lag + 2; j++)
      for (let i = j; i < env.length; i++) {
        let r = env[i] * env[i - j];
        sum += j * r;
        weight += r;
      }
  return {
    wave,
    bpm: weight ? Math.round((((60 * 22050) / 220) * weight) / sum) : 120,
  };
}
async function analyze(d) {
  try {
    let m = await decode(
      Uint8Array.from(atob(d.src), (x) => x.charCodeAt(0)).buffer,
    );
    let stats = inspect(m);
    d.wave = stats.wave;
    d.bpm ??= stats.bpm;
    if (project === d) {
      wave = d.wave;
      if (!dirty) bpm = d.bpm;
      refresh();
    }
  } catch {
    toast("Não foi possível estimar o andamento");
  }
}
function state() {
  return JSON.stringify({
    parts: tracks.map(({ notes, name, k }) => ({ notes, name, k })),
    bpm,
    meter,
    offset,
    current,
    selected,
    title,
  });
}
function record() {
  stop();
  past.push(state());
  if (past.length > 35) past.shift();
  future = [];
  dirty = true;
}
function undo(back = false) {
  let a = back ? future : past,
    b = back ? past : future;
  if (!a.length) return toast("Sem mudanças disponíveis");
  stop();
  b.push(state());
  let o = JSON.parse(a.pop());
  tracks = o.parts.map((p, i) => ({ ...tracks[i], ...p }));
  ({ bpm, meter, offset, current, selected, title } = o);
  solo = false;
  setAudio();
  dirty = true;
  refresh();
}
function change(o) {
  if (!N()) return toast("Selecione uma nota");
  record();
  Object.assign(N(), o, { reviewed: true });
  refresh();
}
function transpose(delta) {
  if (N() && tracks[ownerNote()].k !== "drums")
    change({ p: clamp(N().p + delta, 21, 108) });
}
function duration(d) {
  if (N()) change({ b: N().a + ((60 / bpm) * 4) / d });
}
function dropNote() {
  if (!N()) return;
  record();
  let t = tracks[ownerNote()];
  t.notes = t.notes.filter((n) => n.id !== selected);
  selected = t.notes[0]?.id;
  refresh();
}
function moveNotes(to, whole = false) {
  let i = whole ? current : ownerNote();
  if (i < 0 || to === i || !tracks[to]) return;
  record();
  let src = tracks[i],
    rows = src.notes.filter((n) => whole || n.id === selected);
  src.notes = src.notes.filter((n) => !rows.includes(n));
  tracks[to].notes.push(...rows);
  current = to;
  selected = rows[0]?.id;
  solo = false;
  setAudio();
  refresh();
}
function splitDialog() {
  if (!T()?.notes.length || tracks.length < 2)
    return toast("Selecione uma parte com notas");
  modal(
    "Distribuir notas por altura",
    field(
      "Registro",
      '<select id="side"><option value="up">A partir de</option><option value="down">Abaixo de</option></select>',
    ) +
      field(
        "Altura",
        '<select id="cut">' +
          opts(
            Array.from({ length: 88 }, (_, i) => [21 + i, noteName(21 + i)]),
            60,
          ) +
          "</select>",
      ) +
      field(
        "Destino",
        '<select id="dest">' +
          opts(
            tracks.map((t, i) => [i, t.name]).filter(([i]) => i !== current),
            -1,
          ) +
          "</select>",
      ) +
      '<p>Confira se há sobreposição entre instrumentos. Você pode desfazer a divisão.</p><button class="on" id="distribute">Mover</button>',
  );
  const get = () =>
    T().notes.filter((n) =>
      $("#side").value === "up"
        ? n.p >= +$("#cut").value
        : n.p < +$("#cut").value,
    );
  let update = () => {
    $("#distribute").textContent = "Mover " + get().length + " notas";
    $("#distribute").disabled = !get().length;
  };
  all("dialog select").forEach((e) => (e.onchange = update));
  update();
  $("#distribute").onclick = () => {
    let rows = get(),
      i = +$("#dest").value;
    record();
    T().notes = T().notes.filter((n) => !rows.includes(n));
    tracks[i].notes.push(...rows);
    $("dialog").close();
    pick(i);
  };
}
function addPart() {
  ask("Novo instrumento", "Flauta", (name) => {
    record();
    tracks.push({ name, k: "other", notes: [], volume: 80, raw: [] });
    pick(tracks.length - 1);
  });
}
function insert() {
  record();
  let i = current < 0 ? Math.max(0, ownerNote()) : current,
    a = origin,
    n = createNote(
      [a, a + 60 / bpm, tracks[i].k === "drums" ? 38 : N()?.p || 60, 0.8],
      i,
    );
  tracks[i].notes.push(n);
  selected = n.id;
  refresh();
}
function pick(i) {
  stop();
  current = i;
  selected = (i < 0 ? tracks.flatMap((t) => t.notes) : T().notes)[0]?.id;
  solo = solo && !!T()?.src;
  setAudio();
  paper.scrollTop = 0;
  refresh();
}
function selectNote(id) {
  selected = id;
  seek(N().a);
  refresh();
  if (small()) show("prop");
}
function rename() {
  ask("Nome do projeto", title, (v) => {
    record();
    title = v;
  });
}
function confirmReplace(fn) {
  if (
    !dirty ||
    confirm("Substituir a edição atual? Salve uma cópia antes de continuar.")
  )
    fn();
}
function openDemo(i) {
  confirmReplace(() => loadProject(demos[i]));
}
function restoreRaw(raw) {
  record();
  tracks.forEach((t, i) => {
    let base = project.tracks[i];
    t.notes = (base ? (raw ? base.raw : base.rows) : []).map((n) =>
      createNote(n, i),
    );
  });
  pick(current);
}
function suggest() {
  let i = tracks.findIndex((t) => t.k === "bass"),
    j = tracks.findIndex((t) => t.k === "piano"),
    h = tracks.findIndex((t) => t.k === "other");
  if (i >= 0 && !tracks[i].notes.length && j >= 0) {
    let rows = tracks[j].notes.filter(
      (n) =>
        n.p < 45 &&
        tracks[i].raw.some(
          ([a, b, p, c]) => p === n.p && Math.abs(a - n.a) < 0.16 && c > 0.4,
        ),
    );
    if (rows.length >= 3)
      return {
        i,
        j,
        rows,
        text: "Graves do piano também aparecem no baixo. Teste mover as notas coincidentes.",
      };
  }
  if (j >= 0 && !tracks[j].notes.length && h >= 0 && tracks[h].notes.length)
    return {
      i: j,
      j: h,
      rows: tracks[h].notes,
      text: "Piano vazio. Ouça Outros e confira se a parte pertence ao piano.",
    };
}
function accept() {
  let { i, j, rows } = suggest();
  record();
  tracks[j].notes = tracks[j].notes.filter((n) => !rows.includes(n));
  tracks[i].notes.push(...rows);
  pick(i);
}
function explorer() {
  let s = suggest();
  return `<div class="explore"><button class="docname" onclick="rename()">${icon("folder-open")}${esc(title)}</button>
<button class="part ${current === -1 ? "chosen" : ""}" onclick="pick(-1)">${icon("list-music")}Grade geral</button><div class="caption">Instrumentos <button onclick="addPart()" title="Adicionar instrumento">${icon("plus")}</button></div>
${tracks.map((t, i) => `<button class="part ${current === i ? "chosen" : ""}" onclick="pick(${i})"><span style="color:${colors[i % 6]}">${icon(glyph[["piano", "guitar", "bass", "drums", "other", "vocals"].indexOf(t.k)] || "music")}</span><span class="grow">${esc(t.name)}</span><small>${t.notes.length}</small></button>`).join("")}
<div class="caption">Gravação</div><button class="part audioLink" onclick="show('inst')">${icon("file-audio")}<span class="grow">${esc(title)}.mp3</span>${timing(project.duration)}</button>
${btn(icon("upload") + " Importar MP3", "importDialog()", "", "white wide")}
${s ? `<div class="tip"><b>${icon("scan-search")} Conferir instrumento</b><p>${s.text}</p>${btn("Mover " + s.rows.length + " notas para " + esc(tracks[s.i].name), "accept()", "", "white")}</div>` : ""}</div>`;
}
function props() {
  let n = N(),
    i = ownerNote();
  return (
    (n
      ? `<div class="selection">${icon("music-2")} ${tracks[i].k === "drums" ? "Ataque" : noteName(n.p)} <span class="grow"></span>${timing(n.a)}</div>` +
        section(
          "Nota selecionada",
          field(
            "Instrumento",
            `<select onchange="moveNotes(+this.value)">${opts(
              tracks.map((t, i) => [i, t.name]),
              i,
            )}</select>`,
          ) +
            (tracks[i].k === "drums"
              ? ""
              : field(
                  "Altura",
                  `<select onchange="change({p:+this.value})">${opts(
                    Array.from({ length: 88 }, (_, i) => [
                      21 + i,
                      noteName(21 + i),
                    ]),
                    n.p,
                  )}</select>`,
                )) +
            field(
              "Início (s)",
              `<input type=number min=0 max=60 step=".01" value="${n.a.toFixed(3)}" onchange="let a=clamp(+this.value,0,60);change({a,b:N().b-N().a+a})">`,
            ) +
            field(
              "Duração (s)",
              `<input type=number min=".03" max=10 step=".01" value="${(n.b - n.a).toFixed(3)}" onchange="change({b:N().a+clamp(+this.value,.03,10)})">`,
            ) +
            field(
              "Intensidade",
              `<input type=range min=1 max=127 value="${Math.round(n.c * 127)}" onchange="change({c:this.value/127})">`,
            ) +
            `<div class="row">${btn(icon("volume-2") + " Ouvir", "audition()", "", "white grow")}${ib("trash-2", "dropNote()", "Excluir nota", "white")}</div>`,
        )
      : '<div class="selection">Selecione uma nota</div>') +
    section(
      "Ritmo e compasso",
      field(
        "Andamento",
        `<input type=number min=40 max=240 value="${bpm}" onchange="tempo(+this.value)">`,
      ) +
        field(
          "Compasso",
          `<select onchange="record();meter=+this.value;refresh()">${opts(
            [2, 3, 4, 5, 6].map((v) => [v, v + "/4"]),
            meter,
          )}</select>`,
        ) +
        field(
          "1º tempo (s)",
          `<input type=number step=".01" value="${offset}" onchange="record();offset=clamp(+this.value,-2,2);refresh()">`,
        ) +
        `<p class="sub">BPM estimado por pulsos. Ajuste o compasso e o início da grade de ouvido.</p>`,
    ) +
    section(
      "Parte",
      T()
        ? field(
            "Nome",
            btn(
              esc(T().name),
              'ask("Instrumento",T().name,v=>{record();T().name=v})',
              "",
              "white",
            ),
          ) +
            field(
              "Mover todas",
              `<select onchange="moveNotes(+this.value,true)">${opts(
                tracks.map((t, i) => [i, t.name]),
                current,
              )}</select>`,
            ) +
            btn("Separar por altura", "splitDialog()", "", "white wide")
        : btn("Adicionar instrumento", "addPart()", "", "white"),
    )
  );
}
function tempo(v) {
  record();
  bpm = clamp(Math.round(v), 40, 240);
  refresh();
}
function content(k) {
  if (k === "proj") return explorer();
  if (k === "prop") return props();
  if (k === "play")
    return `<div class="transport"><div class="row">${ib("skip-back", "stop();seek(0)", "Início")}${ib("play", "play()", "Reproduzir ou pausar", "round on player")}${ib("square", "stop();seek(0)", "Parar")}${ib("repeat", 'loop=!loop;mix.loop=loop;this.classList.toggle("on")', "Repetir áudio", loop ? "on" : "")}<input type=number value="${bpm}" onchange="tempo(+this.value)">bpm</div><small id="clock"></small></div>`;
  if (k === "write")
    return `<div class="bar">${ib("panel-left", 'show("proj")', "Explorador") + ib("file-up", "importDialog()", "Importar MP3", "mobileImport")}${ib("undo-2", "undo()", "Desfazer")}${ib("redo-2", "undo(true)", "Refazer")}${sep}${ib("mouse-pointer-2", 'show("prop")', "Propriedades", "soft")}${ib("list-plus", "insert()", "Inserir nota no cursor")}${sep}${durations.map((d, i) => btn(music([0xe1d2, 0xe1d3, 0xe1d5, 0xe1d7, 0xe1d9][i]), "duration(" + d + ")", ["Semibreve", "Mínima", "Semínima", "Colcheia", "Semicolcheia"][i], N() && Math.abs(N().b - N().a - 240 / bpm / d) < 0.04 ? "on" : "")).join("")}${sep}${btn(music(0xe262), "transpose(1)", "Subir semitom")}${btn(music(0xe260), "transpose(-1)", "Descer semitom")}${ib("trash-2", "dropNote()", "Excluir")}${sep}${btn(icon("audio-lines") + " MP3", "playOriginal()", "Ouvir gravação", "white")}${btn(icon("headphones") + " Parte", "isolate()", "Ouvir separação original", "white")}${btn(icon("music") + " Partitura", "synth()", "Tocar edição", "white")}${ib("sliders-horizontal", 'show("mix")', "Mixer")}${ib("scan-search", 'show("pal")', "Revisar")}</div>`;
  if (k === "mix")
    return (
      '<div class="pad">Mixer da partitura</div>' +
      tracks
        .map(
          (t, i) =>
            `<div class="mix"><div class="row"><span class="grow">${esc(t.name)}</span>${["mute", "solo"].map((a) => btn(a[0].toUpperCase(), "tracks[" + i + "]." + a + "=!tracks[" + i + "]." + a + ";stop();refresh()", a, t[a] ? "on" : "white")).join("")}</div><input type=range value="${t.volume}" onchange="tracks[${i}].volume=+this.value;stop()"></div>`,
        )
        .join("") +
      btn("Ouvir mixagem", "synth(true)", "", "on")
    );
  if (k === "inst")
    return `<div class="pad"><b>${esc(title)}</b><p>${project.tracks.length === 1 ? "Basic Pitch • faixa única" : "Demucs + Basic Pitch"}</p>${btn("Ouvir o MP3", "playOriginal()", "", "white wide")}${tracks.map((t, i) => (t.src ? btn(icon("headphones") + " " + esc(t.name), "pick(" + i + ");isolate()", "", "part") : "")).join("")}<p class="sub">A separação de áudio permanece como foi detectada. Para ouvir notas movidas, toque a partitura.</p></div>`;
  let review = tracks.flatMap((t, i) =>
    t.notes
      .filter((n) => !n.reviewed && (n.c < 0.6 || t.k === "other"))
      .map((n) => [i, n]),
  );
  return `<div class="pad"><b>${review.length} eventos para conferir</b><p class="sub">Faixa Outros ou intensidade abaixo de 60%. É uma triagem, sem probabilidade calibrada.</p>${btn("Saída bruta", "restoreRaw(true)", "", "white")} ${btn("Filtrada", "restoreRaw(false)", "", "white")}<p class="sub">Estas ações substituem a edição. Use Desfazer para voltar.</p>${review.map(([i, n]) => btn(timing(n.a) + "　" + esc(tracks[i].name) + " · " + noteName(n.p), "pick(" + i + ");selectNote(" + n.id + ")", "", "part")).join("")}</div>`;
}
function quant(t) {
  let raw = t.notes.map((n) => ({
    ...n,
    start: step(n.a),
    end: Math.max(step(n.a) + 1, step(n.b)),
  }));
  let bar = meter * 4;
  for (let n of raw) {
    let boundary = (1 + Math.floor(n.start / bar)) * bar;
    if (
      n.end > boundary &&
      n.end - boundary <= 2 &&
      n.start <= boundary - 2 &&
      n.b > project.duration - 0.42 &&
      !n.reviewed
    )
      n.end = boundary;
  }
  return raw;
}
function barCount() {
  return Math.max(
    1,
    Math.ceil(
      Math.max(...tracks.flatMap((t) => quant(t).map((n) => n.end)), 1) /
        (4 * meter),
    ),
  );
}
function slices(notes, m) {
  let out = [],
    i = m * meter * 4,
    end = i + meter * 4;
  while (i < end) {
    let active = notes.filter((n) => n.start <= i && n.end > i),
      next = Math.min(
        end,
        ...notes.filter((n) => n.start > i).map((n) => n.start),
        ...active.map((n) => n.end),
      );
    let len = [16, 12, 8, 6, 4, 3, 2, 1].find((l) => l <= next - i);
    out.push({ i, len, active });
    i += len;
  }
  return out;
}
function abc(n) {
  return (
    ["=C", "^C", "=D", "^D", "=E", "=F", "^F", "=G", "^G", "=A", "^A", "=B"][
      n % 12
    ] +
    (n >= 60
      ? "'".repeat(Math.floor(n / 12) - 5)
      : ",".repeat(5 - Math.floor(n / 12)))
  );
}
function score() {
  if (!project) return;
  let art = $("article"),
    bars = barCount();
  art.style.width = (94 * zoom) / 100 + "%";
  art.innerHTML = `<h1>${esc(title)}</h1><h2>${esc(T()?.name || "Grade geral")}</h2>`;
  let chosen = tracks
    .map((t, i) => ({ ...t, i, qn: quant(t) }))
    .filter((t) => (current < 0 ? t.notes.length : t.i === current));
  if (!chosen.some((t) => t.notes.length))
    art.innerHTML +=
      '<p class="empty">Esta parte está vazia. Confira a faixa isolada, revise a saída bruta ou insira uma nota.</p>';
  else
    for (let m = 0; m < bars; m += 2) {
      let sys = document.createElement("div");
      sys.className = "sys";
      art.append(sys);
      let code =
        "X:1\nM:" +
        meter +
        "/4\nL:1/16\n%%score " +
        chosen.map((t) => "v" + t.i).join(" ") +
        "\n";
      for (let t of chosen)
        code +=
          "V:v" +
          t.i +
          " clef=" +
          (t.k === "bass" ? "bass" : t.k === "drums" ? "perc" : "treble") +
          (current < 0
            ? ' name="' +
              t.name
                .split(" / ")[0]
                .replace(/[^a-zA-ZÀ-ÿ0-9 ]/g, "")
                .slice(0, 12)
                .trim() +
              '"'
            : "") +
          "\n";
      code += "K:C\n";
      let mapping = new Map();
      for (let t of chosen) {
        code += "[V:v" + t.i + "] ";
        for (let j = m; j < Math.min(m + 2, bars); j++) {
          let signs = {};
          for (let { active: a, len, i } of slices(t.qn, j)) {
            let seq = a
              .map((n) => {
                if (t.k === "drums") return "B";
                let v = abc(n.p),
                  s = v.slice(1),
                  acc = v[0],
                  prev = signs[s] || "=";
                signs[s] = acc;
                return (
                  (prev === acc ? s : v) +
                  (a.length > 1 && n.end > i + len ? "-" : "")
                );
              })
              .join("");
            if (a.length) mapping.set(code.length, { a, i, len });
            code +=
              (a.length > 1 ? "[" + seq + "]" : seq || "z") +
              len +
              (a.length === 1 && a[0].end > i + len ? "-" : "") +
              ((i + len) % 4 === 0 ? " " : "");
          }
          code += j === bars - 1 ? "|]" : "|";
        }
        code += "\n";
      }
      ABCJS.renderAbc(sys, code, {
        responsive: "resize",
        staffwidth: 710,
        paddingright: 12,
        paddingleft: 10,
        paddingtop: 7,
        paddingbottom: 7,
        add_classes: true,
        afterParsing: (tune) => {
          for (let line of tune.lines)
            for (let staff of line.staff || [])
              for (let v of staff.voices)
                for (let e of v) {
                  let hit = mapping.get(e.startChar);
                  if (hit) e.hit = hit;
                }
        },
        clickListener: (e) => {
          let h = e.hit || mapping.get(e.startChar);
          if (h)
            selectNote(
              h.a[(h.a.findIndex((n) => n.id === selected) + 1) % h.a.length]
                .id,
            );
        },
      });
      let groupsSvg = [...sys.querySelectorAll(".abcjs-note")],
        arr = Array.from(mapping.values());
      groupsSvg.sort((a, b) => {
        let num = (x) =>
          +(x.getAttribute("class").match(/abcjs-v(\d+)/)?.[1] || 0);
        return num(a) - num(b);
      });
      groupsSvg.forEach((g, j) => {
        let h = arr[j];
        if (!h) return;
        g.dataset.start = h.i;
        g.dataset.end = h.i + h.len;
        g.classList.toggle(
          "picked",
          h.a.some((n) => n.id === selected),
        );
        g.style.cursor = "pointer";
        g.addEventListener(
          "click",
          (ev) => {
            ev.stopImmediatePropagation();
            selectNote(
              h.a[(h.a.findIndex((n) => n.id === selected) + 1) % h.a.length]
                .id,
            );
          },
          true,
        );
      });
    }
  $("#doc").innerHTML = esc(title) + icon("chevron-down");
  $("#saved").innerHTML = icon("hard-drive") + (dirty ? "Em edição" : "Local");
  document.title = "SolanoMusic · " + title;
  $("footer").innerHTML =
    `<span>${meter}/4　·　${bars} compassos</span><span class="center">${esc(T()?.name || "Grade geral")}　·　${chosen.reduce((a, t) => a + t.notes.length, 0)} eventos</span><div class="row">${ib("minus", "setZoom(zoom-10)", "Reduzir")}${zoom}%<input type=range min=60 max=190 value="${zoom}" onchange="setZoom(+this.value)">${ib("plus", "setZoom(zoom+10)", "Ampliar")}${ib("maximize", "setZoom(100)", "Ajustar")}</div>`;
  peaks();
  tick();
  icons();
}
function setZoom(v) {
  zoom = clamp(v, 60, 190);
  refresh();
}
function xml() {
  let parts = tracks
      .map((t, i) => ({ ...t, i }))
      .filter((t) => (current < 0 ? t.notes.length : t.i === current)),
    bars = barCount(),
    s =
      '<?xml version="1.0" encoding="UTF-8"?><score-partwise version="4.0"><work><work-title>' +
      esc(title) +
      "</work-title></work><part-list>" +
      parts
        .map(
          (t) =>
            '<score-part id="P' +
            t.i +
            '"><part-name>' +
            esc(t.name) +
            "</part-name>" +
            (t.k === "drums"
              ? '<score-instrument id="P' +
                t.i +
                '-I1"><instrument-name>Caixa</instrument-name></score-instrument><midi-instrument id="P' +
                t.i +
                '-I1"><midi-channel>10</midi-channel><midi-unpitched>39</midi-unpitched></midi-instrument>'
              : "") +
            "</score-part>",
        )
        .join("") +
      "</part-list>";
  for (let t of parts) {
    let bass = t.k === "bass",
      dr = t.k === "drums",
      notes = quant(t);
    s += '<part id="P' + t.i + '">';
    for (let m = 0; m < bars; m++) {
      s +=
        '<measure number="' +
        (m + 1) +
        '">' +
        (m
          ? ""
          : `<attributes><divisions>4</divisions><time><beats>${meter}</beats><beat-type>4</beat-type></time><clef><sign>${bass ? "F" : dr ? "percussion" : "G"}</sign><line>${bass ? 4 : dr ? 3 : 2}</line></clef></attributes><sound tempo="${bpm}"/>`);
      for (let { i, len, active } of slices(notes, m)) {
        if (!active.length)
          s += "<note><rest/><duration>" + len + "</duration></note>";
        active.forEach((n, j) => {
          let p = n.p,
            x = p % 12,
            ties = [
              ...(n.start < i ? ["stop"] : []),
              ...(n.end > i + len ? ["start"] : []),
            ];
          s +=
            "<note>" +
            (j ? "<chord/>" : "") +
            (dr
              ? "<unpitched><display-step>B</display-step><display-octave>4</display-octave></unpitched>"
              : "<pitch><step>" +
                "CCDDEFFGGAAB"[x] +
                "</step>" +
                ([1, 3, 6, 8, 10].includes(x) ? "<alter>1</alter>" : "") +
                "<octave>" +
                (Math.floor(p / 12) - 1) +
                "</octave></pitch>") +
            "<duration>" +
            len +
            "</duration>" +
            ties.map((a) => '<tie type="' + a + '"/>').join("") +
            (dr ? '<instrument id="P' + t.i + '-I1"/>' : "") +
            (ties.length
              ? "<notations>" +
                ties.map((a) => '<tied type="' + a + '"/>').join("") +
                "</notations>"
              : "") +
            "</note>";
        });
      }
      s += "</measure>";
    }
    s += "</part>";
  }
  return s + "</score-partwise>";
}
function midi(grid = false) {
  const word = (n) => [(n >> 8) & 255, n & 255],
    long = (n) => [...word(n >> 16), ...word(n)],
    str = (s) => Array.from(new TextEncoder().encode(s)),
    vl = (n) => {
      let b = [n & 127];
      while ((n >>= 7)) b.unshift((n & 127) | 128);
      return b;
    },
    chunk = (a) => [...str("MTrk"), ...long(a.length + 4), ...a, 0, 255, 47, 0];
  let parts = tracks.filter(
      (t, i) => (current < 0 || current === i) && t.notes.length,
    ),
    out = [
      ...str("MThd"),
      ...long(6),
      0,
      1,
      ...word(parts.length + 1),
      ...word(480),
      ...chunk([
        0, 255, 3, ...vl(str(title).length), ...str(title),
        0,
        255,
        81,
        3,
        ...long(Math.round(60000000 / bpm)).slice(1),
        0,
        255,
        88,
        4,
        meter,
        2,
        24,
        8,
      ]),
    ];
  parts.forEach((t, i) => {
    let ch = t.k === "drums" ? 9 : (i % 15) + (i % 15 >= 9 ? 1 : 0),
      name = str(t.name),
      b = [
        0,
        255,
        3,
        ...vl(name.length),
        ...name,
        0,
        192 + ch,
        { bass: 33, guitar: 25, vocals: 53 }[t.k] || 0,
      ],
      last = 0;
    let events = (
      grid
        ? quant(t).map((n) => ({
            ...n,
            a: n.start * unit(),
            b: n.end * unit(),
          }))
        : t.notes
    )
      .flatMap((n) => [
        [n.a, 144 + ch, n.p, clamp(Math.round(n.c * 127), 1, 127)],
        [n.b, 128 + ch, n.p, 0],
      ])
      .sort((a, b) => a[0] - b[0] || a[1] - b[1]);
    for (let [a, ...e] of events) {
      let t = Math.round(a * bpm * 8);
      b.push(...vl(t - last), ...e);
      last = t;
    }
    out = out.concat(chunk(b));
  });
  return new Uint8Array(out);
}
function download(ext, data) {
  let a = document.createElement("a");
  a.href = URL.createObjectURL(new Blob([data]));
  a.download = title.replace(/[^a-zA-ZÀ-ÿ0-9_-]/g, "_") + "." + ext;
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 2000);
}
function snapshot() {
  let d = {
    ...project,
    title,
    bpm,
    meter,
    offset,
    tracks: tracks.map((t) => ({
      ...t,
      rows: t.notes.map((n) => [n.a, n.b, n.p, n.c]),
      notes: undefined,
    })),
  };
  download("solano.json", JSON.stringify(d));
  dirty = false;
  score();
  toast("Cópia com áudio e notas. Reabra em Arquivo.");
}
function peaks() {
  let box = $("#timeline"),
    mx = Math.max(0.001, ...wave);
  box.innerHTML = `<button onclick="play()" title="Reproduzir ou pausar">${icon("audio-lines")} ${solo ? "Isolada" : "MP3"}</button><div id="wave"><svg viewBox="0 0 900 54" preserveAspectRatio="none">${wave.map((r, i) => `<rect x="${3 * i}" width="2" y="${26 - (r / mx) * 24}" height="${2 + (r / mx) * 48}"/>`).join("")}</svg><b id="cursor"></b></div><span id="time"></span>`;
  $("#wave").onclick = (e) => {
    let b = $("#wave").getBoundingClientRect();
    seek(((e.clientX - b.left) / b.width) * project.duration);
  };
}
function tick() {
  let t =
    scoreTime != null
      ? ctx.currentTime - scoreTime
      : !mix.paused
        ? mix.currentTime
        : origin;
  if (
    scoreTime != null &&
    t >
      Math.max(
        project.duration,
        ...tracks.flatMap((t) => t.notes.map((n) => n.b)),
      )
  ) {
    stop();
    seek(0);
    return;
  }
  let q = Math.max(0, Math.floor((t - offset) / unit()));
  if ($("#clock"))
    $("#clock").textContent =
      "Comp. " +
      (1 + Math.floor(q / (meter * 4))) +
      "　•　Tempo " +
      (1 + (Math.floor(q / 4) % meter)) +
      "　•　" +
      timing(t);
  $("#cursor").style.left = clamp((100 * t) / project.duration, 0, 100) + "%";
  $("#time").textContent = timing(t) + " / " + timing(project.duration);
  let running = scoreTime != null || !mix.paused;
  all("article [data-start]").forEach((g) =>
    g.classList.toggle(
      "sounding",
      running && q >= +g.dataset.start && q < +g.dataset.end,
    ),
  );
  let btn = $(".player");
  if (btn && btn.dataset.running !== String(running)) {
    btn.dataset.running = String(running);
    btn.innerHTML = icon(running ? "pause" : "play");
    icons();
  }
}
function seek(t) {
  if (scoreTime != null) stop();
  origin = Math.max(0, t);
  mix.currentTime = origin;
  tick();
}
function stop() {
  if (!mix.paused) origin = mix.currentTime;
  if (scoreTime != null) origin = ctx.currentTime - scoreTime;
  mix.pause();
  scoreNodes.forEach((o) => {
    try {
      o.stop();
    } catch {}
  });
  scoreNodes = [];
  scoreTime = null;
}
function setAudio() {
  mix.src = "data:audio/mpeg;base64," + (solo ? T().src : project.src);
  mix.currentTime = origin;
  peaks();
  icons();
}
function play() {
  if (!mix.paused || scoreTime != null) return stop();
  if (origin >= project.duration - 0.02) seek(0);
  mix.play().catch(() => toast("Não foi possível tocar a gravação"));
}
function playOriginal() {
  stop();
  solo = false;
  setAudio();
  play();
}
function isolate() {
  if (current < 0 && tracks.some((t) => t.src)) return show("inst");
  if (!T()?.src)
    return toast("Esta parte não tem áudio isolado. Use Partitura.");
  stop();
  solo = true;
  setAudio();
  play();
}
mix.onended = () => {
  origin = 0;
  tick();
};
function tone(n, t, at, len) {
  let o = ctx.createOscillator(),
    g = ctx.createGain();
  o.type = t.k === "bass" ? "triangle" : "sine";
  o.frequency.value = t.k === "drums" ? 130 : 440 * 2 ** ((n.p - 69) / 12);
  o.connect(g);
  g.connect(ctx.destination);
  g.gain.setValueAtTime(0, at);
  g.gain.linearRampToValueAtTime(t.volume * 0.0014 * n.c, at + 0.008);
  g.gain.exponentialRampToValueAtTime(0.0001, at + Math.max(0.04, len));
  o.start(at);
  o.stop(at + len + 0.04);
  scoreNodes.push(o);
}
function audition() {
  stop();
  if (!N()) return;
  ctx ??= new AudioContext();
  ctx.resume();
  tone(N(), tracks[ownerNote()], ctx.currentTime, 0.65);
}
function synth(allParts = false) {
  stop();
  ctx ??= new AudioContext();
  ctx.resume();
  if (origin >= project.duration - 0.05) origin = 0;
  scoreTime = ctx.currentTime - origin;
  let group = allParts || current < 0 ? tracks : [T()];
  for (let t of group)
    if (!t.mute && (!group.some((a) => a.solo) || t.solo))
      for (let n of t.notes)
        if (n.b > origin)
          tone(
            n,
            t,
            scoreTime + Math.max(origin, n.a),
            n.b - Math.max(origin, n.a),
          );
}
function importDialog() {
  modal(
    "Importar MP3",
    `<p>Escolha até 60 segundos de áudio (12 MB). O resultado abre como um novo projeto.</p>
<label class="choice"><input type="radio" name="engine" value="bp" ${localEngine ? "" : "checked"}><div><b>Uma parte · Basic Pitch</b><p>Transcrição no navegador. Ideal para um instrumento gravado sozinho.</p></div></label>
<label class="choice"><input type="radio" name="engine" value="demucs" ${localEngine ? "checked" : "disabled"}><div><b>Separar instrumentos · Demucs</b><p>${localEngine ? "O áudio é processado pelo servidor local neste computador." : "Abra o servidor local do kit para ativar as seis faixas."}</p></div></label>
<input type=file id="file" accept=".mp3,audio/mpeg"><p id="notice" role="status"></p><button class="on" id="start" onclick="runImport()">Gerar partitura</button>`,
  );
}
async function runImport() {
  let f = $("#file").files[0],
    notice = $("#notice"),
    button = $("#start"),
    dialog = $("dialog");
  if (!f || !f.name.toLowerCase().endsWith(".mp3") || f.size > 12582912) {
    notice.textContent = "Selecione um MP3 de até 12 MB.";
    return;
  }
  if (dirty && !confirm("Substituir a edição atual?")) return;
  let engine = $("input[name=engine]:checked").value;
  stop();
  button.disabled = true;
  notice.textContent = "Lendo áudio…";
  let w,
    url,
    ac = new AbortController(),
    cancel = () => {
      w?.terminate();
      ac.abort();
      if (url) URL.revokeObjectURL(url);
    };
  dialog.addEventListener("close", cancel, { once: true });
  try {
    let data = await f.arrayBuffer(),
      m = await decode(data.slice(0)),
      p = inspect(m),
      d;
    if (ac.signal.aborted) return;
    if (engine === "demucs") {
      notice.textContent = "Separando seis faixas e identificando notas…";
      let res = await fetch("/separar", {
        method: "POST",
        body: data,
        headers: { "Content-Type": "audio/mpeg" },
        signal: ac.signal,
      });
      if (!res.ok)
        throw Error(
          res.status === 429
            ? "O servidor está ocupado. Tente novamente."
            : "Falha na separação. Confira o MP3 e o terminal do servidor.",
        );
      d = await res.json();
    } else {
      notice.textContent = "Iniciando Basic Pitch…";
      url = URL.createObjectURL(
        new Blob([Uint8Array.from(atob(workerCode), (c) => c.charCodeAt(0))], {
          type: "text/javascript",
        }),
      );
      w = new Worker(url);
      let raw = await new Promise((resolve, reject) => {
        w.onmessage = ({ data }) => {
          if (data.error) reject(Error(data.error));
          else if (data.rows) resolve(data.rows);
          else
            notice.textContent =
              "Identificando notas… " + Math.round(data.p * 100) + "%";
        };
        w.onerror = () =>
          reject(Error("O navegador não conseguiu carregar o modelo."));
        ac.signal.onabort = () => reject(Error("Cancelado"));
        w.postMessage(m);
      });
      let src = "";
      for (let i = 0; i < data.byteLength; i += 24576)
        src += btoa(
          String.fromCharCode(...new Uint8Array(data.slice(i, i + 24576))),
        );
      d = {
        src,
        duration: m.length / 22050,
        tracks: [
          {
            k: "other",
            name: "Parte 1",
            rows: raw.filter((n) => n[3] >= 0.35),
            raw,
          },
        ],
      };
    }
    if (ac.signal.aborted) return;
    d.title = f.name.slice(0, -4).slice(0, 55);
    loadProject({ ...d, ...p });
    dialog.close();
    toast("Partitura gerada. Confira o andamento e as notas.");
  } catch (e) {
    notice.textContent = e.message;
    button.disabled = false;
  } finally {
    cancel();
  }
}
function reopen() {
  let input = document.createElement("input");
  input.type = "file";
  input.accept = ".json";
  input.onchange = async () => {
    try {
      let f = input.files[0];
      if (!f || f.size > 115000000) throw Error();
      let d = JSON.parse(await f.text()),
        valid = (s) => typeof s === "string" && /^[A-Za-z0-9+/=]+$/.test(s);
      if (
        typeof d.duration !== "number" ||
        typeof d.title !== "string" ||
        !valid(d.src) ||
        !(d.duration > 0 && d.duration <= 60.1) ||
        !Number.isFinite(d.bpm) ||
        d.bpm < 40 ||
        d.bpm > 240 ||
        ![2, 3, 4, 5, 6].includes(d.meter) ||
        !Number.isFinite(d.offset) ||
        Math.abs(d.offset) > 2 ||
        !Array.isArray(d.tracks) ||
        !d.tracks.length ||
        d.tracks.length > 64
      )
        throw Error();
      for (let t of d.tracks) {
        if (
          typeof t.name !== "string" ||
          !["other", "bass", "drums", "piano", "guitar", "vocals"].includes(
            t.k,
          ) ||
          (t.src && !valid(t.src))
        )
          throw Error();
        for (let list of [t.rows, t.raw])
          if (
            !Array.isArray(list) ||
            list.length > 5000 ||
            list.some(
              (n) =>
                !Array.isArray(n) ||
                n.length !== 4 ||
                !n.every(Number.isFinite) ||
                n[0] < 0 ||
                n[1] <= n[0] ||
                n[1] > 72 ||
                !Number.isInteger(n[2]) ||
                n[2] < 0 ||
                n[2] > 127,
            )
          )
            throw Error();
      }
      delete d.wave;
      confirmReplace(() => loadProject(d));
    } catch {
      toast("Projeto inválido ou incompatível com o protótipo.");
    }
  };
  input.click();
}
function help() {
  modal(
    "Estúdio de transcrição",
    "<p>Arraste uma aba para flutuar ou solte sobre outra barra para agrupar. Use os seis pontos para arrastar o grupo. As bordas ajustam o tamanho.</p><p>Clique na nota para selecionar. Clique novamente em um acorde para percorrer as notas. As setas ↑ e ↓ alteram a altura. Espaço controla a gravação.</p><p>MP3 toca a mistura, Parte toca o áudio separado e Partitura sintetiza a edição. A bateria indica ataques sem classificar as peças.</p><p>Salvar baixa uma cópia com o áudio. O navegador memoriza apenas o layout. Para voltar, use Arquivo → Abrir projeto.</p>",
  );
}
function menu(k, el) {
  let items = {
    Arquivo: [
      ["Importar MP3", "importDialog()"],
      ["Abrir projeto", "reopen()"],
      ["Salvar cópia", "snapshot()"],
      ["Renomear", "rename()"],
      ...demos.map((d, i) => [
        "Exemplo " + (i + 1) + " · " + d.title,
        "openDemo(" + i + ")",
      ]),
    ],
    Editar: [
      ["Desfazer", "undo()"],
      ["Refazer", "undo(true)"],
      ["Adicionar nota", "insert()"],
      ["Excluir nota", "dropNote()"],
    ],
    Visualizar: [
      ["Grade geral", "pick(-1)"],
      ["Projeto", 'show("proj")'],
      ["Foco", 'reset("focus")'],
      ["Ajustar", "setZoom(100)"],
    ],
    Inserir: [
      ["Instrumento", "addPart()"],
      ["Nota no cursor", "insert()"],
    ],
    Ferramentas: [
      ["Revisar notas", 'show("pal")'],
      ["Separar por altura", "splitDialog()"],
      ["Mixer", 'show("mix")'],
      ["Áudio separado", 'show("inst")'],
    ],
    Janela: [
      ["Restaurar layout", "reset()"],
      ...Object.entries(names).map(([k, v]) => [v, 'show("' + k + '")']),
    ],
    Ajuda: [["Como usar", "help()"]],
    Exportar: [
      ["Projeto SolanoMusic (.solano)", "nativeSave()"],
      ["MusicXML", 'download("musicxml",xml())'],
      ["MIDI", 'download("mid",midi())'],
      ["PDF via impressão", "print()"],
      ["Projeto com áudio", "snapshot()"],
    ],
  }[k];
  popup(el, items.map(([n, a]) => btn(esc(n), a)).join(""));
}
$("nav").innerHTML = [
  "Arquivo",
  "Editar",
  "Visualizar",
  "Inserir",
  "Ferramentas",
  "Janela",
  "Ajuda",
]
  .map((k) => btn(k, 'menu("' + k + '",this)'))
  .join("");
$("footer").insertAdjacentHTML("beforebegin", '<div id="timeline"></div>');
document.addEventListener("keydown", (e) => {
  if ($("dialog").open || e.target.matches("input,select,textarea")) return;
  if (e.key === "Escape") {
    end(true);
    closePop();
    stop();
  }
  if (e.code === "Space" && !e.target.matches("button")) {
    e.preventDefault();
    play();
  }
  if (e.key === "Delete") dropNote();
  if (e.key === "ArrowUp" || e.key === "ArrowDown") {
    e.preventDefault();
    transpose(e.key === "ArrowUp" ? 1 : -1);
  }
  if (e.ctrlKey || e.metaKey) {
    if (e.key === "z") {
      e.preventDefault();
      undo(e.shiftKey);
    }
    if (e.key === "s") {
      e.preventDefault();
      snapshot();
    }
  }
});
try {
  let d = JSON.parse(localStorage.getItem(key));
  if (d?.groups && !small()) ({ groups, sizes, seq, zoom } = d);
} catch {}
if (!groups.length) {
  groups = [group(["play"], "head"), group(["write"], "top")];
  sizes = {
    left: Math.round(innerWidth * 0.204),
    right: Math.max(290, Math.round(innerWidth * 0.23)),
    top: 61,
    bottom: 155,
  };
  if (!small())
    groups.push(
      group(["proj", "pal"], "left"),
      group(["prop", "inst", "mix"], "right"),
    );
}
loadProject(demos[0]);
setInterval(tick, 110);

async function nativeSave() {
  try {
    let { bytes, report } = await Solano.convert(midi(true), title);
    download("solano", bytes);
    modal(
      "Projeto SolanoMusic",
      "<p>Arquivo verificado com o leitor do SolanoMusic. Contém a partitura da seleção atual, sem gravação. Para preservar o MP3, use Salvar.</p><p>" +
        report.result.parts +
        " partes · " +
        report.result.measures +
        " compassos</p>" +
        [...report.losses, ...report.warnings]
          .map((a) => "<p>" + esc(a) + "</p>")
          .join(""),
    );
  } catch (e) {
    modal(
      "Revise a seleção",
      "<p>" +
        esc(e.message) +
        "</p><p>Confira as vozes ou tente exportar uma parte individual.</p>",
    );
  }
}

// Only the project crosses the frame boundary. Never send the source recording.
if (window.parent !== window) {
  const target = location.protocol === "file:" ? "*" : location.origin;
  const send = (data) => parent.postMessage(data, target);
  window.addEventListener("message", async (event) => {
    if (event.source !== parent || event.origin !== (location.protocol === "file:" ? "null" : location.origin) ||
        event.data?.type !== "studio.convert") return;
    if (!confirm("Enviar a grade ou parte visível e sair do Studio? O áudio e as demais partes não serão enviados. Para guardá-los, cancele e use Salvar.")) return;
    try {
      const bytes = midi(true);
      await Solano.convert(bytes, title);
      send({ type: "studio.score", bytes: bytes.slice().buffer });
    } catch {
      send({ type: "studio.error" });
    }
  });
  send({ type: "studio.ready" });
}
