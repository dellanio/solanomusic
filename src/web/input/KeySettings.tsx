import { useState } from "react";
import { Keyboard, RotateCcw } from "lucide-react";
import { assign, defaults, keyChoices, saveKeys, targets, type KeyConfig } from "./shortcuts";
import "./shortcuts.css";

const groups=Array.from(new Set(targets.map(t=>t.category))).map(category=>({
  category, entries:targets.filter(t=>t.category===category),
}));

/** O formulário de Ajuda é o único formulário da janela. Alterações valem
 * para este navegador e não criam revisões nem entram na pilha de edição. */
export function KeySettings({config,onChange}:{config:KeyConfig;onChange:(next:KeyConfig)=>void}) {
  const [opened,setOpened]=useState(false);
  const [id,setId]=useState("mode-note");
  const assigned=config.keys[id]??"";
  const [key,setKey]=useState(assigned);
  const [warning,setWarning]=useState("");
  const [status,setStatus]=useState("");
  function clear(){setWarning("");setStatus("");}
  function update(next:KeyConfig,msg:string) {
    onChange(next);
    setWarning("");
    setStatus(msg+(saveKeys(next)?"":" O navegador bloqueou o armazenamento. Válido só nesta sessão."));
  }
  function apply() {
    try {
      update(assign(config,id,key),key?"Tecla "+key+" atribuída.":"Atalho removido.");
    } catch(e) {
      setStatus("");
      setWarning(e instanceof Error? e.message:"Confira a tecla.");
    }
  }
  return <section className="key-settings" aria-label="Preferências de teclado">
    <button className="outline" type="button" aria-expanded={opened} aria-controls="assign-key"
      onClick={()=>setOpened(current=>!current)}><Keyboard size={19}/>Personalizar atalhos</button>
    <div id="assign-key" hidden={!opened}>
      {opened && <>
        <label className="key-toggle">
          <input type="checkbox" checked={config.single} onChange={e=>{
            const single=e.currentTarget.checked;
            update({...config,single},single?"Atalhos de caractere ativos.":"Atalhos de caractere desativados.");
          }}/>Atalhos de caractere
        </label>
        <p>Desative para ignorar letras, números e pontuação, inclusive com Shift. As teclas de função continuam disponíveis.</p>
        <label htmlFor="key-action">Comando do atalho</label>
        <select id="key-action" value={id} onChange={e=>{
          clear();setId(e.target.value);setKey(config.keys[e.target.value]??"");
        }}>
          {groups.map(g=><optgroup key={g.category} label={g.category}>
            {g.entries.map(item=><option key={item.id} value={item.id}>
              {item.label}{config.keys[item.id]?" · "+config.keys[item.id]:""}
            </option>)}
          </optgroup>)}
        </select>
        <label htmlFor="key-choice">Tecla do atalho</label>
        <div className="key-set">
          <select id="key-choice" value={key} onChange={e=>{clear();setKey(e.target.value);}}>
            <option value="">Nenhuma</option>
            {keyChoices.map(k=><option key={k}>{k}</option>)}
          </select>
          <button type="button" className="primary" onClick={apply} disabled={assigned===key}>
            {key?"Atribuir tecla":"Remover atalho"}
          </button>
        </div>
        {warning && <p role="alert">{warning}</p>}
        <p role="status">{status || (assigned?"Atual · "+assigned:"Nenhuma tecla atribuída.")}</p>
        <button type="button" className="reset-keys" onClick={()=>{
          const next=defaults();
          setKey(next.keys[id]??"");
          update(next,"Atalhos padrão restaurados.");
        }}><RotateCcw size={16}/>Restaurar atalhos</button>
      </>}
    </div>
  </section>;
}
