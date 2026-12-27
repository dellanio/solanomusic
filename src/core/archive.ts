type Unsupported = {status:"unsupported"; message:string; bytes:Uint8Array};
export async function readProject(bytes: Uint8Array): Promise<Unsupported | {status:"ok"; project:unknown}> {
  return { status: "ok", project: {} };
}
export async function writeProject(value: unknown) { return new Uint8Array(); }
