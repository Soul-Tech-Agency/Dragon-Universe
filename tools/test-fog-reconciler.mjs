// Testa o conciliador de névoa (Dragon Universe_bp/scripts/fog_reconciler.js) sem o jogo: um @minecraft/server falso com a
// pilha do /fog de cada jogador, o relógio (core/scheduler.js) e o late (core/late.js) falsos.
// Casos:
//   cobertura   toda névoa posta com "fog @s push" nos scripts está em FOGS, com a dimensão certa
//   1a-vez      jogador visto a 1ª vez no Overworld com névoas salvas na pilha: todas saem; a 2ª passada não manda comando
//   contexto    em cada dimensão de FOGS a névoa dela fica na pilha, mesmo na passada completa
//   outro-mundo sair da dbe:other_world tira other_world já na troca de dimensão (sem o evento de região)
//   sem-evento  a troca de dimensão se perde (o caso do céu rosa de 07/12): a passada seguinte tira other_world
//   reabrir     sessão nova (mundo reaberto ou /reload) no Overworld com other_world salva: sai na 1ª olhada
//   mental      dbe_mental fica durante o treino ativo e sem o jogador do núcleo; sai quando o treino acaba
//   custo       parado num lugar, as passadas normais não mandam comando nenhum
// Uso: node tools/test-fog-reconciler.mjs   (sai com código 1 se algum caso falhar)
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import url from "node:url";

const ROOT = path.resolve(path.dirname(url.fileURLToPath(import.meta.url)), "..");
const SCRIPTS = path.join(ROOT, "Dragon Universe_bp", "scripts");
const work = fs.mkdtempSync(path.join(os.tmpdir(), "du-fog-"));
const href = (f) => url.pathToFileURL(path.join(work, f)).href;

fs.writeFileSync(path.join(work, "fake-mc.mjs"), `
export const h = globalThis.__fakeFog = globalThis.__fakeFog ?? { spawn: [], dim: [], leave: [], tasks: [], runs: [] };
export const world = {
  players: [],
  getPlayers() { return this.players; },
  afterEvents: {
    playerSpawn: { subscribe: (f) => h.spawn.push(f) },
    playerDimensionChange: { subscribe: (f) => h.dim.push(f) },
    playerLeave: { subscribe: (f) => h.leave.push(f) },
  },
};
export const system = { run: (f) => h.runs.push(f) };
`);
fs.writeFileSync(path.join(work, "fake-scheduler.mjs"), `
import { h } from "./fake-mc.mjs";
export function every(period, name, fn) { h.tasks.push({ period, name, fn }); return h.tasks.length; }
`);
fs.writeFileSync(path.join(work, "fake-late.mjs"), `export const late = globalThis.__fakeLate = globalThis.__fakeLate ?? {};`);
const source = fs.readFileSync(path.join(SCRIPTS, "fog_reconciler.js"), "utf8")
  .replace('from "@minecraft/server"', 'from "./fake-mc.mjs"')
  .replace('from "./core/scheduler.js"', 'from "./fake-scheduler.mjs"')
  .replace('from "./core/late.js"', 'from "./fake-late.mjs"');
let sessions = 0;
/** Carrega o módulo como numa sessão nova (estado zerado, eventos assinados de novo). */
async function session() {
  const h = globalThis.__fakeFog;
  if (h) for (const k of ["spawn", "dim", "leave", "tasks", "runs"]) h[k].length = 0;
  const file = "fog_reconciler_" + ++sessions + ".mjs";
  fs.writeFileSync(path.join(work, file), source);
  const mod = await import(href(file));
  const mc = await import(href("fake-mc.mjs"));
  return { mod, h: mc.h, world: mc.world };
}

class Player {
  constructor(id, dim, stack = []) {
    this.id = id; this.name = id; this.isValid = true; this.dimension = { id: dim }; this.stack = [...stack]; this.commands = 0;
  }
  runCommand(cmd) {
    this.commands++;
    const m = /^fog @s remove (\S+)$/.exec(cmd);
    if (!m) throw new Error("comando inesperado: " + cmd);
    const before = this.stack.length;
    this.stack = this.stack.filter((id) => id !== m[1]);
    if (before === this.stack.length) throw new Error("no fog with id " + m[1]); // o pior caso: o jogo lança quando não há nada
    return { successCount: 1 };
  }
  push(id) { this.stack.push(id); }
}
const tick = (h, n = 1) => { for (let i = 0; i < n; i++) for (const t of h.tasks) t.fn(); };
const late = globalThis.__fakeLate ?? (globalThis.__fakeLate = {});
const dbe = new Map();
late.i0 = dbe;

const results = [];
const check = (name, ok, detail = "") => results.push({ name, ok, detail });
const warn = console.warn;
const logs = [];
console.warn = (...a) => logs.push(a.join(" "));
try {
  // ---------------------------------------------------------------- cobertura
  {
    const { mod } = await session();
    const ids = new Map(mod.FOGS.map((f) => [f.id, f]));
    const pushed = new Map(); // id -> arquivo
    const walk = (d) => fs.readdirSync(d, { withFileTypes: true }).flatMap((e) => (e.isDirectory() ? walk(path.join(d, e.name)) : e.name.endsWith(".js") ? [path.join(d, e.name)] : []));
    const files = walk(SCRIPTS).filter((f) => !f.includes(path.sep + "vendor" + path.sep));
    const problems = [];
    for (const f of files) {
      const text = fs.readFileSync(f, "utf8");
      for (const m of text.matchAll(/fog @s push (\S+) ([a-z_0-9]+)"/g)) pushed.set(m[2], path.relative(SCRIPTS, f));
      if (/fog @s push " \+/.test(text) && !/space_arena\.js$|space_planets\.js$/.test(f)) problems.push("push dinâmico não coberto em " + path.relative(SCRIPTS, f));
      // DIM_ID + FOG_PUSH no mesmo módulo: a dimensão da névoa é a do módulo
      const dim = /const DIM_ID = "([^"]+)"/.exec(text)?.[1], push = /const FOG_PUSH = "fog @s push \S+ ([a-z_0-9]+)"/.exec(text)?.[1];
      if (dim && push && !ids.get(push)?.dims?.includes(dim)) problems.push(push + ": dimensão " + dim + " (" + path.relative(SCRIPTS, f) + ") fora de FOGS");
      // space_arena: fogTag + dimId da config
      const arena = /dimId: "([^"]+)"[\s\S]*?fogTag: "([^"]+)"/.exec(text);
      if (/createSpaceArena\(\{/.test(text) && arena) {
        pushed.set(arena[2], path.relative(SCRIPTS, f));
        if (!ids.get(arena[2])?.dims?.includes(arena[1])) problems.push(arena[2] + ": dimensão " + arena[1] + " fora de FOGS");
      }
    }
    // space_planets: P.fogTag = "dbe_" + P.key nos planetas, e o espaço
    const sp = fs.readFileSync(path.join(SCRIPTS, "space_planets.js"), "utf8");
    for (const m of sp.matchAll(/\n {4}key: "([a-z_]+)",\n {4}id: "([^"]+)"/g)) {
      pushed.set("dbe_" + m[1], "space_planets.js");
      if (!ids.get("dbe_" + m[1])?.dims?.includes(m[2])) problems.push("dbe_" + m[1] + ": dimensão " + m[2] + " fora de FOGS");
    }
    const space = /key: "space",\n {2}id: "([^"]+)",[\s\S]*?fogTag: "([^"]+)"/.exec(sp);
    if (!space) problems.push("SPACE de space_planets.js não achado");
    else pushed.set(space[2], "space_planets.js");
    for (const [id, f] of pushed) if (!ids.has(id)) problems.push(id + " (" + f + ") fora de FOGS");
    for (const id of ids.keys()) if (!pushed.has(id)) problems.push(id + " em FOGS sem push nos scripts");
    check("cobertura", !problems.length && pushed.size === ids.size, problems.join("; ") || pushed.size + " névoas");
  }

  // ---------------------------------------------------------------- 1a-vez + custo
  {
    const { mod, h, world } = await session();
    const all = mod.FOGS.map((f) => f.id);
    const p = new Player("p1", "minecraft:overworld", all);
    dbe.set("p1", { mentalTraining: { active: false } });
    world.players = [p];
    for (const f of h.spawn) f({ player: p, initialSpawn: true });
    h.runs.splice(0).forEach((f) => f());
    const after1 = [...p.stack], c1 = p.commands;
    p.commands = 0;
    tick(h, 10);
    check("1a-vez", after1.length === 0 && c1 === all.length, "sobrou [" + after1 + "], " + c1 + " comandos");
    check("custo", p.commands === 0, p.commands + " comandos em 10 passadas paradas");
  }

  // ---------------------------------------------------------------- contexto
  {
    const { mod, h, world } = await session();
    const bad = [];
    for (const fog of mod.FOGS.filter((f) => !f.mental)) {
      const dimId = fog.dims ? fog.dims[0] : fog.prefix + "_1";
      const p = new Player("c-" + fog.id, dimId, [fog.id]);
      dbe.set(p.id, { mentalTraining: { active: false } });
      world.players = [p];
      tick(h, mod._test.FULL_TICKS / mod._test.SWEEP_TICKS + 1); // inclui uma passada completa
      if (!p.stack.includes(fog.id)) bad.push(fog.id + " em " + dimId);
    }
    check("contexto", !bad.length, bad.join(", ") || "todas ficaram");
  }

  // ---------------------------------------------------------------- outro-mundo e sem-evento
  {
    const { h, world } = await session();
    const p = new Player("ow", "dbe:other_world");
    dbe.set("ow", { mentalTraining: { active: false } });
    world.players = [p];
    tick(h);
    p.push("other_world"); // o enter da região
    tick(h, 3);
    const kept = p.stack.includes("other_world");
    p.dimension = { id: "minecraft:overworld" };
    for (const f of h.dim) f({ player: p, fromDimension: { id: "dbe:other_world" }, toDimension: p.dimension });
    check("outro-mundo", kept && !p.stack.includes("other_world"), "ficou no Outro Mundo: " + kept + "; depois da troca: [" + p.stack + "]");

    const q = new Player("ow2", "dbe:other_world");
    dbe.set("ow2", { mentalTraining: { active: false } });
    world.players = [q];
    tick(h);
    q.push("other_world");
    tick(h);
    q.dimension = { id: "dbe:space" }; // a troca não chega (nem a região, nem o evento)
    q.push("dbe_space");
    tick(h);
    q.dimension = { id: "minecraft:overworld" }; // "voltou para casa"
    q.stack = q.stack.filter((id) => id !== "dbe_space"); // o space_planets tira a dele
    tick(h);
    check("sem-evento", q.stack.length === 0, "pilha no Overworld: [" + q.stack + "]");
  }

  // ---------------------------------------------------------------- reabrir
  {
    const { h, world } = await session();
    const p = new Player("re", "minecraft:overworld", ["other_world", "dbe_universe_6"]);
    dbe.set("re", { mentalTraining: { active: false } });
    world.players = [p]; // /reload: sem playerSpawn, só a passada
    tick(h);
    check("reabrir", p.stack.length === 0, "pilha: [" + p.stack + "]");
  }

  // ---------------------------------------------------------------- mental
  {
    const { h, world } = await session();
    const p = new Player("m", "minecraft:overworld");
    const training = { active: false };
    dbe.set("m", { mentalTraining: training });
    world.players = [p];
    tick(h);
    training.active = true;
    p.push("dbe_mental");
    tick(h, 41);
    const during = p.stack.includes("dbe_mental");
    dbe.delete("m"); // jogador do núcleo ainda não existe: na dúvida, fica
    tick(h, 41);
    const unknown = p.stack.includes("dbe_mental");
    dbe.set("m", { mentalTraining: training });
    training.active = false;
    tick(h);
    check("mental", during && unknown && !p.stack.includes("dbe_mental"), "no treino: " + during + ", sem núcleo: " + unknown + ", depois: [" + p.stack + "]");
  }
  // F6: o fim do treino no log. Saída normal (o treino tirou a névoa) e saída que deixou a névoa na pilha.
  {
    const { h, world } = await session();
    const p = new Player("f6", "minecraft:overworld");
    const training = { active: false };
    dbe.set("f6", { mentalTraining: training });
    world.players = [p];
    tick(h);
    logs.length = 0;
    training.active = true;
    p.push("dbe_mental");
    tick(h, 41);
    training.active = false;
    p.stack = p.stack.filter((id) => id !== "dbe_mental"); // finish tirou
    tick(h, 41);
    const clean = logs.some((l) => /f6: mental training running/.test(l)) && logs.some((l) => /f6: mental training ended, its fog was already gone/.test(l));
    logs.length = 0;
    training.active = true;
    p.push("dbe_mental");
    tick(h, 41);
    training.active = false; // finish não tirou
    tick(h, 41);
    const stuck = logs.some((l) => /f6: mental training ended, dbe_mental was still on the stack: removed now/.test(l)) && !p.stack.includes("dbe_mental");
    check("mental-log", clean && stuck, "fim normal no log: " + clean + "; névoa que ficou: tirada e no log " + stuck);
  }
} finally {
  console.warn = warn;
  fs.rmSync(work, { recursive: true, force: true });
}

let failed = 0;
for (const r of results) {
  if (!r.ok) failed++;
  console.log((r.ok ? "ok    " : "FALHOU") + " " + r.name.padEnd(12) + " " + r.detail);
}
console.log(failed ? failed + " caso(s) falharam." : "OK: " + results.length + " casos.");
process.exitCode = failed ? 1 : 0;
