import { expect, test } from "vitest";
import { commands } from "../../src/web/catalog";

type Config = {single:boolean; keys:Record<string,string>};
type Press = {key:string; ctrlKey:boolean; shiftKey:boolean; metaKey:boolean; altKey:boolean; repeat:boolean;isComposing:boolean};
type Api = {
  defaults:()=>Config;
  readKeys:(raw:string|null)=>Config;
  assign:(p:Config,id:string,key:string)=>Config;
  resolveKey:(p:Config,e:Press)=>string | undefined;
  targets:{id:string; label:string}[];
};
const module = import.meta.glob<Api>("../../src/web/input/shortcuts.ts",{eager:true})["../../src/web/input/shortcuts.ts"];
function api(){
  expect(module?.assign).toBeTypeOf("function");
  return module!;
}
const tap=(key:string,options:Partial<Press>={}):Press=>({
  key,ctrlKey:false,metaKey:false,shiftKey:false,altKey:false,repeat:false,isComposing:false,...options,
});

test("SM-14 · todos os comandos das paletas recebem atalhos sem duplicar as identidades",()=>{
  const {targets,defaults,resolveKey}=api();
  const ids=targets.map(t=>t.id);
  expect(new Set(ids).size).toBe(ids.length);
  for(const c of commands)expect(ids).toContain(c.id);
  const initial=defaults();
  for(const [key,id] of Object.entries({N:"mode-note",R:"mode-rest",3:"duration-4",".":"dots-1",A:"pitch-a","?":"help"}))
    expect(resolveKey(initial,tap(key))).toBe(id);
  expect(resolveKey(initial,tap("A",{shiftKey:true}))).toBe("add-a");
  expect(new Set(Object.values(initial.keys)).size).toEqual(Object.keys(initial.keys).length);
});

test("SM-14 · trocar, limpar, detectar conflito e restaurar sem deixar a tecla antiga ativa",()=>{
  const {assign,resolveKey,defaults,readKeys}=api();
  const initial=defaults();
  const copy=assign(initial,"mode-rest","p");
  expect(initial.keys["mode-rest"]).toBe("R");
  expect(copy.keys["mode-rest"]).toBe("P");
  expect(resolveKey(copy,tap("r"))).toBeUndefined();
  expect(resolveKey(copy,tap("p"))).toBe("mode-rest");
  expect(()=>assign(copy,"accent","P")).toThrow(/P.*pausa/i);
  expect(()=>assign(copy,"accent","Shift+A")).toThrow(/acorde/i);
  const next=assign(assign(copy,"mode-rest",""),"accent","P");
  expect(resolveKey(next,tap("p"))).toBe("accent");
  expect(readKeys(JSON.stringify(next))).toEqual(next);
  expect(resolveKey(defaults(),tap("p"))).toBeUndefined();
});

test("SM-14 · rejeitar teclas do sistema, texto composto, repetição e configuração adulterada",()=>{
  const {assign,resolveKey,defaults,readKeys}=api();
  for(const code of ["Enter","Escape","F5","Tab","Ctrl+Z","Alt+1","Meta+K","ArrowLeft","Delete","F11","__proto__"])
    expect(()=>assign(defaults(),"accent",code)).toThrow();
  expect(()=>assign(defaults(),"__proto__","F2")).toThrow();
  for(const option of ["isComposing","repeat","ctrlKey","metaKey","altKey"])
    expect(resolveKey(defaults(),tap("d",{[option]:true}))).toBeUndefined();
  for(const raw of [null,"{", "null", "[]",'{"single":true,"keys":{"accent":"A","mf":"a"}}',
    '{"single":true,"keys":{"__proto__":"F2"}}','{"single":true,"keys":{"accent":"Escape"}}'])
    expect(readKeys(raw)).toEqual(defaults());
});

test("SM-57 · desativar atalhos de caractere preserva as teclas de função configuradas",()=>{
  const {assign,defaults,resolveKey}=api();
  const off=assign({...defaults(),single:false},"accent","F2");
  for(const key of ["n","r","3",".","a","?"])for(const shiftKey of [false,true])
    expect(resolveKey(off,tap(key,{shiftKey}))).toBeUndefined();
  expect(resolveKey(off,tap("F2"))).toBe("accent");
  expect(resolveKey(off,tap("F2",{shiftKey:true}))).toBeUndefined();
});
