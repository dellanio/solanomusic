import { useMemo, useState } from "react";
import { Archive, AudioLines, Cloud, Download, FileCode2, FileMusic, FileText, ListMusic, Printer } from "lucide-react";
import { exercises, isolateExercise } from "../../core/exercises";
import type { Project } from "../../core/archive";
import { selectedMp3Clicks, type Mix, type Mp3Clicks } from "../../core/play/mix";
import { Mp3ClickOptions } from "../audio/Mp3Clicks";
import { countInSeconds } from "../../core/play/study";
import { audioTracks } from "../../workers/audio/tracks";
import { playbackWarnings } from "../../core/play/indications";
import { timing } from "../../core/play/timeline";
import { midiNotice } from "../../core/play/midi";
import { clock, tailSeconds } from "../../core/play/plan";
import { layoutFor, proofPlan } from "../../layout/part";
import { freezeExport, type Artifact, type Frozen, type Format, type OutputOptions } from "../../workers/export/frozen";
import type { Account } from "../cloud/session";
import { preloadDrive } from "../drive";
import { DriveDestination } from "../drive/Destination";
import { instrumentFor } from "../music";
import { ScoreSheet } from "../ScoreSheet";
import { downloadFile } from "./deliver";
import type { Delivery, Destination } from "./useDelivery";
import type { ProofIssue, ProofView } from "./checkProof";
import { ProofWarnings,useProofWarnings } from "./ProofWarnings";
import { ConferirArquivo } from "./ConferirArquivo";
import "./export.css";

type Props={
  p:Project;
  nativeProject?:Project;
  partId:string|undefined;
  mix:Mix;
  account:Account|null;
  confirmed:number|undefined;
  delivery:Delivery;
  close:()=>void;
  drive:()=>void;
  print:()=>void;
  layout:()=>void;
  revisit:ProofView|null;
  reveal:(issue:ProofIssue,view:ProofView)=>void;
};

const sizes=new Intl.NumberFormat("pt-BR",{maximumFractionDigits:1});
const readable=(bytes:number)=>bytes<1000000?sizes.format(Math.ceil(bytes/1000))+" kB":sizes.format(bytes/1e6)+" MB";
const labels={solano:".solano",midi:"MIDI",mp3:"MP3",pdf:"PDF",musicxml:"MusicXML",mxl:"MXL"};
const icons={solano:FileMusic,midi:ListMusic,mp3:AudioLines,pdf:FileText,musicxml:FileCode2,mxl:Archive};
const noop=()=>{};

function Receipt({delivery}:{delivery:Delivery}) {
  const item=delivery.status;
  if (!item) return null;
  const {file,task}=item;
  const retry=!item.busy && (item.error || item.stage==="Pronto para enviar");
  return <section className="receipt" aria-label="Última exportação">
    <strong role="status">{item.stage} · r{task.frozen.revision}</strong>
    <small>{file?file.name+" · "+readable(file.bytes.length):task.frozen.project.score.title+" · "+labels[task.frozen.options.format]}</small>
    {task.destination==="drive" && <small className="drive-receipt">Destino desta entrega · <bdi>{task.folder?.name ?? (task.autoExports ? "SolanoMusic / Exportações" : "Meu Drive")}</bdi></small>}
    {item.error && <p role="alert">{item.error}</p>}
    {file && file.warnings.length>0 && <details><summary>Avisos da exportação ({file.warnings.length})</summary>
      <ul>{file.warnings.map((warning,i)=><li key={i}>{warning}</li>)}</ul>
    </details>}
    <div className="pair">
      {file && <button type="button" className="outline" onClick={()=>downloadFile(file)}>Baixar a mesma revisão</button>}
      {retry && <button type="button" className="primary" onClick={()=>delivery.again()}>
        {file?"Conectar e enviar ao Drive":"Repetir esta revisão"}</button>}
      {retry && !file && task.remote && <button type="button" className="outline"
        onClick={()=>delivery.again(true)}>Gerar neste aparelho</button>}
      {!item.sending && <button type="button" onClick={delivery.cancel}>{item.busy?"Cancelar exportação":"Dispensar"}</button>}
    </div>
  </section>;
}

export function ExportPanel({p:full,nativeProject=full,partId:initial,mix,account,confirmed,delivery,close,drive,print,layout,reveal,revisit}:Props) {
  const [exercise,setExercise]=useState(()=>revisit?.block?exercises(full).findIndex(e=>e.block.id===revisit.block):-1);
  const blocks=useMemo(()=>exercises(full),[full]);
  const p=useMemo(()=>exercise<0?full:isolateExercise(full,exercise),[full,exercise]);
  const [part,setPart]=useState(()=>revisit && (!revisit.part||full.score.parts.some(t=>t.id===revisit.part))?revisit.part:initial??"");
  const partId=part||undefined;
  const [showProof,setShowProof]=useState(Boolean(revisit));
  const [scope,setScope]=useState<"full"|"current">("full");
  const [destination,setDestination]=useState<Destination>("download");
  const [remote,setRemote]=useState(()=>Boolean(confirmed && navigator.onLine));
  const [allow,setAllow]=useState(false);
  const [mp3Clicks,setMp3Clicks]=useState<Mp3Clicks>({});
  const [linear,setLinear]=useState(false);
  const [clip,setClip]=useState(false);
  const [start,setStart]=useState(1);
  const bars=p.score.parts[0]!.measures.length;
  const [end,setEnd]=useState(bars);
  const [error,setError]=useState("");
  const revision=confirmed??p.score.revision;
  const active=p.score.parts.find(item=>item.id===part)??p.score.parts[0]!;
  const setting=layoutFor(p,partId);
  const pages=useMemo(()=>proofPlan(p,partId),[p,partId]);
  const report=useProofWarnings({project:p,pages,partId,
    isolated:exercise>=0,visible:showProof});
  // As partes retiradas da obra não acompanham um pedido de outra revisão.
  const currentMix = useMemo((): Mix => {
    const result: Mix = Object.create(null);
    for (const item of p.score.parts) {
      if (Object.hasOwn(mix,item.id)) result[item.id] = mix[item.id]!;
    }
    return result;
  }, [p,mix]);
  const {estimate, warnings, chosen, issues, changes} = useMemo(() => {
    try {
      const {bars:route,tempos,ticks} = timing(p,clip?start-1:0,linear,clip?end-1:undefined);
      const seconds = clock(tempos)(ticks) + (mp3Clicks.countIn ? countInSeconds(route[0]!) : 0);
      const report = audioTracks(p, {mix:currentMix,scope,parts:part?[part]:[]}, route);
      const chosen = report.heard;
      return {
        estimate: "cerca de " + readable((seconds + tailSeconds) * 24000), chosen,
        changes: report.warnings, issues: report.issues,
        warnings: chosen.length ? playbackWarnings(p,route,chosen.map(t=>t.partId)) : [],
      };
    } catch (err) {
      return {estimate:"Revise a mistura e o trecho",chosen:[],changes:[],warnings:[],
        issues:[err instanceof Error ? err.message : "Confira a ordem de execução."]};
    }
  },[p,clip,start,end,linear,currentMix,scope,part,mp3Clicks.countIn]);
  // A autorização vale só para a prévia desta revisão, percurso, trecho e parte.
  // Volume, solos e cliques do MP3 não mudam os canais do MIDI.
  const midi=useMemo(()=>{
    try {
      const notice=midiNotice(p,{linear,parts:part?[part]:[],
        ...(clip?{startMeasure:start-1,endMeasure:end-1}:{})});
      return {notice,error:""};
    } catch (err) {
      return {notice:"",error:err instanceof Error?err.message:"Confira o trecho do MIDI."};
    }
  },[p,revision,linear,part,clip,start,end]);
  const [acceptedMidi,setAcceptedMidi]=useState<typeof midi>();
  const midiGroups=Boolean(midi.notice) && acceptedMidi===midi;
  const toDrive=destination==="drive";
  const [choosing,setChoosing]=useState(false);
  const [folder,setFolder]=useState(account?.drive?.folder);
  const busy=choosing || Boolean(delivery.status?.busy);
  function blocked(format:Format,all:boolean) {
    if(choosing) return "Aguarde a confirmação da pasta no Drive.";
    if(busy) return "Aguarde a exportação em curso.";
    if(toDrive && !account?.drive) return "Conecte o Drive ou escolha Baixar.";
    if(format==="pdf" && !all && report.blocked) return "Confira os alertas da prova de impressão.";
    if(format==="mp3") {
      if(issues.length || !chosen.length) return issues[0] || "Confira as partes audíveis da mistura.";
      if(!allow) return "Aceite os timbres aproximados em Áudio e MIDI para preparar o MP3.";
    }
    if(format==="midi") {
      if(midi.error) return midi.error;
      if(midi.notice && !midiGroups) return "Confirme a separação em ZIP em Áudio e MIDI.";
    }
    return "";
  }
  function freeze(format:Format,allParts=false) {
    const audio=format==="midi"||format==="mp3";
    if (audio && clip && (!Number.isInteger(start)||!Number.isInteger(end)||start<1||end>bars||start>end))
      throw new Error("Escolha o primeiro e o último compasso do trecho.");
    if (format==="midi" && midi.error) throw new Error(midi.error);
    if (format==="midi" && midi.notice && !midiGroups) throw new Error("Confirme a separação em arquivos MIDI.");
    const options:OutputOptions={
      format,
      ...(partId && format!=="solano" && !allParts?{partId}:{}),
      ...(allParts?{allParts:true}:{}),
      ...(audio?{linear}:{}),
      ...(format==="midi" && midiGroups?{midiGroups:true}:{}),
      ...(audio && clip?{startMeasure:start-1,endMeasure:end-1}:{}),
      ...(format==="mp3"?{allowSubstitutes:allow,scope,...selectedMp3Clicks(mp3Clicks),
        ...(scope==="current"?{mix:currentMix}:{})}:{}),
    };
    return freezeExport(format==="solano"?nativeProject:p,options,revision);
  }
  function deliver(frozen:Frozen,prepared?:Artifact) {
    const processInAccount=Boolean(!prepared && confirmed && account && remote &&
      (exercise<0 || frozen.options.format==="solano"));
    close();
    void delivery.run({frozen,destination,remote:processInAccount},prepared);
  }
  function startExport(format:Format,allParts=false) {
    setError("");
    try {
      if (toDrive && format==="solano") {drive();return;}
      if (blocked(format,allParts)) return;
      deliver(freeze(format,allParts));
    } catch(e) {
      setError(e instanceof Error && e.name!=="ZodError"?e.message:"Confira as opções da exportação.");
    }
  }
  function action(format:Format,description:string,all=false) {
    const grouped=format==="midi" && Boolean(midi.notice);
    const label=all?"Partes em ZIP":grouped?"MIDI em ZIP":labels[format];
    const Icon=all||grouped?Archive:icons[format];
    const name=(toDrive?"Salvar no Drive, ":"Baixar ")+label+", "+description;
    return <button type="button" className="output-file" aria-label={name} title={name}
      disabled={Boolean(blocked(format,all))}
      onClick={()=>startExport(format,all)}>
      <Icon size={20} aria-hidden="true"/>
      <span><b>{label}</b>{" "}<small>{description}</small></span>
      {toDrive?<Cloud size={17}/>:<Download size={17}/>}
    </button>;
  }
  return <div className="export-panel">
    <div className="export-target">
      <strong>{confirmed?"Conta":"Neste aparelho"} · r{revision}</strong>
      <div role="group" aria-label="Destino">
        <button type="button" aria-pressed={!toDrive} onClick={()=>{setDestination("download");setError("");}}>Baixar</button>
        <button type="button" aria-pressed={toDrive} onClick={()=>{
          setDestination("drive");setError("");
          if (account?.drive && !account.drive.connected) void preloadDrive().catch(e=>setError(e.message));
        }}>Google Drive</button>
      </div>
    </div>
    {toDrive && (account?.drive ? <DriveDestination key={account.id} drive={account.drive} automaticExports={account.drive.autoExports}
      email={account.email} disabled={busy} onChoosing={setChoosing}
      onChange={()=>setFolder(account.drive?.folder)} /> :
      <button type="button" className="outline" onClick={drive}>Configurar Google Drive</button>)}
    {confirmed && account && exercise<0 && <label className="flag">
      <input type="checkbox" checked={remote} onChange={e=>setRemote(e.target.checked)}/>
      Processar na conta · revisão {confirmed}
    </label>}
    <Receipt delivery={delivery}/>
    {error && <p role="alert">{error}</p>}
    {blocks.length>1 && <>
      <label>Exercícios
        <select aria-label="Exercício da exportação" value={exercise} onChange={e=>{
          const next=Number(e.target.value);
          setExercise(next);setError("");setAllow(false);setClip(false);setStart(1);
          const selected=blocks[next];
          setEnd(selected?selected.end-selected.first:full.score.parts[0]!.measures.length);
        }}>
          <option value={-1}>Folha inteira · {blocks.length} exercícios</option>
          {blocks.map(({block},i)=><option key={block.id} value={i}>{i+1}. {block.title||"Exercício "+(i+1)}</option>)}
        </select>
      </label>
      {exercise>=0 && <p>Trecho gerado neste aparelho. Para imprimir só este exercício, use o PDF. O .solano guarda a folha inteira.</p>}
    </>}
    <label>Grade ou parte
      <select aria-label="Escopo da exportação" value={part} onChange={e=>{setPart(e.target.value);setError("");setAllow(false);}}>
        <option value="">Grade geral · {p.score.parts.length} {p.score.parts.length===1?"parte":"partes"}</option>
        {p.score.parts.map((item,i)=><option key={item.id} value={item.id}>{i+1}. {instrumentFor(p,item.id).name}</option>)}
      </select>
    </label>
    <ConferirArquivo formats={labels} many={p.score.parts.length>1} grouped={Boolean(midi.notice)} toDrive={toDrive}
      fingerprint={JSON.stringify([p.score.id,revision,p.score.revision,p.layouts.view,exercise,part,scope,
        destination,toDrive?[account?.id,folder?.id,folder?.name]:null,
        allow,mp3Clicks,linear,clip,start,end,midiGroups,currentMix])}
      blocked={blocked} freeze={freeze} deliver={deliver}/>
    <section aria-label="Impressão">
      <div className="output-heading"><h3>Impressão</h3>
        <button type="button" aria-expanded={showProof} onClick={()=>setShowProof(x=>!x)}>
          {showProof?"Ocultar prova":"Ver prova"}</button>
      </div>
      {setting.studyParts && <p>Grade de estudo · {setting.studyParts.length} de {p.score.parts.length} instrumentos no PDF da grade. O ZIP inclui todas as partes.</p>}
      <p>{setting.paper??"A4"} · {setting.landscape?"paisagem":"retrato"} · {setting.margin??15} mm · {p.layouts.view==="written"?"altura escrita":"som real"}
        {partId && " · tom "+(pages[0]?.[0]?.staves[0]?.measures[0]?.key??"C")}</p>
      {showProof && <ProofWarnings key={JSON.stringify([exercise,part])} issues={report.issues}
        full={full} offset={blocks[exercise]?.first??0} failed={report.failed}
        reveal={issue=>reveal(issue,{part,block:blocks[exercise]?.block.id})}/>}
      {showProof && <div ref={report.ref} className="export-preview" role="region" tabIndex={0} aria-label="Prova de impressão">
        <div inert className="proof-scale">
          <ScoreSheet project={p} pages={pages} partId={partId} active={active} printing={true}
            voice={0} cursor={null} selected={[]} onPick={noop} onStaff={noop} onTitle={noop} onInstrument={noop}/>
        </div>
      </div>}
      <div className="output-grid">
        {action("pdf",pages.length+(pages.length===1?" página":" páginas"))}
        {p.score.parts.length>1? action("pdf","Um PDF por parte",true): exercise>=0?null:
          <button className="output-file" type="button" onClick={print}>
            <Printer size={20}/><span>Imprimir{" "}<small>Vista atual</small></span></button>}
      </div>
      {p.score.parts.length>1 && exercise<0 && <button type="button" className="link-output"
        onClick={print}><Printer size={16}/>Imprimir a vista aberta no editor</button>}
    </section>
    <section aria-label="Gravação">
      <div className="output-heading"><h3>Áudio e MIDI</h3></div>
      <label>Mistura do MP3
        <select value={scope} onChange={e=>{setScope(e.target.value==="current"?"current":"full");setAllow(false);setError("");}}>
          <option value="full">Completa · ignorar solos e silêncios</option>
          <option value="current">Atual · usar a mixagem do ensaio</option>
        </select>
      </label>
      {warnings.length>0 && <details><summary>Interpretação do MP3 ({warnings.length})</summary>
        {warnings.map(text=><p key={text}>{text}</p>)}
      </details>}
      <div aria-live="polite">
        <p data-output="mix">{chosen.length?chosen.map(t=>t.name).join(", "):"Nenhuma parte audível."}</p>
        {issues.map((text,i)=><p role="alert" key={i}>{text}</p>)}
        {changes.map(text=><p className="helper" key={text}>{text}</p>)}
      </div>
      <details>
        <summary>{clip?"Compassos "+start+" a "+end:exercise>=0?"Exercício inteiro":"Obra inteira"} · {linear?"sem saltos":"com repetições"}</summary>
        <label className="flag"><input type="checkbox" checked={linear} onChange={e=>{setLinear(e.target.checked);setAllow(false);}}/>Ignorar repetições e saltos</label>
        <label className="flag"><input type="checkbox" checked={clip} onChange={e=>{setClip(e.target.checked);setAllow(false);}}/>Escolher trecho</label>
        {clip && <div className="output-grid">
          <label>Do compasso<input type="number" min={1} max={bars} value={start} onChange={e=>{setStart(+e.target.value);setAllow(false);}}/></label>
          <label>Até o compasso<input type="number" min={1} max={bars} value={end} onChange={e=>{setEnd(+e.target.value);setAllow(false);}}/></label>
        </div>}
      </details>
      <Mp3ClickOptions value={mp3Clicks} onChange={setMp3Clicks}/>
      <label className="flag"><input type="checkbox" checked={allow} onChange={e=>setAllow(e.target.checked)}/>
        Aceitar timbres de síntese aproximada no MP3</label>
      {midi.error && !issues.includes(midi.error) && <p role="alert">{midi.error}</p>}
      {midi.notice && <>
        <p id="midi-limit" role="status">{midi.notice}</p>
        <label className="flag">
          <input type="checkbox" aria-describedby="midi-limit" checked={midiGroups}
            onChange={e=>setAcceptedMidi(e.target.checked?midi:undefined)}/>
          Separar os conjuntos MIDI em ZIP
        </label>
      </>}
      <div className="output-grid">
        {action("midi","Tipo 1 · som real")}
        {action("mp3",estimate)}
      </div>
      <p>MP3 em estéreo · 44,1 kHz · 192 kbit/s</p>
    </section>
    <section aria-label="Arquivos editáveis">
      <div className="output-heading"><h3>Continuar editando</h3></div>
      <div className="output-grid">
        {action("musicxml","Versão 4.0")}
        {action("mxl","XML compactado")}
      </div>
      {p.layouts.breaks.length>1 && <p>Um XML ou MXL por exercício, reunidos em ZIP.</p>}
      {action("solano","Projeto completo com todas as partes")}
    </section>
    <button type="button" className="link-output" onClick={layout}>Ajustar papel e quebras da vista atual</button>
  </div>;
}
