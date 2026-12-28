import { useEffect, useMemo, useRef, useState } from "react";
import { probeChannel } from "../audio/probe";
import { muteReason, partsWithNotes } from "../../workers/audio/tracks";
import type { Project } from "../../core/archive";
import type { Mix } from "../playback";
import { RouteIssue } from "../../core/play/route";
import { studyBars } from "../../core/play/study";
import { playbackWarnings } from "../../core/play/indications";
import { staffs } from "../../core/model";
import { instrumentFor } from "../music";
import { soundFallback } from "../../core/instruments/profile";

export type Rehearsal = {
  mix: Mix;
  light: boolean;
  linear: boolean;
  speed: number;
  countIn: boolean;
  metronome: boolean;
  follow: boolean;
  guide: boolean;
  loop: boolean;
  range?: { from: number; to: number };
};
export const defaultRehearsal: Rehearsal = {
  mix: {}, light: false, linear: false, speed: 100, countIn: false, metronome: false,
  follow: true, guide: false, loop: false,
};

export function previewTone(midi:number) {
  const ctx=new AudioContext();
  const source=ctx.createOscillator();
  const amp=ctx.createGain();
  const now=ctx.currentTime;
  source.frequency.value=440*2**((midi-69)/12);
  amp.gain.setValueAtTime(0,now);
  amp.gain.linearRampToValueAtTime(0.12,now+0.012);
  amp.gain.exponentialRampToValueAtTime(0.001,now+0.35);
  source.connect(amp); amp.connect(ctx.destination);
  source.onended=()=>void ctx.close();
  source.start(now);
  source.stop(now+0.36);
}

export function readRehearsal(p: Project, data: FormData): Rehearsal {
  const mix: Mix = Object.create(null);
  p.score.parts.forEach((part, i) => {
    const id = String(data.get("sound-" + i) ?? "");
    if (id && !p.instruments.some(item => item.id === id && item.sound !== "none"))
      throw new Error("Escolha um timbre disponível na faixa " + (i + 1) + ".");
    mix[part.id] = {
      solo: data.has("solo-" + i), mute: data.has("mute-" + i),
      volume: Number(data.get("level-" + i) ?? 100) / 100, pan: Number(data.get("pan-" + i)) / 100,
      ...(id ? { instrument: id } : {}),
    };
  });
  const speed = Number(data.get("speed") ?? 100);
  if (!Number.isFinite(speed) || speed < 25 || speed > 200)
    throw new Error("Escolha uma velocidade de estudo entre 25% e 200%.");
  const settings: Rehearsal = {
    mix, speed, light: data.has("light"), linear: data.has("linear"),
    countIn: data.has("countIn"), metronome: data.has("metronome"), follow: data.has("follow"),
    guide: data.has("guide"), loop: data.has("range") && data.has("loop"),
  };
  if (data.has("range")) {
    const from = Number(data.get("from")) - 1;
    const to = Number(data.get("to")) - 1;
    if (!Number.isInteger(from) || !Number.isInteger(to) || from < 0 || to < from ||
        to >= p.score.parts[0]!.measures.length)
      throw new Error("Revise os compassos inicial e final do trecho A–B.");
    settings.range = { from, to };
  }
  return settings;
}

type Props = {
  p: Project;
  volume: number;
  settings: Rehearsal;
  current?: number;
  selection?: string[];
  onJump?: (index: number) => void;
  onIsolate?: () => void;
};

export function Mixer({ p, volume, settings, current = 0, selection = [], onJump, onIsolate }: Props) {
  const [mix, setMix] = useState(settings.mix);
  const [light, setLight] = useState(settings.light);
  const [test, setTest] = useState<{ partId: string; message: string }>();
  const cancel = useRef<(() => void) | undefined>(undefined);
  useEffect(() => () => cancel.current?.(), []);
  const strip = (id: string): Mix[string] => (Object.hasOwn(mix, id) && mix[id]) || {};
  const solo = p.score.parts.some(part => strip(part.id).solo);
  function stopProbe() {
    cancel.current?.();
    cancel.current = undefined;
    setTest(undefined);
  }
  function change(id: string, patch: Mix[string]) {
    stopProbe();
    const item = { ...strip(id), ...patch };
    if (!item.instrument) delete item.instrument;
    setMix({ ...mix, [id]: item });
  }
  function clear() {
    stopProbe();
    const next: Mix = Object.create(null);
    for (const part of p.score.parts) next[part.id] = { ...strip(part.id), solo: false, mute: false };
    setMix(next);
  }
  function tryChannel(part: Project["score"]["parts"][number]) {
    stopProbe();
    const report = (message: string) => {
      cancel.current = undefined;
      setTest({ partId: part.id, message });
    };
    try {
      const active = probeChannel(p, part, strip(part.id), master / 100, light, () => onIsolate?.(), report);
      cancel.current = active.cancel;
      setTest({ partId: part.id, message: "Teste isolado. " + active.feedback + "." });
    } catch (error) {
      report(error instanceof Error && !(error instanceof DOMException)
        ? error.message : "Ative o áudio e confira o dispositivo de saída.");
    }
  }
  const [master, setMaster] = useState(Math.round(volume * 100));
  const total = p.score.parts[0]!.measures.length;
  const [linear, setLinear] = useState(settings.linear);
  const [range, setRange] = useState(!!settings.range);
  const [from, setFrom] = useState(String((settings.range?.from ?? current) + 1));
  const [to, setTo] = useState(String((settings.range?.to ?? total - 1) + 1));
  const numbers = useMemo(() => {
    let last = 0;
    return p.score.parts[0]!.measures.map(m => last = m.startNumber ?? last + 1);
  }, [p]);
  const { route, warnings, issue, jumps, active } = useMemo(() => {
    try {
      const order = studyBars(p, {
        linear, startMeasure: range ? Number(from) - 1 : current,
        ...(range ? { endMeasure: Number(to) - 1 } : {}),
      });
      const jumps = order.flatMap((bar, i) => {
        const next = order[i + 1];
        if (!next || next.index === bar.index + 1) return [];
        return [{ step: i + 1, from: bar.index, to: next.index }];
      });
      return { route: order.map(bar => numbers[bar.index]).join(" → "), warnings: playbackWarnings(p, order),
        issue: undefined, jumps, active: partsWithNotes(p, order) };
    } catch (err) {
      return { route: err instanceof Error ? err.message : "Confira as repetições.", warnings: [], jumps: [],
        issue: err instanceof RouteIssue ? err : undefined, active: undefined };
    }
  }, [p, current, range, linear, from, to, numbers]);

  function applySelection() {
    const ids = new Set(selection);
    let first = total;
    let last = -1;
    for (const staff of staffs(p.score)) staff.measures.forEach((m, i) => {
      if (m.voices.some(v => v.events.some(event => ids.has(event.id)))) {
        first = Math.min(first, i);
        last = Math.max(last, i);
      }
    });
    setRange(true);
    setFrom(String((last < 0 ? current : first) + 1));
    setTo(String((last < 0 ? current : last) + 1));
  }

  return <>
    <label>Volume geral · {master}%
      <input type="range" name="value" min="0" max="100" value={master} onChange={e=>{stopProbe();setMaster(+e.target.value);}}/>
    </label>
    <div className="ensemble-actions">
      <label className="flag"><input type="checkbox" name="light" checked={light} onChange={e=>{stopProbe();setLight(e.target.checked);}}/>Modo leve</label>
      <label className="flag"><input type="checkbox" name="linear" checked={linear}
        onChange={e => setLinear(e.target.checked)}/>Tocar sem saltos</label>
    </div>
    {issue && <div role="alert">
      <p>Compasso {numbers[issue.index] ?? issue.index + 1} · {issue.reason}</p>
      <p>Revise o destino ou marque “Tocar sem saltos” para o ensaio linear.</p>
      {onJump && numbers[issue.index] !== undefined && <button type="button" className="outline"
        onClick={() => onJump(issue.index)}>Ir ao compasso {numbers[issue.index]}</button>}
    </div>}
    {warnings.length > 0 && <div role="status">
      {warnings.map(warning => <p key={warning}>{warning}</p>)}
    </div>}
    <details>
      <summary>Ordem de execução e velocidade</summary>
      {!issue && <p className="route" aria-live="polite">{route}</p>}
      {jumps.length > 0 && <details>
        <summary>Saltos da sequência ({jumps.length})</summary>
        <ol>{jumps.slice(0, 64).map(jump => <li key={jump.step}>
          Passo {jump.step} · compasso {numbers[jump.from]} → {numbers[jump.to]}
        </li>)}</ol>
        {jumps.length > 64 && <p>Os demais saltos aparecem na ordem completa acima.</p>}
      </details>}
      <label>Velocidade de estudo (%)<input type="number" min={25} max={200} step={1}
        name="speed" defaultValue={settings.speed} required/></label>
      <div className="ensemble-actions">
        <label className="flag"><input type="checkbox" name="range" checked={range}
          onChange={e => setRange(e.target.checked)}/>Trecho A–B</label>
        <button type="button" className="outline" onClick={applySelection}>
          {selection.length ? "Usar seleção" : "Usar compasso atual"}
        </button>
      </div>
      {range && <>
        <div className="form-grid">
          <label>Compasso inicial (A)<input type="number" name="from" min={1} max={total}
            value={from} onChange={e => setFrom(e.target.value)} required/></label>
          <label>Compasso final (B)<input type="number" name="to" min={1} max={total}
            value={to} onChange={e => setTo(e.target.value)} required/></label>
        </div>
        <label className="flag"><input type="checkbox" name="loop" defaultChecked={settings.loop}/>
          Repetir o trecho até parar</label>
        <p className="helper">Inclui os dois compassos. Não acrescenta ritornelos à partitura.</p>
      </>}
      <div className="ensemble-actions">
        <label className="flag"><input type="checkbox" name="countIn" defaultChecked={settings.countIn}/>Contagem inicial</label>
        <label className="flag"><input type="checkbox" name="metronome" defaultChecked={settings.metronome}/>Metrônomo</label>
        <label className="flag"><input type="checkbox" name="follow" defaultChecked={settings.follow}/>Seguir cursor</label>
        <label className="flag"><input type="checkbox" name="guide" defaultChecked={settings.guide}/>Guia de cifras</label>
      </div>
      <p className="helper">A contagem usa um compasso. O metrônomo segue o andamento local.
        Escolha esses cliques em Exportar para incluí-los no MP3. A velocidade e o guia de cifras valem só para o ensaio.</p>
    </details>
    <p className="helper">Testar isola a faixa e pausa a grade. O teste ignora solos e silêncios.
      A mistura completa do MP3 usa os timbres originais.</p>
    {light && <p className="helper">O modo leve usa som guia local, com até 24 notas simultâneas.
      Essa redução vale só para o ensaio.</p>}
    {p.score.parts.map((part,i)=>{
      const inst = instrumentFor(p,part.id);
      const channel = strip(part.id);
      const selected = channel.instrument ? p.instruments.find(item=>item.id===channel.instrument) : inst;
      const missing = !selected || selected.sound === "none";
      const reason = muteReason(channel,solo);
      const rests = active && !active.has(part.id);
      const status = test?.partId === part.id ? test.message : "";
      return <fieldset className="channel" key={part.id}>
        <legend>{i+1}. {inst.name}</legend>
        <span className="helper">
          {!selected ? "O timbre escolhido saiu da obra. Selecione outro."
            : selected.sound === "none" ? "Perfil apenas para notação."
            : (selected.id !== inst.id ? "Substituto · " + selected.name + ". " : "") + soundFallback(selected) + "."}
          {rests && " Só pausas neste trecho."}
          {!rests && missing && selected && !status && (light ? " Guia leve ativado." : " Escolha um substituto ou use o modo leve.")}
          {reason && " Faixa " + reason + "."}
          {channel.volume === 0 && " O teste usa 35% sem mudar o volume da faixa."}
        </span>
        <div className="ensemble-actions">
          <label className="flag"><input type="checkbox" aria-label={"Solo "+(i+1)} name={"solo-"+i}
            checked={!!channel.solo} onChange={e=>change(part.id,{solo:e.target.checked})}/>Solo</label>
          <label className="flag"><input type="checkbox" aria-label={"Silenciar "+(i+1)} name={"mute-"+i}
            checked={!!channel.mute} onChange={e=>change(part.id,{mute:e.target.checked})}/>Silenciar</label>
          <button type="button" className="outline" onClick={()=>tryChannel(part)}>Testar</button>
          {status && cancel.current && <button type="button" className="outline" onClick={stopProbe}>Parar teste</button>}
        </div>
        {status && <p role="status">{status}</p>}
        <div className="form-grid">
          <label>Volume<input name={"level-"+i} type="range" min={0} max={100}
            value={Math.round((channel.volume??1)*100)} onChange={e=>change(part.id,{volume:+e.target.value/100})}/></label>
          <label>Panorama<input name={"pan-"+i} type="range" min={-100} max={100}
            value={Math.round((channel.pan??0)*100)} onChange={e=>change(part.id,{pan:+e.target.value/100})}/></label>
        </div>
        <label>Timbre de ensaio
          <select name={"sound-"+i} value={channel.instrument??""}
            onChange={e=>change(part.id,{instrument:e.target.value})}>
            <option value="">Do instrumento</option>
            {channel.instrument && missing && <option value={channel.instrument}>Timbre indisponível</option>}
            {p.instruments.filter(item=>item.sound!=="none").map(item=>
              <option key={item.id} value={item.id}>{item.name} · síntese</option>)}
          </select>
        </label>
      </fieldset>;
    })}
    <button type="button" className="outline" onClick={clear}>Limpar solos e silêncios</button>
  </>;
}
