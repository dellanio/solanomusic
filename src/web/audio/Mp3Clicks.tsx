import type { Mp3Clicks } from "../../core/play/mix";

type Props = { value: Mp3Clicks; onChange: (next: Mp3Clicks) => void };

export function Mp3ClickOptions({ value, onChange }: Props) {
  return <>
    <label className="flag">
      <input type="checkbox" checked={!!value.countIn}
        onChange={e => onChange({ ...value, countIn: e.target.checked })}/>
      Contagem inicial no MP3
    </label>
    <label className="flag">
      <input type="checkbox" checked={!!value.metronome}
        onChange={e => onChange({ ...value, metronome: e.target.checked })}/>
      Metrônomo no MP3
    </label>
    <p>O guia de cifras e a velocidade de estudo valem só para o ensaio.</p>
  </>;
}
