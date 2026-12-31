import {expect, test, vi} from "vitest";
import {AutoDrive} from "../../../src/web/drive/autosave";
import {DriveChangedError} from "../../../src/web/drive";
import {createScore} from "../../../src/web/music";

function setup() {
  const project = createScore("Privado", "flute", 1);
  const id = project.score.id;
  const values = new Map<string,string>();
  const storage = {
    getItem: (k:string) => values.get(k) ?? null,
    setItem: (k:string,v:string) => { values.set(k,v); },
    removeItem: (k:string) => { values.delete(k); },
  };
  const autosave=vi.fn(async (_p:unknown,revision:number,requestId:string) =>
    ({id:"file",scoreId:id,revision,version:String(revision),name:"Privado",requestId}));
  const drive={connected:true,folder:null,autosave};
  const open=(user="u",trusted=true)=>new AutoDrive(user, trusted, drive,
    async () => ({project,revision:2,updated:1}),storage);
  return {open,values,drive,autosave,id};
}
test("SM-64 · adesão, agrupamento, confirmação e ausência de duplicação", async()=>{
  const {open,id,autosave}=setup();
  const q=open();
  q.enqueue(id,1);
  await q.flush();
  expect(autosave).not.toHaveBeenCalled();
  q.enable();
  q.enqueue(id,1); q.enqueue(id,2);
  await Promise.all([q.flush(),q.flush()]);
  expect(autosave).toHaveBeenCalledTimes(1);
  expect(autosave.mock.calls[0]![1]).toBe(2);
  expect(q.status(id).phase).toBe("saved");
  q.enqueue(id,2);
  await q.flush();
  expect(autosave).toHaveBeenCalledTimes(1);
  q.dispose();
});
test("SM-64 · falha, recarga, autorização e retomada da mesma operação por titular",async()=>{
  const {open,id,drive,autosave,values}=setup();
  const q=open(); q.enable(); q.enqueue(id,2);
  autosave.mockRejectedValueOnce(new Error("Drive indisponível"));
  await q.flush();
  expect(q.status(id).phase).toBe("error");
  q.dispose();
  expect([...values.values()].join("")).not.toContain("Privado");
  expect(open("b").enabled).toBe(false);
  drive.connected=false;
  const r=open(); await r.flush();
  expect(r.status(id).phase).toBe("connect");
  drive.connected=true; await r.flush();
  expect(autosave.mock.calls[0]![2]).toEqual(autosave.mock.calls[1]![2]);
  expect(r.status(id).phase).toBe("saved");
  r.dispose();
});
test("SM-64 · conflito exige cópia explícita e aparelho compartilhado não persiste",async()=>{
  const {open,id,autosave,values}=setup();
  const q=open("u",false); q.enable(); q.enqueue(id,2);
  autosave.mockRejectedValueOnce(new DriveChangedError());
  await q.flush(); await q.flush();
  expect(q.status(id).phase).toBe("conflict");
  expect(autosave).toHaveBeenCalledTimes(1);
  q.newCopy(id); await q.flush();
  expect(q.status(id).phase).toBe("saved");
  expect(values.size).toBe(0);
  q.dispose();
});

test("SM-64 · interrupção preserva a fila e sair aborta uma leitura em andamento", async()=>{
  const {open,id,drive,autosave}=setup();
  const q=open();
  q.enable(); q.enqueue(id,2);
  drive.connected=false;
  await q.flush();
  expect(q.status(id).phase).toBe("connect");
  drive.connected=true;
  const sent=q.flush();
  q.dispose();
  await sent;
  expect(autosave).not.toHaveBeenCalled();
  const next=open();
  await next.flush();
  expect(autosave).toHaveBeenCalledTimes(1);
  next.dispose(true);
  expect(open().enabled).toBe(false);
});

test("SM-64 · uma nova revisão durante a leitura substitui o pedido sem conflito falso", async()=>{
  const {id,drive,autosave}=setup();
  const project=createScore("Exercício","flute",1);
  project.score.id=id;
  const q=new AutoDrive("u",false,drive,async()=>({project,revision:2,updated:1}));
  q.enable(); q.enqueue(id,1);
  const old=q.flush();
  q.enqueue(id,2);
  await old;
  await q.flush();
  expect(autosave).toHaveBeenCalledTimes(1);
  expect(q.status(id).revision).toBe(2);
  q.dispose();
});

test("SM-64 · duas abas leem a confirmação anterior sem novo envio",async()=>{
  const {id,open,autosave}=setup();
  const a=open(), b=open();
  a.enable(); a.enqueue(id,2); b.enqueue(id,2);
  await a.flush(); await b.flush();
  expect(autosave).toHaveBeenCalledTimes(1);
  expect(b.status(id).phase).toBe("saved");
  a.disable();
  b.enqueue(id,3);
  expect(b.enabled).toBe(false);
  a.dispose(); b.dispose();
});
