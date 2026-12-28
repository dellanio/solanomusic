import { initial, library, loadScore, prefix, save } from "../../src/web/storage";
import { inspect, specimen, type Size } from "./scale-project";

// Na página de prova só entram a obra sintética e o módulo de armazenamento.
// Nenhuma cota ou função do navegador é substituída.
export async function store(size: Size, revision: number) {
  const p = specimen(size, revision);
  const expected = await inspect(p);
  const start = performance.now();
  await save(p);
  const saveMs = performance.now() - start;
  const storedChars = localStorage.getItem(prefix + p.score.id)?.length ?? 0;
  return { expected, saveMs, storedChars, id: p.score.id, title: p.score.title };
}

export async function reopen(id: string) {
  const start = performance.now();
  const p = await loadScore(id);
  const openMs = performance.now() - start;
  const active = await initial();
  const items = await library();
  return {
    result: await inspect(p), openMs, current: active.score.id, revision: active.score.revision,
    items: items.filter(item => item.id === id).map(item => item.title),
  };
}
