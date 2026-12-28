import { z } from "zod";
import { instrumentSchema, validateProfile, type Instrument } from "../../core/instruments/profile";
import type { Owner } from "../library/newScore";

type Store=Pick<Storage,"getItem"|"setItem"|"removeItem">;
const maxBytes=1_000_000;
const maxProfiles=32;
const saved=z.array(instrumentSchema).max(maxProfiles);
const size=(text:string)=>new TextEncoder().encode(text).byteLength;

/** null significa edição local explícita. A ausência de contexto ou uma
 * conta em aparelho compartilhado não autoriza sequer a leitura. */
export function profileStoreKey(owner?:Owner) {
  if (owner===null) return "solano:perfis:local";
  return owner?.trusted && owner.id ? "solano:perfis:conta:"+owner.id : null;
}

function requiredKey(owner?:Owner) {
  const key=profileStoreKey(owner);
  if (!key) throw new Error("Perfis pessoais exigem um aparelho de confiança.");
  return key;
}

export function readPersonalProfiles(owner?:Owner,store?:Store):Instrument[] {
  const key=profileStoreKey(owner);
  if (!key) return [];
  try {
    const data=(store??localStorage).getItem(key);
    if (data===null) return [];
    if (data.length>maxBytes || size(data)>maxBytes) throw new Error();
    const profiles=saved.parse(JSON.parse(data));
    if (new Set(profiles.map(p=>p.id)).size!==profiles.length) throw new Error();
    return profiles;
  } catch {
    throw new Error("Não foi possível ler os perfis deste aparelho. O cadastro foi preservado.");
  }
}

function write(key:string,profiles:Instrument[],store?:Store) {
  const data=JSON.stringify(profiles);
  if (profiles.length>maxProfiles || size(data)>maxBytes)
    throw new Error("Sem espaço para outro perfil. Remova uma cópia pessoal para continuar.");
  try {
    const db=store??localStorage;
    if (profiles.length) db.setItem(key,data);
    else db.removeItem(key);
  } catch {
    throw new Error("Não foi possível atualizar os perfis deste aparelho.");
  }
}

export function savePersonalProfile(owner:Owner|undefined,source:Instrument,name:string,store?:Store) {
  const key=requiredKey(owner);
  const label=name.trim().normalize("NFC");
  if (!label || label.length>80 || /[\u0000-\u001f\u007f]/.test(label))
    throw new Error("Escolha um nome de até 80 caracteres.");
  const profiles=readPersonalProfiles(owner,store);
  if (profiles.some(item=>item.name.localeCompare(label,"pt-BR",{sensitivity:"base"})===0))
    throw new Error("Esse perfil já existe. Escolha outro nome para a cópia.");
  const copy=validateProfile({...source,id:"perfil-"+crypto.randomUUID(),name:label});
  write(key,[...profiles,copy],store);
  return copy;
}

export function removePersonalProfile(owner:Owner|undefined,id:string,store?:Store) {
  const key=requiredKey(owner);
  const profiles=readPersonalProfiles(owner,store);
  if (!profiles.some(item=>item.id===id)) throw new Error("Escolha um dos perfis deste aparelho.");
  write(key,profiles.filter(item=>item.id!==id),store);
}
