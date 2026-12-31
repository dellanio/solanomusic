import {z} from "zod";
import {DriveChangedError, type DriveClient, type DriveFolder} from "./index";
import type {Remote} from "../cloud/client";
import {identifier} from "../../core/model";

const natural = z.number().int().nonnegative();
const receipt = z.object({
  id: identifier, version:z.string(), scoreId:identifier, revision:natural, requestId:identifier,
});
const queue = z.object({
  enabled:z.boolean(),
  folder:z.object({id:identifier,name:z.string()}).nullable(),
  rows:z.array(z.object({
    id:identifier, revision:natural, request:identifier, copy:identifier, conflict:z.boolean(),
    category:z.enum(["scores","arrangements","exercises"]).optional(),
    last:receipt.optional(), time:natural.optional(),
  })),
});
type Queue = z.infer<typeof queue>;
type StoragePort = Pick<Storage,"getItem"|"setItem"|"removeItem">;
const empty=():Queue=>({enabled:false,folder:null,rows:[]});

// O diário contém referências a revisões confirmadas, nunca tokens ou partituras.
// O rascunho offline continua no IndexedDB até a confirmação pela conta.
export class AutoDrive {
  private key:string;
  private state=empty();
  private storage:StoragePort|undefined;
  private generation=0;
  private listeners=new Set<()=>void>();
  private timer?:ReturnType<typeof setTimeout>;
  private active="";
  private running:Promise<void>|undefined;
  private errors=new Map<string,string>();
  private controller=new AbortController();
  private stopped=false;
  private storageError=false;
  constructor(owner:string, private trusted:boolean,
    private drive:Pick<DriveClient,"connected"|"folder"|"autosave"> & {autoExports?:boolean},
    private read:(id:string)=>Promise<Remote>, storage?:StoragePort) {
    this.key="solano:drive:auto:1:"+encodeURIComponent(owner);
    if (trusted) {
      try {
        this.storage=storage??globalThis.localStorage;
        this.reload();
      } catch { this.storageError=true; }
      globalThis.addEventListener?.("storage",this.changed);
    }
    globalThis.addEventListener?.("online",this.resume);
    globalThis.addEventListener?.("offline",this.emit);
  }
  get enabled(){return this.state.enabled;}
  get folder(){return this.state.folder;}
  get pending(){return this.state.rows.filter(row=>row.revision>0).length;}
  get warning(){return this.storageError?"Fila local indisponível. Confira o armazenamento deste navegador.":"";}
  snapshot=()=>this.generation;
  subscribe=(cb:()=>void)=>{this.listeners.add(cb);return ()=>{this.listeners.delete(cb);};};
  private emit=()=>{this.generation++;this.listeners.forEach(cb=>cb());};
  private reload(){
    if (!this.storage) {this.storageError=this.trusted;return;}
    try {
      const raw=this.storage.getItem(this.key);
      this.state=raw===null?empty():queue.parse(JSON.parse(raw));
      this.drive.autoExports=this.state.enabled;
      this.storageError=false;
    } catch {this.storageError=true;this.emit();}
  }
  private changed=(e:StorageEvent)=>{
    if(e.key!==this.key && e.key!==null) return;
    const folder=this.folder?.id;
    this.reload();
    if(!this.enabled || folder!==this.folder?.id) this.abort();
    this.resume();
  };
  private save(){
    this.drive.autoExports=this.state.enabled;
    if(this.trusted && !this.storage){this.storageError=true;this.emit();return;}
    try {
      this.storage?.setItem(this.key,JSON.stringify(this.state));
      this.storageError=false;
    } catch {this.storageError=true;}
    this.emit();
  }
  private abort(){
    clearTimeout(this.timer);
    this.controller.abort();
    this.controller=new AbortController();
  }
  enable(folder:DriveFolder|null=this.drive.folder){
    this.reload();
    if(this.stopped||!this.drive.connected||this.storageError) {this.emit();return;}
    if(this.enabled && this.folder?.id!==folder?.id) this.abort();
    this.state.enabled=true;
    this.state.folder=folder;
    this.save();
    this.resume();
  }
  disable(){
    this.abort();
    this.reload();
    this.state.enabled=false;
    this.save();
  }
  dispose(erase=false){
    this.stopped=true;
    this.abort();
    this.listeners.clear();
    globalThis.removeEventListener?.("online",this.resume);
    globalThis.removeEventListener?.("offline",this.emit);
    globalThis.removeEventListener?.("storage",this.changed);
    if(erase) (this.storage??globalThis.localStorage)?.removeItem(this.key);
  }
  private row(id:string){return this.state.rows.find(r=>r.id===id);}
  status(id:string){
    const r=this.row(id);
    const phase=!this.enabled?"off":r?.conflict?"conflict":this.storageError?"error":
      globalThis.navigator?.onLine===false?"offline":!this.drive.connected?"connect":
      this.active===id?"saving":this.errors.has(id)?"error":r?.revision?"pending":r?.last?"saved":"idle";
    return {phase,time:r?.time,revision:r?.last?.revision,detail:this.warning||this.errors.get(id)} as const;
  }
  enqueue(id:string,revision:number){
    this.reload();
    if(!this.enabled||this.stopped||this.storageError||!Number.isSafeInteger(revision)||revision<1) return;
    const r=this.row(id);
    if (revision<=Math.max(r?.last?.revision??0,r?.revision??0)) return;
    if(r) {r.revision=revision;r.request=crypto.randomUUID();}
    else this.state.rows.push({id,revision,request:crypto.randomUUID(),copy:"original",conflict:false});
    this.errors.delete(id);
    this.save();
    this.resume();
  }
  newCopy(id:string){
    this.reload();
    const r=this.row(id);
    if(!r?.conflict || !this.enabled) return;
    r.copy=crypto.randomUUID();
    r.request=crypto.randomUUID();
    delete r.last;
    delete r.time;
    r.conflict=false;
    this.save();
    this.resume();
  }
  resume=()=>{
    this.emit();
    clearTimeout(this.timer);
    if(!this.stopped && this.enabled && this.pending)
      this.timer=setTimeout(()=>void this.flush(),1200);
  };
  flush=():Promise<void>=>{
    clearTimeout(this.timer);
    if(this.running) return this.running;
    const signal=this.controller.signal;
    const run=async()=>{
      this.reload();
      if(this.stopped || signal.aborted || !this.enabled || !this.drive.connected ||
        this.storageError || globalThis.navigator?.onLine===false) {this.emit();return;}
      for(const {id} of this.state.rows.filter(r=>r.revision && !r.conflict)){
        if(signal.aborted || !this.drive.connected) break;
        let sentRequest:string|undefined;
        const send=async()=>{
          this.reload();
          const initial=this.row(id);
          if(!this.enabled || !initial?.revision || initial.conflict || signal.aborted || this.storageError) return;
          const r={...initial};
          const target=this.folder;
          sentRequest=r.request;
          this.active=id;
          this.errors.delete(id);
          this.emit();
          const remote=await this.read(id);
          this.reload();
          if(signal.aborted || !this.enabled || this.row(id)?.request!==sentRequest ||
            target?.id!==this.folder?.id || this.storageError) return;
          if(remote.project.score.id!==id || remote.revision!==r.revision) throw new DriveChangedError();
          const p=remote.project;
          const category=r.category??(p.layouts.blocks?"exercises":p.score.parts.length>1?"arrangements":"scores");
          const result=await this.drive.autosave(p,r.revision,r.request,
            r.last && {...r.last,name:""},category,signal,r.copy,this.trusted,target);
          if(signal.aborted) return;
          if(result.scoreId!==id || result.revision!==r.revision) throw new DriveChangedError();
          this.reload();
          const current=this.row(id);
          if(!current || current.copy!==r.copy || !this.enabled) return;
          current.last=receipt.parse(result);
          current.category=category;
          current.time=Date.now();
          if(current.request===r.request) current.revision=0;
          this.save();
        };
        try {
          const locks=globalThis.navigator?.locks;
          if(locks) await locks.request(this.key+":"+id,{signal},send);
          else await send();
        } catch(e){
          if(signal.aborted) break;
          this.reload();
          const row=this.row(id);
          if(row?.request!==sentRequest) continue;
          if(e instanceof DriveChangedError && row?.revision) {row.conflict=true;this.save();}
          else this.errors.set(id,e instanceof Error?e.message:"Falha ao enviar a partitura.");
        } finally {this.active="";this.emit();}
      }
    };
    this.running=run().finally(()=>{
      this.running=undefined;
      if(!this.stopped && this.enabled && this.drive.connected && !this.storageError &&
        globalThis.navigator?.onLine!==false && this.state.rows.some(r=>r.revision&&!r.conflict&&!this.errors.has(r.id))) this.resume();
    });
    return this.running;
  };
}
