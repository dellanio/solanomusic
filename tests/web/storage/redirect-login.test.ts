import { afterEach, expect, test, vi } from "vitest";
import { createScore } from "../../../src/web/music";

const host="editor.example.test";
const marker="solano:retorno-google";
const trust="solano:dispositivo-confiavel";
const shared = { mode: "memory" };
const personal = { mode: "local" };
const user = (uid:string) => ({uid,email:uid+"@example.test",providerData:[{providerId:"google.com"}]});
const guest = createScore("Título que não pode sair do aparelho", "flute", 2);
function storage() {
  const data=new Map<string,string>();
  return {
    getItem:(key:string)=>data.get(key)??null,
    removeItem:(key:string)=>data.delete(key),
    setItem:(key:string,value:string)=>data.set(key,value),
    data,
  };
}

afterEach(()=>{
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
  vi.unstubAllEnvs();
  vi.doUnmock("firebase/app");
  vi.doUnmock("firebase/auth");
});
async function open(redirect=storage(),local=storage(),domain=host) {
  vi.resetModules();
  vi.stubGlobal("location",{protocol:"https:",hostname:host,host,search:"",hash:""});
  vi.stubGlobal("window",globalThis);
  vi.stubGlobal("top",globalThis);
  vi.stubGlobal("sessionStorage",redirect);
  vi.stubGlobal("localStorage",local);
  vi.stubGlobal("fetch",vi.fn(()=>{throw Error("Rede proibida");}));
  for(const [name,value] of Object.entries({
    VITE_FIREBASE_PROJECT_ID:"demo-solano",VITE_FIREBASE_APP_ID:"app",
    VITE_FIREBASE_AUTH_DOMAIN:domain,VITE_FIREBASE_API_KEY:"api",
    VITE_API_URL:"https://api.example.test",VITE_FIREBASE_AUTH_EMULATOR_HOST:"",
    VITE_GOOGLE_DRIVE_CLIENT_ID:"",
  })) vi.stubEnv(name,value);
  const auth={currentUser:null as ReturnType<typeof user>|null};
  const init=vi.fn(()=>auth);
  const go=vi.fn();
  const popup=vi.fn();
  const finish=vi.fn();
  const persist=vi.fn();
  const signOut=vi.fn(async()=>{ auth.currentUser=null; });
  let notify=()=>{};
  vi.doMock("firebase/app",()=>({initializeApp:()=>({})}));
  vi.doMock("firebase/auth",()=>({
    GoogleAuthProvider:class {setCustomParameters(){}},
    initializeAuth:init,browserLocalPersistence:personal,browserPopupRedirectResolver:{},inMemoryPersistence:shared,
    signInWithRedirect:go,signInWithPopup:popup,getRedirectResult:finish,setPersistence:persist,signOut,
    onAuthStateChanged:(_:unknown,fn:(u:typeof auth.currentUser)=>void)=>{
      notify=()=>fn(auth.currentUser);
      notify();
      return ()=>{};
    },
  }));
  const session=await import("../../../src/web/cloud/session");
  const observed=vi.fn();
  function login(uid:string|null) {
    auth.currentUser=uid?user(uid):null;
    notify();
  }
  return {go,popup,finish,persist,signOut,auth,init,session,redirect,local,observed,login};
}

test.each([false,true])("SM-22 · só persistir a identidade autenticada depois do retorno, pessoal %s",async remember=>{
  const first=await open();
  expect(first.session.canRedirect()).toBe(true);
  await first.session.loginHere(remember);
  expect(first.go).toHaveBeenCalledOnce();
  expect(first.popup).not.toHaveBeenCalled();
  expect(first.redirect.data.size).toBe(1);
  expect(first.redirect.getItem(marker)).not.toContain(guest.score.title);
  expect(first.local.getItem(trust)).toBeNull();
  const back=await open(first.redirect,first.local);
  expect(back.init).toHaveBeenCalledWith(expect.anything(),expect.objectContaining({persistence:shared}));
  back.auth.currentUser=user("A");
  back.finish.mockResolvedValue({user:back.auth.currentUser,providerId:"google.com",operationType:"signIn"});
  const stop=back.session.observe(back.observed);
  await vi.waitFor(()=>expect(back.observed).toHaveBeenCalledOnce());
  expect(back.observed.mock.calls[0]?.[0]).toMatchObject({id:"A",trusted:remember});
  expect(back.local.getItem(trust)).toBe(remember?"sim":null);
  expect(back.redirect.getItem(marker)).toBeNull();
  expect(back.finish).toHaveBeenCalledOnce();
  expect(fetch).not.toHaveBeenCalled();
  stop();
});

test.each(["cancelamento","falha","troca"])("SM-22 · %s volta ao visitante sem promover a memória nem divulgar detalhes",async kind=>{
  const first=await open();
  await first.session.loginHere(true);
  const back=await open(first.redirect,first.local);
  if(kind==="falha") back.finish.mockRejectedValue(new Error("e-mail reservado"));
  if(kind==="troca"){
    back.auth.currentUser=user("B");
    back.finish.mockResolvedValue({user:user("A"),providerId:"google.com",operationType:"signIn"});
  }
  const stop=back.session.observe(back.observed);
  await vi.waitFor(()=>expect(back.observed).toHaveBeenCalledOnce());
  const [account,interrupted,message]=back.observed.mock.calls[0]!;
  expect(account).toBeNull();
  expect(interrupted).toBe(false);
  expect(message).toMatch(/entrada|entrar/i);
  expect(message).not.toContain("reservado");
  expect(back.persist).not.toHaveBeenCalledWith(back.auth,personal);
  expect(back.redirect.getItem(marker)).toBeNull();
  expect(back.local.getItem(trust)).toBeNull();
  await back.session.login(false);
  expect(back.popup).toHaveBeenCalledOnce();
  stop();
});

test("SM-22 · outro domínio, página com parâmetros ou armazenamento negado mantêm a janela separada",async()=>{
  const other=await open(storage(),storage(),"demo-solano.firebaseapp.com");
  expect(other.session.canRedirect()).toBe(false);
  await expect(other.session.loginHere(false)).rejects.toThrow();
  expect(other.go).not.toHaveBeenCalled();
  await other.session.login(false);
  expect(other.popup).toHaveBeenCalledOnce();
  const current=await open();
  location.search="?obra=privada";
  expect(current.session.canRedirect()).toBe(false);
  location.search="";
  current.redirect.setItem=()=>{throw new Error("sem espaço");};
  await expect(current.session.loginHere(false)).rejects.toThrow(/janela/i);
  expect(current.go).not.toHaveBeenCalled();
});

test("SM-22 · não abandonar uma fila em memória mesmo após a passagem de outra conta",async()=>{
  const page=await open();
  const stop=page.session.observe(page.observed);
  page.login("A");
  expect(page.session.canRedirect()).toBe(false);
  await page.observed.mock.calls.at(-1)![0].sync.edit(guest);
  page.login(null);
  page.login("B");
  page.login(null);
  expect(page.session.canRedirect()).toBe(false);
  await expect(page.session.loginHere(false)).rejects.toThrow();
  expect(page.go).not.toHaveBeenCalled();
  page.login("A");
  expect((await page.observed.mock.calls.at(-1)![0].sync.store.list())[0].project.score.id).toBe(guest.score.id);
  stop();
});

test("SM-22 · falha ao guardar a sessão pessoal não autoriza o aparelho", async()=>{
  const first=await open();
  await first.session.loginHere(true);
  const back=await open(first.redirect, first.local);
  back.auth.currentUser=user("A");
  back.finish.mockResolvedValue({user:back.auth.currentUser,providerId:"google.com",operationType:"signIn"});
  back.persist.mockRejectedValue(new Error("sem espaço"));
  const stop=back.session.observe(back.observed);
  await vi.waitFor(()=>expect(back.observed).toHaveBeenCalledOnce());
  expect(back.observed.mock.calls[0]![0]).toBeNull();
  expect(back.signOut).toHaveBeenCalledOnce();
  expect(back.local.getItem(trust)).toBeNull();
  stop();
});

test("SM-22 · observar de novo não consome duas vezes o retorno nem desloga a conta",async()=>{
  const first=await open();
  await first.session.loginHere(false);
  const back=await open(first.redirect,first.local);
  back.auth.currentUser=user("A");
  back.finish.mockResolvedValueOnce({user:back.auth.currentUser,providerId:"google.com",operationType:"signIn"});
  back.session.observe(back.observed)();
  const stop=back.session.observe(back.observed);
  await vi.waitFor(()=>expect(back.observed).toHaveBeenCalledOnce());
  expect(back.observed.mock.calls[0]![0]).toMatchObject({id:"A",trusted:false});
  expect(back.finish).toHaveBeenCalledOnce();
  expect(back.signOut).not.toHaveBeenCalled();
  stop();
});

test("SM-22 · a escolha atual de aparelho compartilhado revoga uma preferência anterior", async () => {
  const local=storage();
  local.setItem(trust,"sim");
  const first=await open(storage(),local);
  await first.session.loginHere(false);
  const back=await open(first.redirect,local);
  back.auth.currentUser=user("A");
  back.finish.mockResolvedValue({user:back.auth.currentUser,providerId:"google.com",operationType:"signIn"});
  const stop=back.session.observe(back.observed);
  await vi.waitFor(()=>expect(back.observed).toHaveBeenCalledOnce());
  expect(back.observed.mock.calls[0]![0]).toMatchObject({id:"A",trusted:false});
  expect(local.getItem(trust)).toBeNull();
  stop();
});

test("SM-22 · um retorno expirado não restaura a identidade mesmo com um resultado",async()=>{
  const redirect=storage();
  redirect.setItem(marker,JSON.stringify({remember:true,at:Date.now()-16*60_000}));
  const back=await open(redirect);
  back.auth.currentUser=user("A");
  back.finish.mockResolvedValue({user:back.auth.currentUser,providerId:"google.com",operationType:"signIn"});
  const stop=back.session.observe(back.observed);
  await vi.waitFor(()=>expect(back.observed).toHaveBeenCalledOnce());
  expect(back.observed.mock.calls[0]![0]).toBeNull();
  expect(back.signOut).toHaveBeenCalledOnce();
  expect(back.local.getItem(trust)).toBeNull();
  expect(back.redirect.getItem(marker)).toBeNull();
  stop();
});
