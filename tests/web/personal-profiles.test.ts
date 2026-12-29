import { expect, test, vi } from "vitest";
import { parseProject } from "../../src/core/archive";
import { profile, type Instrument } from "../../src/core/instruments/profile";
import type { Owner } from "../../src/web/library/newScore";
import { DraftStore } from "../../src/web/drafts";
import { updatePlayers } from "../../src/web/ensemble/Players";
import { createScore } from "../../src/web/music";

type Store=Pick<Storage,"getItem"|"setItem"|"removeItem">;
type Api={
  readPersonalProfiles:(owner:Owner|undefined,store?:Store)=>Instrument[];
  savePersonalProfile:(owner:Owner|undefined,profile:Instrument,name:string,store?:Store)=>Instrument;
  removePersonalProfile:(owner:Owner|undefined,id:string,store?:Store)=>void;
};
const loaded=import.meta.glob<Api>("../../src/web/ensemble/personalProfiles.ts",{eager:true})
  ["../../src/web/ensemble/personalProfiles.ts"];
function api() {
  expect(loaded?.readPersonalProfiles).toBeTypeOf("function");
  return loaded!;
}
function memory() {
  const values=new Map<string,string>();
  const store:Store={
    getItem:key=>values.get(key)??null,
    setItem:(key,value)=>{values.set(key,value);},
    removeItem:key=>{values.delete(key);},
  };
  return {values,store};
}
const a={id:"aula-1",trusted:true}, b={id:"aula-2",trusted:true};

test("SM-36 · um perfil pessoal é independente da obra, do catálogo e das outras contas",()=>{
  const {readPersonalProfiles:read,savePersonalProfile:save,removePersonalProfile:remove}=api();
  const {values,store}=memory();
  const guitar=profile("guitar");
  const custom=save(a,guitar,"  Cordas da turma  ",store);
  expect(custom).toMatchObject({name:"Cordas da turma",strings:guitar.strings,frets:guitar.frets,writtenOffset:12});
  expect(custom.id).not.toBe(guitar.id);
  const expected=structuredClone(custom);
  custom.strings![0]=22;
  guitar.strings![0]=11;
  expect(read(a,store)).toEqual([expected]);
  expect(read(b,store)).toEqual([]);
  expect(read(null,store)).toEqual([]);
  expect(profile("guitar").strings![0]).toBe(64);
  const snapshot=Object.fromEntries(values);
  expect(()=>save(a,guitar,"Cordas da turma",store)).toThrow(/existe|outro nome/i);
  expect(Object.fromEntries(values)).toEqual(snapshot);
  save(null,profile("flute"),"Uso local",store);
  save(b,profile("clarinet"),"Ensaio",store);
  expect(values.size).toBe(3);
  expect(()=>remove(b,expected.id,store)).toThrow();
  remove(a,expected.id,store);
  expect(read(a,store)).toEqual([]);
  expect(read(b,store)[0]!.name).toBe("Ensaio");
  expect(read(null,store)[0]!.name).toBe("Uso local");
});

test("SM-36 · aparelho compartilhado ou contexto ausente não lê nem grava qualquer cadastro",()=>{
  const {readPersonalProfiles:read,savePersonalProfile:save,removePersonalProfile:remove}=api();
  const never=vi.fn(()=>{throw new Error("Tocou no armazenamento.");});
  const store:Store={getItem:never,setItem:never,removeItem:never};
  for (const owner of [{...a,trusted:false},undefined]) {
    expect(read(owner,store)).toEqual([]);
    expect(()=>save(owner,profile("flute"),"Ensaio",store)).toThrow(/confiança/i);
    expect(()=>remove(owner,"exemplo",store)).toThrow(/confiança/i);
  }
  expect(never).not.toHaveBeenCalled();
});

test("SM-36 · dados corrompidos não são aceitos nem sobrescritos e a remoção de um perfil não altera a obra",()=>{
  const {readPersonalProfiles:read,savePersonalProfile:save,removePersonalProfile:remove}=api();
  const {values,store}=memory();
  const custom=save(a,profile("guitar"),"Afinação 1",store);
  const p=createScore("Perfil","flute",1);
  const before=structuredClone(p);
  const form=new FormData();
  form.set("instrument","personal:"+custom.id);
  form.set("action","add");
  form.set("view","written");
  const update=updatePlayers as (p:typeof before,id:string,d:FormData,owner?:Owner)=>unknown;
  vi.stubGlobal("localStorage",store);
  try {
    for (const owner of [undefined,null,b,{...a,trusted:false}]) {
      expect(()=>update(p,p.score.parts[0]!.id,form,owner)).toThrow();
      expect(p).toEqual(before);
    }
    update(p,p.score.parts[0]!.id,form,a);
    expect(p.instruments).toContainEqual(custom);
    const after=structuredClone(p);
    const [key]=values.keys();
    const raw=values.get(key!)!;
    for (const broken of ["{",JSON.stringify([custom,custom]),JSON.stringify([{...custom,ownerId:"x"}])]) {
      values.set(key!,broken);
      expect(()=>read(a,store)).toThrow();
      expect(()=>save(a,profile("flute"),"Tentativa",store)).toThrow();
      expect(values.get(key!)).toBe(broken);
    }
    values.set(key!,raw);
    remove(a,custom.id,store);
    expect(parseProject(p)).toEqual(after);
  } finally {vi.unstubAllGlobals();}
});

test("SM-36 · encerrar remove perfis, formações e espaço da conta, até corrompidos, sem ler nem alcançar outras áreas",async()=>{
  const {store,values}=memory();
  const read=vi.spyOn(store,"getItem");
  vi.stubGlobal("localStorage",store);
  vi.stubGlobal("indexedDB",undefined);
  try {
    for (const scope of ["conta:"+a.id,"conta:"+b.id,"local"]) {
      for (const name of ["formacoes","perfis","espaco"]) values.set("solano:"+name+":"+scope,"{");
    }
    const trusted=new DraftStore(a.id,true);
    trusted.releaseSharedModels();
    expect(values.size).toBe(9);
    await trusted.eraseOwner();
    expect(values.size).toBe(6);
    expect([...values.keys()].some(key=>key.endsWith(":"+a.id))).toBe(false);
    const shared=new DraftStore(b.id,false);
    expect(shared.releaseSharedModels()).toBe(true);
    expect([...values.keys()]).toEqual(["solano:formacoes:local","solano:perfis:local","solano:espaco:local"]);
    expect(read).not.toHaveBeenCalled();
  } finally { vi.unstubAllGlobals(); }
});

test("SM-36 · falha real em uma remoção não impede tentar as demais e o encerramento recebe um aviso",async()=>{
  vi.stubGlobal("indexedDB",undefined);
  try {
    for (const blocked of ["formacoes","perfis","espaco"]) {
      const remove=vi.fn((key:string)=>{
        if (key==="solano:"+blocked+":conta:"+a.id) throw new Error("Armazenamento indisponível.");
      });
      vi.stubGlobal("localStorage",{removeItem:remove});
      const shared=new DraftStore(a.id,false);
      expect(shared.releaseSharedModels()).toBe(false);
      await expect(shared.eraseOwner()).rejects.toThrow(/limpe os dados/i);
      for (const name of ["formacoes","perfis","espaco"]) {
        const key="solano:"+name+":conta:"+a.id;
        expect(remove.mock.calls.filter(([removed])=>removed===key)).toHaveLength(2);
      }
      expect(remove).toHaveBeenCalledTimes(6);
    }
  } finally { vi.unstubAllGlobals(); }
});

test("SM-36 · uma falha de disco avisa uma vez, após fechar conexões da sessão compartilhada",async()=>{
  const order:string[]=[];
  const warning=vi.fn(()=>{order.push("aviso");});
  vi.stubGlobal("location",{protocol:"file:"});
  vi.stubGlobal("window",{alert:warning});
  try {
    const {Account}=await import("../../src/web/cloud/session");
    const account:InstanceType<typeof Account>=Object.assign(Object.create(Account.prototype),{
      sync:{store:{releaseSharedModels:()=>false},dispose:()=>order.push("sincronização")},
      api:{dispose:()=>order.push("API")},
      disconnect:()=>order.push("Drive"),
      requests:new Map(),
    });
    account.dispose();
    account.dispose();
    await Promise.resolve();
    expect(order).toEqual(["sincronização","API","Drive","aviso"]);
    expect(warning).toHaveBeenCalledWith(expect.stringMatching(/limpe os dados/i));
  } finally {vi.unstubAllGlobals();}
});

test("SM-36 · avisar antes de sair que o aparelho compartilhado remove perfis salvos pela mesma conta",async()=>{
  const {createElement}=await import("react");
  const {renderToStaticMarkup}=await import("react-dom/server");
  const {ProfileShelf}=await import("../../src/web/ensemble/ProfileShelf");
  function panel(owner:Owner|undefined) {
    return renderToStaticMarkup(createElement(ProfileShelf,{
      owner,current:profile("flute"),profiles:{items:[]},update:()=>{},
    }));
  }
  const shared=panel({...a,trusted:false});
  expect(shared).toMatch(/ao sair/i);
  expect(shared).toMatch(/perfis e modelos desta conta/i);
  expect(shared).toMatch(/salvos anteriormente neste navegador/i);
  expect(shared).not.toContain(a.id);
  expect(shared).not.toContain("Salvar perfil atual");
  expect(panel(a)).toMatch(/mesmo após sair/i);
  expect(panel(null)).toMatch(/quem usar a edição local/i);
  expect(panel(undefined)).not.toMatch(/perfis e modelos desta conta/i);
});
