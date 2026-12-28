import { ArrowDown, ArrowUp, Minus, Plus } from "lucide-react";
import { pitchFromStep, spellPitch } from "../engrave";
import "./pitch.css";

const letters = "cdefgab";
const labels = ["Dó","Ré","Mi","Fá","Sol","Lá","Si"];

function spelled(pitch: number, key: string) {
  const [name, octave] = spellPitch(pitch, key).key.split("/");
  const letter = letters.indexOf(name![0]!);
  const accidental = name!.slice(1).replaceAll("#","♯").replaceAll("b","♭");
  return {
    label: labels[letter]! + accidental + octave,
    step: Number(octave) * 7 + letter,
    octave: Number(octave),
  };
}

export function degree(pitch: number, key: string, delta: number) {
  const from = spelled(pitch, key);
  return pitchFromStep(from.step + delta, key);
}

export function PitchPreview({pitch, setPitch, tonal, concertKey, offset, byDegree}: {
  pitch: number;
  setPitch: (value: number) => void;
  tonal: string;
  concertKey: string;
  offset: number;
  byDegree: boolean;
}) {
  const min = Math.max(0, offset);
  const max = Math.min(127, 127 + offset);
  const here = spelled(pitch, tonal);
  const fits = (n: number) => n >= min && n <= max;
  const lower = degree(pitch, tonal, -1);
  const higher = degree(pitch, tonal, 1);
  return <div className="pitch-preview" tabIndex={0} autoFocus
    onKeyDown={event=>{
      if (event.target instanceof HTMLInputElement) return;
      if (event.key==="Enter" && event.target===event.currentTarget) {
        event.preventDefault();
        event.currentTarget.closest("form")?.requestSubmit();
      }
      if (!["ArrowUp","ArrowDown"].includes(event.key) || event.ctrlKey || event.altKey || event.metaKey) return;
      event.preventDefault();
      const step = event.key==="ArrowUp" ? 1 : -1;
      const value = byDegree!==event.shiftKey ? degree(pitch,tonal,step) : pitch+12*step;
      if(fits(value)) setPitch(value);
    }}>
    <div aria-live="polite" aria-atomic="true" className="pitch-label">
      <strong>{here.label}</strong>
      {offset!==0 && <span>Escrita · Som real {spelled(pitch-offset,concertKey).label}</span>}
    </div>
    <div className="pitch-steps">
      <button type="button" aria-label="Descer oitava" title="Descer oitava" disabled={!fits(pitch-12)} onClick={()=>setPitch(pitch-12)}>
        <ArrowDown size={17}/>8ª
      </button>
      <button type="button" aria-label="Descer um grau" title="Descer um grau" disabled={!fits(lower)} onClick={()=>setPitch(lower)}>
        <Minus size={16}/>Grau
      </button>
      <button type="button" aria-label="Subir um grau" title="Subir um grau" disabled={!fits(higher)} onClick={()=>setPitch(higher)}>
        <Plus size={16}/>Grau
      </button>
      <button type="button" aria-label="Subir oitava" title="Subir oitava" disabled={!fits(pitch+12)} onClick={()=>setPitch(pitch+12)}>
        <ArrowUp size={17}/>8ª
      </button>
    </div>
    <div className="pitch-letters" role="group" aria-label="Notas na armadura atual">
      {labels.map((label,i)=>{
        const value = pitchFromStep(here.octave*7+i,tonal);
        return <button key={label} type="button" aria-pressed={pitch===value}
          title={spelled(value,tonal).label} disabled={!fits(value)} onClick={()=>setPitch(value)}>{label}</button>;
      })}
    </div>
    <label>Semitons
      <input aria-label="Altura" type="range" min={min} max={max} value={pitch}
        aria-valuetext={here.label} onChange={event=>setPitch(event.currentTarget.valueAsNumber)}/>
    </label>
    <p>↑ e ↓ mudam {byDegree?"um grau":"a oitava"}. Com Shift, mudam {byDegree?"a oitava":"um grau"}. Enter confirma e Esc cancela.</p>
  </div>;
}
