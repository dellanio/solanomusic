import { useState } from "react";

export type Point = { x:number; y:number };
export type Placement = Point | "left" | "right";
type Sides = { primary: Placement; secondary: Placement };
type Desk = { wide:Sides; compact:Sides; shortTray:boolean; above:boolean };
type Owner = { id:string; trusted:boolean } | null;
const initial = ():Sides => ({primary:"left",secondary:"right"});

function valid(value: unknown): value is Placement {
  return value==="left" || value==="right" || (!!value && typeof value==="object" &&
    "x" in value && Number.isFinite(value.x) && "y" in value && Number.isFinite(value.y));
}

export function placeAt(sides:Sides, other:boolean, position:Placement):Sides {
  const next={...sides};
  const key=other?"secondary":"primary";
  const opposite=other?"primary":"secondary";
  next[key]=position;
  if (typeof position==="string" && next[opposite]===position)
    next[opposite]=position==="right"?"left":"right";
  return next;
}

function read(key:string | undefined, guest:boolean):Desk {
  const fresh = {wide:initial(),compact:initial(),shortTray:false,above:false};
  if(!key) return fresh;
  try {
    const raw=localStorage.getItem(key);
    if(!raw && guest) {
      // Compatibilidade com as posições anônimas das versões anteriores.
      for(const [side,other] of [["right",true],["left",false]] as const) {
        const saved:unknown=JSON.parse(localStorage.getItem("solanomusic.palette."+side)??"null");
        if(valid(saved)) fresh.wide=placeAt(fresh.wide,other,saved);
      }
      return fresh;
    }
    if (!raw || raw.length>2048) return fresh;
    const data=JSON.parse(raw);
    for (const name of ["wide","compact"] as const) {
      const item=data?.[name];
      if(valid(item?.primary) && valid(item?.secondary))
        fresh[name]=placeAt({primary:item.primary,secondary:item.secondary},false,item.primary);
    }
    fresh.shortTray=data?.shortTray===true;
    fresh.above=data?.above===true;
    return fresh;
  } catch { return fresh; }
}

/** Preferências locais. Uma conta em aparelho compartilhado só usa memória. */
export function useWorkspace(width:number, owner:Owner) {
  const key=owner ? owner.trusted ? "solano:espaco:conta:"+owner.id : undefined : "solanomusic.espaco.v1";
  const [desk,setDesk] = useState(()=>read(key,!owner));
  const name = width<1200 ? "compact" : "wide";
  function save(next:Desk) {
    setDesk(next);
    if (key) {
      try {localStorage.setItem(key,JSON.stringify(next));}
      catch { /* A sessão permanece editável quando o navegador impede a gravação. */ }
    }
  }
  return {
    ...desk[name], shortTray:desk.shortTray, mobile:width<=920,
    above:desk.above,
    flipTray:()=>save({...desk,above:!desk.above}),
    toggleTray:()=>save({...desk,shortTray:!desk.shortTray}),
    reset:()=>save({wide:initial(),compact:initial(),shortTray:false,above:false}),
    position:(other:boolean,next:Placement)=>save({...desk,[name]:placeAt(desk[name],other,next)}),
  };
}
export type Workspace = ReturnType<typeof useWorkspace>;
