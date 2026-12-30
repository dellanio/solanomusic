import { mkdir, readFile } from "node:fs/promises";
import type { Locator, Page } from "playwright-core";
import { expect, test } from "vitest";
import { button, current, scene } from "./accessible";
import { openStored } from "./stored-project";
import { delayedVoice, staggered } from "../workers/audio/stagger";
import { reference } from "../workers/audio/sample";

// A página abre o HTML empacotado e o navegador fica sem rede durante o ensaio.
async function grade(page: Page, p = staggered()) {
  await page.setViewportSize({ width: 1440, height: 940 });
  await openStored(page, p);
  await page.locator(".system").first().locator(".staff svg").nth(5).waitFor({ state: "attached" });
  expect(await page.evaluate(() => navigator.onLine)).toBe(false);
  return current(page);
}
const click = (page: Page, label: string | RegExp) => button(page, label).first().click();
const consent = (page: Page) => page.getByLabel(/Aceitar.*síntese/);

async function snapshot(page: Page, target: Locator, name: string, width: number) {
  await page.setViewportSize({width, height: width === 360 ? 800 : 940});
  await page.evaluate(() => document.fonts.ready.then(() => undefined));
  await target.evaluate(el => el.scrollIntoView({block:"center", behavior:"instant"}));
  await page.evaluate(() => new Promise<void>(done => requestAnimationFrame(() => requestAnimationFrame(() => done()))));
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(width);
  await mkdir("build/qa", {recursive:true});
  await page.screenshot({path:"build/qa/ensaio-" + name + "-" + width + ".png",animations:"disabled"});
}

async function decode(page: Page, scenario: string, seconds = 2.25) {
  await consent(page).check();
  const [download] = await Promise.all([
    page.waitForEvent("download", { timeout: 30000 }), click(page, /^Baixar MP3,/),
  ]);
  expect(download.suggestedFilename()).toMatch(/grade.*\.mp3$/);
  const bytes = await readFile(await download.path());
  // Decodificador do navegador, independente do sintetizador e da biblioteca de MP3.
  const result = await page.evaluate(async data => {
    const context = new OfflineAudioContext(2, 44100, 44100);
    const buffer = await context.decodeAudioData(Uint8Array.from(atob(data), c => c.charCodeAt(0)).buffer);
    const channels = Array.from({ length: buffer.numberOfChannels }, (_, i) => buffer.getChannelData(i));
    // Usar o miolo de cada colcheia para não confundir a latência do MP3 com o ataque.
    const peaks = Array.from({ length: 9 }, (_, slot) => {
      const offset = slot * 11025;
      let peak = 0;
      for (const channel of channels) {
        for (let i = offset + 3200; i < offset + 5600; i++) peak = Math.max(peak, Math.abs(channel[i]!));
      }
      return peak;
    });
    // Janelas de 100 ms incluem o atraso do codificador e os 35 ms de clique.
    const clicks = Array.from({ length: Math.floor(buffer.duration * 2) }, (_, i) => {
      const start = i * 22050;
      let max = 0;
      for (const channel of channels) {
        for (let j = start; j < start + 4410; j++) max = Math.max(max, Math.abs(channel[j]!));
      }
      return max;
    });
    return { seconds: buffer.duration, channels: buffer.numberOfChannels, peaks, clicks };
  }, bytes.toString("base64"));
  console.info("SM_ENSAIO", JSON.stringify({ scenario, bytes: bytes.length, ...result }));
  expect(result.channels).toBe(2);
  expect(Math.abs(result.seconds - seconds)).toBeLessThan(0.1);
  if (seconds === 2.25) expect(Math.max(...result.peaks.slice(6))).toBeLessThan(0.0005);
  return result;
}

test("I07 · baixar o MP3 da grade após solar o sax e comparar as seis faixas com o solo", () => scene(async page => {
  const before = await grade(page);
  await click(page, "Mixagem");
  await page.getByLabel("Solo 2").check();
  await page.getByLabel("Silenciar 4").check();
  await page.getByLabel("Modo leve").check();
  await click(page, "Confirmar");
  await click(page, "Exportar");
  const output = page.locator('[data-output="mix"]');
  const fullList = await output.innerText();
  for (const instrument of before.instruments) expect(fullList).toContain(instrument.name);
  await snapshot(page, output, "grade", 1440);
  const all = await decode(page, "grade");
  expect(all.peaks.slice(0, 6).every(n => n > 0.005), JSON.stringify(all)).toBe(true);

  await click(page, "Exportar");
  await page.getByLabel("Mistura do MP3").selectOption("current");
  expect(await output.innerText()).toBe("Sax alto em Mi♭");
  const sax = await decode(page, "solo");
  expect(sax.peaks[1]).toBeGreaterThan(0.005);
  expect(Math.max(...sax.peaks.filter((_, i) => i !== 1))).toBeLessThan(0.0005);
  expect(await current(page)).toEqual(before);
}), 90000);

test("a estimativa e o MP3 seguem a escolha de cliques independente do ensaio", () => scene(async page => {
  const before = await grade(page);
  await click(page, "Mixagem");
  await page.getByText("Ordem de execução e velocidade", { exact: true }).click();
  for (const name of ["metronome", "countIn", "guide"])
    await page.locator('[name="' + name + '"]').check();
  await click(page, "Confirmar");
  await page.setViewportSize({ width: 360, height: 800 });
  await click(page, "Exportar");
  const count = page.getByLabel("Contagem inicial no MP3", { exact: true });
  const meter = page.getByLabel("Metrônomo no MP3", { exact: true });
  expect(await count.count()).toBe(1);
  expect(await count.isChecked()).toBe(false);
  expect(await meter.isChecked()).toBe(false);
  const estimate = () => button(page, /^Baixar MP3,/).locator("small").innerText();
  expect(await estimate()).toBe("cerca de 54 kB");
  await meter.check();
  expect(await estimate()).toBe("cerca de 54 kB");
  await count.check();
  expect(await estimate()).toBe("cerca de 102 kB");
  await snapshot(page, count, "cliques", 360);
  expect(await page.evaluate("document.documentElement.scrollWidth")).toBe(360);
  const audio = await decode(page, "contagem e metrônomo", 4.25);
  expect(audio.clicks).toHaveLength(8);
  expect(audio.clicks.slice(0, 4).every(n => n > 0.01)).toBe(true);
  expect(audio.clicks[0]).toBeGreaterThan(audio.clicks[1]!);
  // O quarto tempo da música só tem pausa nas seis faixas de controle.
  expect(audio.clicks[7]).toBeGreaterThan(0.01);
  expect(Math.max(...audio.peaks.slice(0, 8))).toBeLessThan(0.0005);
  expect(audio.peaks[8]).toBeGreaterThan(0.005);
  expect(await current(page)).toEqual(before);
}), 60000);

test("o diagnóstico distingue a faixa em pausa do timbre que falta depois de B", () => scene(async page => {
  await grade(page, delayedVoice());
  await click(page, "Mixagem");
  const voice = page.locator("fieldset.channel").nth(4);
  await page.getByText("Ordem de execução e velocidade", { exact: true }).click();
  await page.locator('[name="range"]').check();
  await page.locator('[name="from"]').fill("1");
  await page.locator('[name="to"]').fill("1");
  expect(await voice.innerText()).toMatch(/só pausas neste trecho/i);
  await snapshot(page, voice, "pausas", 1440);
  await page.locator('[name="to"]').fill("2");
  expect(await voice.innerText()).not.toMatch(/só pausas neste trecho/i);
  expect(await voice.innerText()).toMatch(/substituto/i);
  await click(page, "Cancelar");

  await click(page, "Exportar");
  const panel = page.locator('section[aria-label="Gravação"]');
  await consent(page).check();
  expect(await button(page, /^Baixar MP3,/).isDisabled()).toBe(true);
  await panel.locator("summary").filter({hasText:/Obra inteira/}).click();
  await page.getByLabel("Escolher trecho").check();
  await page.getByLabel("Até o compasso").fill("1");
  await consent(page).check();
  expect(await panel.innerText()).toMatch(/Voz.*só pausas neste trecho/i);
  expect(await button(page, /^Baixar MP3,/).isEnabled()).toBe(true);
}), 35000);

type Output = { state: string; forms: string[]; stops: number };
type Observed = Window & { audioReaders: () => Output[]; interrupt: () => Promise<void> };
const read = (page: Page) => page.evaluate(() => (window as unknown as Observed).audioReaders());

async function observe(page: Page) {
  // Instrumentar apenas os comandos. Todos os nós e contextos continuam nativos.
  await page.evaluate(() => {
    const sessions: { device: AudioContext; forms: string[]; stops: number }[] = [];
    const real = window.AudioContext;
    window.AudioContext = class extends real {
      constructor(options?: AudioContextOptions) {
        super(options);
        const item = { device: this, forms: [] as string[], stops: 0 };
        sessions.push(item);
        const create = this.createOscillator.bind(this);
        this.createOscillator = () => {
          const source = create();
          const start = source.start.bind(source);
          const stop = source.stop.bind(source);
          source.start = time => { item.forms.push(source.type); start(time); };
          source.stop = time => { item.stops++; stop(time); };
          return source;
        };
      }
    };
    Object.assign(window, {
      audioReaders: () => sessions.map(({ device, forms, stops }) => ({ state: device.state, forms, stops })),
      interrupt: () => sessions.at(-1)!.device.suspend(),
    });
  });
}

test("I10 · testar a faixa muda, corrigir o timbre do coral sem tocar no perfil e conferir a saída", () => scene(async page => {
  const p = staggered();
  Object.assign(p.instruments[4]!, { name: "Coral", sound: "none" });
  Object.assign(p.instruments[3]!, { name: "Cordas", program: 40 });
  const before = await grade(page, p);
  await observe(page);
  await click(page, "Mixagem");
  const channel = page.locator(".channel").nth(4);
  const trySound = () => channel.getByRole("button", { name: "Testar" }).click();
  await page.getByLabel("Solo 2").check();
  await page.getByLabel("Silenciar 5").check();
  await trySound();
  expect(await read(page), "Sem timbre o teste deve explicar a causa antes de emitir som").toEqual([]);
  const diagnosis = await channel.innerText();
  expect(diagnosis).toMatch(/sem timbre.*modo leve/is);
  expect(diagnosis.match(/sem timbre/gi)).toHaveLength(1);
  await snapshot(page, channel, "timbre", 360);
  await page.setViewportSize({width:1440,height:940});

  await page.getByLabel("Modo leve").check();
  await trySound();
  expect((await read(page)).at(-1)?.forms).toEqual(["sine"]);
  expect(await page.getByLabel("Silenciar 5").isChecked()).toBe(true);
  expect(await page.getByLabel("Solo 2").isChecked()).toBe(true);
  await page.getByLabel("Modo leve").uncheck();
  await channel.locator("select").selectOption("piano");
  await trySound();
  expect((await read(page)).at(-1)?.forms).toEqual(["triangle"]);
  expect(await channel.innerText()).toMatch(/Cordas.*silenciad|silenciad.*Cordas/is);
  await click(page, "Cancelar");
  await expect.poll(async () => (await read(page)).every(o => o.state === "closed")).toBe(true);
  expect((await read(page)).every(o => o.stops === 1)).toBe(true);

  await click(page, "Mixagem");
  expect(await page.getByLabel("Silenciar 5").isChecked()).toBe(false);
  expect(await channel.locator("select").inputValue()).toBe("");
  await channel.locator("select").selectOption("piano");
  await click(page,"Confirmar");
  await click(page, "Exportar");
  const mp3 = button(page, /^Baixar MP3,/);
  await consent(page).check();
  expect(await mp3.isDisabled()).toBe(true);
  const panel = page.locator('section[aria-label="Gravação"]');
  expect(await panel.innerText()).toMatch(/Coral.*sem timbre/is);
  await page.getByLabel("Mistura do MP3").selectOption("current");
  expect(await panel.innerText()).toContain("Coral → Cordas");
  expect(await panel.locator('[data-output="mix"]').innerText()).toBe(
    before.instruments.map(inst => inst.name).join(", "),
  );
  expect(await consent(page).isChecked()).toBe(false);
  await snapshot(page, panel, "substituto", 1440);
  const result = await decode(page, "substituto");
  expect(result.peaks.slice(0,6).every(n => n > 0.005), JSON.stringify(result)).toBe(true);
  expect(await current(page)).toEqual(before);
}), 60000);

test("SM-41 · a grade continua após a suspensão do dispositivo e Parar encerra todas as notas", () => scene(async page => {
  const p = reference(1);
  p.layouts.bpm = 30;
  // Seis notas sustentadas. O teste do relógio cobre separadamente a
  // percussão que já terminou quando o sistema suspende a saída.
  p.instruments[5]!.percussion = false;
  await grade(page, p);
  await observe(page);
  await click(page, "Reproduzir");
  await expect.poll(async () => (await read(page))[0]?.forms.length).toBe(6);
  await page.evaluate(() => (window as unknown as Observed).interrupt());
  const control = page.locator("button.transport");
  await expect.poll(() => control.getAttribute("aria-label")).toBe("Continuar");
  await control.click();
  await expect.poll(async () => (await read(page))[1]?.forms.length).toBe(6);
  await click(page, "Parar");
  await expect.poll(async () => (await read(page)).map(o => [o.state,o.stops])).toEqual([
    ["closed", 6], ["closed", 6],
  ]);
  expect(await control.getAttribute("aria-label")).toBe("Reproduzir");
}), 30000);

test("SM-41 · a prévia leve no aparelho pausa a grade, isola duas faixas e cancela sem travar", () => scene(async page => {
  const p = reference(1);
  p.layouts.bpm = 20;
  p.instruments[4]!.sound = "none";
  const before = await grade(page, p);
  await observe(page);
  await click(page, "Mixagem");
  await page.getByLabel("Modo leve").check();
  await click(page, "Confirmar");
  await click(page, "Reproduzir");
  await expect.poll(async () => (await read(page))[0]?.forms).toEqual(Array(6).fill("sine"));
  await click(page, "Mixagem");
  expect((await read(page))[0]?.state).toBe("running");
  // Dois comandos consecutivos no mesmo turno, antes do fim natural do primeiro som.
  await page.evaluate(() => {
    const buttons = document.querySelectorAll<HTMLButtonElement>(".channel button");
    buttons[0]!.click();
    buttons[4]!.click();
  });
  await click(page, "Cancelar");
  await expect.poll(async () => (await read(page)).map(o => [o.state, o.stops])).toEqual([
    ["closed", 6], ["closed", 1], ["closed", 1],
  ]);
  const transport = page.locator("button.transport");
  expect(await transport.getAttribute("aria-label")).toBe("Continuar");
  await transport.click();
  await expect.poll(async () => (await read(page))[3]?.state).toBe("running");
  await click(page, "Parar");
  const sessions = await read(page);
  expect(sessions).toHaveLength(4);
  expect(sessions.every(item => item.state === "closed" && item.forms.length === item.stops)).toBe(true);
  expect(await current(page)).toEqual(before);
}), 45000);
