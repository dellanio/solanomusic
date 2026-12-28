import { commands, type Command } from "../catalog";

export type KeyConfig = { single:boolean; keys:Record<string,string> };
type Press = Pick<KeyboardEvent,"key"|"shiftKey"|"altKey"|"metaKey"|"ctrlKey"|"repeat"|"isComposing">;

const letters=Array.from("ABCDEFGHIJKLMNOPQRSTUVWXYZ");
const notes=["Lá","Si","Dó","Ré","Mi","Fá","Sol"];
const original:Record<string,string> = {
  "mode-note":"N","mode-rest":"R","dots-1":".",help:"?",
  ...Object.fromEntries(notes.flatMap((_,i)=>{
    const key=letters[i]!, note=key.toLowerCase();
    return [["pitch-"+note,key],["add-"+note,"Shift+"+key]];
  })),
  ...Object.fromEntries(Array.from({length:7},(_,i)=>["duration-"+2**i,String(i+1)])),
};

export const targets=[
  {id:"help",label:"Atalhos de escrita",category:"Navegação"},
  ...notes.flatMap((name,i)=>{
    const letter=letters[i]!.toLowerCase();
    return [
      {id:"pitch-"+letter,label:"Prévia de "+name,category:"Escrita"},
      {id:"add-"+letter,label:"Acrescentar "+name+" ao acorde",category:"Escrita"},
    ];
  }),
  ...commands.map(({id,label,category,group})=>({
    id,category,label: id==="mode-note"?"Escrever":id==="mode-rest"?"Alternar pausa":label+" · "+group,
  })),
];
const byId=new Map(targets.map(t=>[t.id,t]));
const functions=["F2","F4","F8","F9"];
export const keyChoices=[...letters,..."1234567890.?",...letters.map(l=>"Shift+"+l),...functions];
const allowed=new Set(keyChoices);

export const defaults=():KeyConfig=>({single:true,keys:{...original}});
export const originalKey=(id:string)=>original[id];

function normalize(raw:string) {
  const key=raw.trim().toUpperCase().replace(/^SHIFT\+/,"Shift+");
  if(!allowed.has(key)) throw new Error("Escolha uma tecla da lista. Atalhos do navegador são reservados.");
  return key;
}

export function assign(config:KeyConfig,id:string,raw:string):KeyConfig {
  if(!byId.has(id))throw new Error("Comando desconhecido.");
  const keys={...config.keys};
  if(raw==="") delete keys[id];
  else {
    const key=normalize(raw);
    const other=Object.keys(keys).find(k=>k!==id && keys[k]===key);
    if(other) throw new Error(key+" já está em uso por "+byId.get(other)!.label+". Escolha outra tecla ou libere essa atribuição.");
    keys[id]=key;
  }
  return {...config,keys};
}

export function readKeys(raw:string|null):KeyConfig {
  if(!raw || raw.length>24576)return defaults();
  try {
    const data:unknown=JSON.parse(raw);
    if(!data || typeof data!=="object" || !("single" in data) || typeof data.single!=="boolean" ||
       !("keys" in data) || !data.keys || typeof data.keys!=="object" || Array.isArray(data.keys))return defaults();
    let result:KeyConfig={single:data.single,keys:{}};
    for (const [id,value] of Object.entries(data.keys)) {
      if(typeof value!=="string" || !value)return defaults();
      result=assign(result,id,value);
    }
    return result;
  } catch {return defaults();}
}

/** Os atalhos do navegador e de edição com modificador têm outro caminho.
 * A preferência desativa também números, pontuação e letras com Shift. */
export function visibleKey(config:KeyConfig,id:string) {
  const k=config.keys[id];
  return k && (config.single || functions.includes(k)) ? k : undefined;
}

export function resolveKey(config:KeyConfig,e:Press) {
  if(e.repeat || e.isComposing || e.ctrlKey || e.metaKey || e.altKey)return;
  const ch=e.key.toUpperCase();
  if(e.shiftKey && ch!=="?" && !/^[A-Z]$/.test(ch))return;
  const code=e.shiftKey && ch!=="?" ? "Shift+"+ch : ch;
  if(!allowed.has(code))return;
  return Object.keys(config.keys).find(id=>visibleKey(config,id)===code);
}

export function commandScope(c:Command) {
  if(c.kind==="voice")return "Pauta";
  if(["key","meter","clef","bar"].includes(c.kind))return "Compasso";
  if(c.kind==="mode" || c.kind==="dots" || c.kind==="duration")return "Escrita";
  if(c.kind==="action" && ["pickup","addMeasure","measures","region","transpose"].includes(c.value))return "Partitura";
  return "Seleção";
}

// Preferências de interação do navegador, sem nome, partitura ou dado da conta.
const preference="solanomusic.atalhos.v1";
export function loadKeys() {
  try {return readKeys(localStorage.getItem(preference));}
  catch {return defaults();}
}
export function saveKeys(config:KeyConfig) {
  try {localStorage.setItem(preference,JSON.stringify(config));return true;}
  catch {return false;}
}
