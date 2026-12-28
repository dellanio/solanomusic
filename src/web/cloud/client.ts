import { z } from "zod";
import { parseProject, type Project } from "../../core/archive";
import { identifier } from "../../core/model";

export function configFrom(env: Record<string, unknown>) {
  const value = (key: string) => (typeof env[key] === "string" ? (env[key] as string).trim() : "");
  const firebase = {
    apiKey: value("VITE_FIREBASE_API_KEY"),
    projectId: value("VITE_FIREBASE_PROJECT_ID"),
    authDomain: value("VITE_FIREBASE_AUTH_DOMAIN"),
    appId: value("VITE_FIREBASE_APP_ID"),
  };
  if (!Object.values(firebase).every(Boolean)) return null;
  const emulator = value("VITE_FIREBASE_AUTH_EMULATOR_HOST");
  try {
    const remote = new URL(value("VITE_API_URL"));
    if (remote.username || remote.password || remote.search || remote.hash) return null;
    const loopback = ["127.0.0.1", "localhost"];
    if (
      emulator &&
      (!/^127\.0\.0\.1:\d+$/.test(emulator) ||
        !firebase.projectId.startsWith("demo-") ||
        !loopback.includes(remote.hostname) ||
        !loopback.includes(globalThis.location?.hostname))
    )
      return null;
    if (!emulator && remote.protocol !== "https:") return null;
    if (!["http:", "https:"].includes(remote.protocol)) return null;
    return {
      firebase,
      url: remote.href.replace(/\/$/, ""),
      driveId: value("VITE_GOOGLE_DRIVE_CLIENT_ID"),
      emulator,
    };
  } catch {
    return null;
  }
}
export type Config = NonNullable<ReturnType<typeof configFrom>>;
const receipt = z.object({ revision: z.number().int().positive(), updated: z.number().nonnegative() });
const revision = receipt.extend({ title: z.string() });
const item = revision.extend({ id: identifier });
export type ScoreItem = z.infer<typeof item>;
export type Revision = z.infer<typeof revision>;
export type Remote = { project: Project; revision: number; updated: number };
export type Write = { project: Project; base: number; operationId: string };
export class ApiFailure extends Error {
  constructor(public status: number) {
    super(
      (
        {
          401: "Sessão expirada. Entre novamente para sincronizar.",
          403: "O acesso à biblioteca foi recusado.",
          404: "Essa partitura não foi encontrada na conta.",
          409: "Há uma revisão mais recente. Compare as duas versões.",
          413: "O projeto excede o limite da biblioteca. Exporte uma cópia .solano.",
          400: "Não foi possível validar esta revisão.",
        } as Record<number, string>
      )[status] ?? "Sem resposta da biblioteca. Tente sincronizar novamente.",
    );
  }
}
const path = (id: string) => "/scores/" + encodeURIComponent(identifier.parse(id));
export class CloudApi {
  private controller = new AbortController();
  constructor(
    private url: string,
    private token: (renew: boolean) => Promise<string>,
  ) {}
  dispose() {
    this.controller.abort();
  }
  private async request(endpoint: string, payload?: object) {
    const signal = this.controller.signal;
    const body = payload ? JSON.stringify(payload) : null;
    for (const renew of [false, true]) {
      if (signal.aborted) throw new ApiFailure(401);
      const jwt = await this.token(renew);
      if (!jwt || signal.aborted) throw new ApiFailure(401);
      const timeout = new AbortController();
      const timer = setTimeout(() => timeout.abort(), 25000);
      const cancel = () => timeout.abort();
      signal.addEventListener("abort", cancel, { once: true });
      try {
        const r = await fetch(this.url + endpoint, {
          method: body ? "POST" : "GET",
          headers: {
            Authorization: "Bearer " + jwt,
            ...(body ? { "Content-Type": "application/json" } : {}),
          },
          body,
          cache: "no-store",
          credentials: "omit",
          redirect: "error",
          signal: timeout.signal,
        });
        if (r.status === 401 && !renew) continue;
        if (!r.ok) throw new ApiFailure(r.status);
        const data: unknown = await r.json();
        if (signal.aborted) throw new ApiFailure(401);
        return data;
      } catch (err) {
        throw err instanceof ApiFailure ? err : new ApiFailure(0);
      } finally {
        clearTimeout(timer);
        signal.removeEventListener("abort", cancel);
      }
    }
    throw new ApiFailure(401);
  }
  async list() {
    return z.object({ scores: z.array(item) }).parse(await this.request("/scores")).scores;
  }
  async read(id: string, n?: number): Promise<Remote> {
    const result = receipt
      .extend({ project: z.unknown() })
      .parse(await this.request(path(id) + (n ? "/revisions/" + n : "")));
    const project = parseProject(result.project);
    if (project.score.id !== id || (n && result.revision !== n))
      throw new Error("A revisão recebida é incompatível com esta partitura.");
    return { ...result, project };
  }
  async history(id: string) {
    return z
      .object({ revisions: z.array(revision) })
      .parse(await this.request(path(id) + "/revisions"))
      .revisions.sort((a, b) => b.revision - a.revision);
  }
  async append({ project, operationId, base }: Write) {
    return receipt.parse(
      await this.request(path(project.score.id) + "/revisions", { project, base, operationId }),
    );
  }
  async restore(id: string, from: number, base: number, operationId: string) {
    return receipt.parse(await this.request(path(id) + "/restore", { from, base, operationId }));
  }
}

export function patchSummary(a: Project, b: Project) {
  const changes = [];
  if (a.score.title !== b.score.title) changes.push("título");
  if (JSON.stringify(a.instruments) !== JSON.stringify(b.instruments)) changes.push("instrumento");
  if (JSON.stringify(a.layouts) !== JSON.stringify(b.layouts)) changes.push("página ou andamento");
  const parts = new Set([...a.score.parts, ...b.score.parts].map(p=>p.id));
  for (const id of parts) {
    const left = a.score.parts.find(p=>p.id===id);
    const right = b.score.parts.find(p=>p.id===id);
    const inst = right ? b.instruments.find(i=>i.id===right.instrumentId) :
      a.instruments.find(i=>i.id===left?.instrumentId);
    if (!left || !right) {
      changes.push((inst?.name??"Parte")+(right?" incluída":" removida"));
      continue;
    }
    const x=[left,...(left.staves??[])], y=[right,...(right.staves??[])];
    const bars=new Set<number>();
    for(let s=0;s<Math.max(x.length,y.length);s++) {
      const before=x[s]?.measures??[], after=y[s]?.measures??[];
      for(let i=0;i<Math.max(before.length,after.length);i++)
        if(JSON.stringify(before[i])!==JSON.stringify(after[i])) bars.add(i+1);
    }
    if (bars.size) changes.push((parts.size>1?(inst?.name??"Parte")+" · ":"")+
      "compassos "+[...bars].sort((a,b)=>a-b).slice(0,12).join(", ")+(bars.size>12?" e mais "+(bars.size-12):""));
  }
  return changes.length ? "Diferenças em " + changes.join(" · ") + "." : "O conteúdo musical coincide.";
}
