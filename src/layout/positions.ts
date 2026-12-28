import type { Project } from "../core/archive";
import { ownersOf,positionKey,type LabelPosition,type Anchor } from "../core/indications";
import { applyOverride, layoutFor } from "./part";

export function effectivePositions(p:Project,partId?:string) {
  const global=layoutFor(p).positions??[];
  if (!partId) return global;
  const custom=layoutFor(p,partId).positions??[];
  if (!global.length) return custom;
  const owners=ownersOf(p.score,new Set(global.map(a=>a.eventId)));
  const result=new Map<string,LabelPosition>();
  for (const a of global) {
    const key=positionKey(a);
    if (owners.get(key)===partId) result.set(key,a);
  }
  for (const a of custom) result.set(positionKey(a),a);
  return [...result.values()];
}

export function placeIndication(p:Project,partId:string|undefined,rule:LabelPosition|Anchor) {
  const previous=layoutFor(p,partId);
  const positions=(previous.positions??[]).filter(a=>positionKey(a)!==positionKey(rule));
  if ("side" in rule) positions.push({...rule});
  const onlyPositions=Object.keys(previous).every(k=>k==="positions" || k==="partId");
  if (!positions.length && onlyPositions) applyOverride(p,partId,null);
  else applyOverride(p,partId,{positions});
}
