// Testa o lote das guarnições (garrisonOf, padGarrison, recordGarrisonDeath de Dragon Universe_bp/scripts/world_landmarks.js)
// sem o jogo: o trecho das guarnições é tirado do script e roda com um mundo de blocos em memória, a estrutura de verdade da
// Torre Red Ribbon num terreno sintético e o isSafeStanding de travel_safety.js.
// Casos:
//   longe       jogador a 48 blocos da borda norte (a regra antiga abria o lote): nada nasce
//   porta       jogador na porta sul: 2 Battle Jackets, cada um no seu ponto, em pé com a caixa inteira livre
//   despawn     os 2 somem sem morrer: voltam no check seguinte
//   morte       1 morre: não volta antes de 30 min de jogo; volta depois; o tempo voltando atrás recomeça a conta
//   farm        mortes com o lote aberto não fazem nascer mais no mesmo lote
//   patamar     chão em degraus (sem 3x3 plano) e neve na frente da porta: sem patamar ninguém cabe; com ele os 2 nascem e só ar/planta virou
//               bloco, acima do chão natural (nada cortado); feito 1 vez
//   agua        água sob um ponto: a entrada fica como está, sem bloco posto, e o log diz por quê
//   evento      dbe:garrison_guard no spawn, de novo no tick seguinte e em cada check do lote
//   evento-ausente  o evento lança erro: o guarda conta do mesmo jeito, sem duplicar
//   legado-*    Battle Jackets salvos antes da 1.7.22 (sugestão do Arquiteto): da 1.7.20 (3, um no topo) saem por despawn só
//               sem jogador a 32 e sem alvo, e nenhum novo nasce no índice de um velho que ainda existe; os da 1.7.21 no lugar ficam
//   alvo-e-sem-tag  fora do lugar com alvo espera; jacket sem tag de guarnição não é tocado
//   congelado   durante um sorteio (busy) os guardas continuam, sem gravar o plano; a morte pendente conta e não se perde
// Uso: node tools/test-garrison.mjs   (sai com código 1 se algum caso falhar)
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import url from "node:url";
import { readMcstructure, structureParts } from "./mcstructure.mjs";

const ROOT = path.resolve(path.dirname(url.fileURLToPath(import.meta.url)), "..");
const BP = path.join(ROOT, "Dragon Universe_bp");
const src = fs.readFileSync(path.join(BP, "scripts", "world_landmarks.js"), "utf8");
const travel = fs.readFileSync(path.join(BP, "scripts", "travel_safety.js"), "utf8");

const between = (text, from, to) => {
  const a = text.indexOf(from), b = text.indexOf(to, a);
  if (a < 0 || b < 0) throw new Error("trecho não achado: " + from);
  return text.slice(a, b);
};
const line = (text, start) => {
  const a = text.indexOf(start);
  if (a < 0) throw new Error("linha não achada: " + start);
  return text.slice(a, text.indexOf("\n", a) + 1);
};
function balanced(text, from) {
  let depth = 0;
  for (let i = from; i < text.length; i++) {
    if (text[i] === "{" || text[i] === "[") depth++;
    else if ((text[i] === "}" || text[i] === "]") && --depth === 0) return text.slice(from, i + 1);
  }
  throw new Error("sem fechar");
}
// a spec da torre como está no script (garrison + tamanho)
const rrAt = src.indexOf('{ key: "red_ribbon_tower"');
const rrSpec = balanced(src, rrAt);
const module = [
  "const D = globalThis.__garrisonDeps, SPECS = D.SPECS;",
  "const world = { getAbsoluteTime: () => D.world.getAbsoluteTime(), getEntity: (id) => D.world.getEntity(id) }, system = { get currentTick() { return D.system.currentTick; }, run: (f) => D.system.run(f) };",
  "const savedSpot = (k) => D.savedSpot(k);",
  "const areaReady = (...a) => D.areaReady(...a), dimensionOf = (s) => D.dimensionOf(s), enabled = (s) => D.enabled(s), savePlan = (p) => D.savePlan(p);",
  line(src, "const SKIRT_SOFT = "),
  line(src, "const SKIRT_GROUND = "),
  line(src, "const GARRISON_EVERY = "),
  line(src, "const GARRISON_TYPES = "),
  line(src, "const GARRISON_BOX = "),
  between(travel, "const earthHazards = ", "\n\n") + "\n",
  between(travel, "export function isSafeStanding", "\n}\n").replace("export function", "function") + "\n}\n",
  "const single = (id, size) => [{ id, dx: 0, dz: 0, ...size }];",
  "const LAND = []; SPECS.push(" + rrSpec + ");",
  between(src, "// Guards carry", "function scan() {"),
  "export { garrisonOf, recordGarrisonDeath, garrisonOpen, garrisonNextCheck, pendingKills, settleGuard, settleWaiting, unsettled };",
].join("\n");
const work = fs.mkdtempSync(path.join(os.tmpdir(), "du-garrison-"));
fs.writeFileSync(path.join(work, "garrison.mjs"), module);

// ---------------------------------------------------------------- mundo em memória
const PASSABLE = /^minecraft:(air|short_grass|tall_grass|fern|snow_layer|poppy|dandelion|torch|redstone_wire|stone_button|.*_trapdoor|.*_sign)$|structure_void/;
const LIQUID = /^minecraft:(water|flowing_water|lava|flowing_lava)$/;
let nextId = 1;
class World {
  constructor() { this.blocks = new Map(); this.entities = []; this.players = []; this.time = 100000; this.tick = 1000; this.log = []; this.sets = []; }
  key(x, y, z) { return x + "," + y + "," + z; }
  type(x, y, z) { return this.blocks.get(this.key(x, y, z)) ?? "minecraft:air"; }
  set(x, y, z, t) { this.blocks.set(this.key(x, y, z), t); }
  dim() {
    const w = this;
    return {
      heightRange: { min: -64, max: 320 },
      getPlayers: (o) => w.players.filter((p) => !o?.location || Math.hypot(p.x - o.location.x, p.y - o.location.y, p.z - o.location.z) <= o.maxDistance).map((p) => ({ location: p })),
      getBlock: ({ x, y, z }) => {
        const t = w.type(x, y, z);
        return { typeId: t, isAir: t === "minecraft:air", isLiquid: LIQUID.test(t), isSolid: !PASSABLE.test(t) && !LIQUID.test(t),
          setType: (n) => { w.sets.push({ x, y, z, from: t, to: n }); w.set(x, y, z, n); } };
      },
      getEntities: ({ type, tags }) => w.entities.filter((e) => (!type || e.typeId === type) && (tags ?? []).every((t) => e.tags.has(t))),
      spawnEntity: (typeId, at) => w.add(typeId, at),
    };
  }
  /** Entidade falsa; "dbe:despawn" (instant_despawn do JSON) tira ela do mundo. */
  add(typeId, at, tags = []) {
    const w = this;
    const e = { id: "e" + nextId++, typeId, location: at, tags: new Set(tags), events: [], isValid: true, target: undefined,
      get dimension() { return w.dim(); },
      addTag(t) { this.tags.add(t); }, hasTag(t) { return this.tags.has(t); }, getTags() { return [...this.tags]; },
      triggerEvent(ev) { this.events.push(ev); if (ev === "dbe:despawn") this.remove(); },
      remove() { this.isValid = false; w.entities = w.entities.filter((x) => x !== this); } };
    w.entities.push(e);
    return e;
  }
}

const struct = structureParts(readMcstructure(path.join(BP, "structures", "dbe", "landmarks", "red_ribbon_tower.mcstructure")));
const names = struct.palette.v.items.map((e) => e.find(([k]) => k.v === "name")[1].v.v);
const [SX, SY, SZ] = struct.size;
const SPOT = { x: 1000, y: 64, z: 2000, placed: true };

/** Mundo novo: chão em y=64 (grama, terra embaixo), a torre em SPOT; ground(x, z) muda o topo do chão fora da torre. */
function makeWorld(ground = () => 64, extra = () => {}) {
  const w = new World();
  for (let x = SPOT.x - 60; x < SPOT.x + SX + 60; x++)
    for (let z = SPOT.z - 60; z < SPOT.z + SZ + 60; z++) {
      const g = ground(x, z);
      for (let y = g - 4; y <= g; y++) w.set(x, y, z, y === g ? "minecraft:grass_block" : "minecraft:dirt");
    }
  for (let x = 0; x < SX; x++) for (let y = 0; y < SY; y++) for (let z = 0; z < SZ; z++) {
    const i = struct.layers[0][(x * SY + y) * SZ + z];
    if (i >= 0) w.set(SPOT.x + x, SPOT.y + y, SPOT.z + z, names[i]);
  }
  extra(w);
  return w;
}

const deps = (globalThis.__garrisonDeps = { SPECS: [] });
const G = await import(url.pathToFileURL(path.join(work, "garrison.mjs")).href);
fs.rmSync(work, { recursive: true, force: true });
const spec = deps.SPECS[0];

function bind(w) {
  const plan = { spots: { red_ribbon_tower: { ...SPOT } } };
  Object.assign(deps, {
    world: { getAbsoluteTime: () => w.time, getEntity: (id) => w.entities.find((e) => e.id === id) },
    system: { get currentTick() { return w.tick; }, run: (f) => (w.runs ??= []).push(f) },
    areaReady: () => true,
    savedSpot: (k) => plan.spots[k],
    dimensionOf: () => w.dim(),
    enabled: () => true,
    savePlan: () => { w.saves = (w.saves ?? 0) + 1; },
  });
  G.garrisonOpen.clear();
  G.garrisonNextCheck.clear();
  G.pendingKills.length = 0;
  G.unsettled.clear();
  return plan;
}
/** n scans de 40 ticks (o relógio dos marcos), com o tempo de jogo andando junto. */
function scans(w, plan, n = 1, frozen = false) {
  for (let i = 0; i < n; i++) {
    G.garrisonOf(plan, spec, frozen);
    G.settleWaiting();
    for (const f of (w.runs ?? []).splice(0)) f(); // system.run: o tick seguinte
    w.tick += 40;
    w.time += 40;
  }
}
const guards = (w) => w.entities.filter((e) => e.typeId === "dbe:battle_jacket");
const AT_DOOR = { x: SPOT.x + 17.5, y: 65, z: SPOT.z + 40 };
const results = [];
const check = (name, ok, detail) => results.push({ name, ok, detail });
const logs = [];
const { log: origLog, warn: origWarn } = console;
console.log = (...a) => logs.push(a.join(" "));
console.warn = (...a) => logs.push(a.join(" "));

try {
  // longe + porta
  {
    const w = makeWorld();
    const plan = bind(w);
    w.players = [{ x: SPOT.x + 16, y: 65, z: SPOT.z - 48 }];
    scans(w, plan, 10);
    const far = guards(w).length;
    check("longe", far === 0, far + " guarda(s) com o jogador a 48 da borda norte");
    w.players = [AT_DOOR];
    scans(w, plan, 3);
    const g = guards(w);
    const fit = g.every((e) => e.location.y === 65 && Math.abs(e.location.z - (SPOT.z + 33.5)) < 0.01);
    const sides = g.map((e) => e.location.x - SPOT.x).sort((a, b) => a - b).join(",");
    check("porta", g.length === 2 && fit && sides === "15.5,20.5" && logs.some((l) => l.includes("garrison: 2/2 (2 new)")), g.length + " guarda(s) em x " + sides);
    // despawn
    for (const e of [...g]) e.remove();
    scans(w, plan, 6);
    check("despawn", guards(w).length === 2, guards(w).length + " guarda(s) depois de sumirem sem morrer");
    // morte
    const dead = guards(w)[0];
    G.recordGarrisonDeath(dead);
    dead.remove();
    scans(w, plan, 6);
    const soon = guards(w).length;
    w.time += 36000 - 6 * 40 - 600; // ainda faltam 600 ticks para os 30 min, e as 6 passadas andam 240
    scans(w, plan, 6);
    const almost = guards(w).length;
    w.time += 600;
    scans(w, plan, 6);
    const back = guards(w).length;
    // tempo voltando atrás: a morte conta a partir de agora
    const d2 = guards(w)[0];
    G.recordGarrisonDeath(d2);
    d2.remove();
    scans(w, plan, 6);
    w.time -= 50000;
    scans(w, plan, 6);
    const afterRewind = guards(w).length;
    const kills = JSON.stringify(plan.spots.red_ribbon_tower.garrisonKills);
    check("morte", soon === 1 && almost === 1 && back === 2 && afterRewind === 1 && /^\{"[01]":\[\d+\]\}$/.test(kills),
      "logo depois " + soon + ", aos 29 min " + almost + ", aos 30 min " + back + ", tempo para trás " + afterRewind + "; salvo " + kills);
  }
  // farm: mortes com o lote aberto (sem chão para o 2º) não fazem nascer mais
  {
    const w = makeWorld((x, z) => (x >= SPOT.x + 19 && x <= SPOT.x + 21 && z >= SPOT.z + 32 ? 40 : 64));
    const plan = bind(w);
    plan.spots.red_ribbon_tower.garrisonPad = spec.garrison.pad.version; // sem patamar: o 2º ponto não tem chão
    w.players = [AT_DOOR];
    scans(w, plan, 1);
    let made = guards(w).length;
    for (let i = 0; i < 5; i++) {
      const e = guards(w)[0];
      if (!e) break;
      G.recordGarrisonDeath(e);
      e.remove();
      scans(w, plan, 1);
      made += guards(w).length;
    }
    check("farm", made === 1, made + " guarda(s) criados com o lote aberto e mortes no meio");
  }
  // patamar
  {
    const h = (x) => 64 - ((x - SPOT.x) % 3); // chão em degraus de 0 a 2 abaixo da torre, nenhum 3x3 plano
    const step = (x, z) => (z >= SPOT.z + 32 && z <= SPOT.z + 40 ? h(x) : 64);
    const snow = (w) => { for (let x = SPOT.x + 14; x <= SPOT.x + 21; x++) w.set(x, h(x) + 1, SPOT.z + 34, "minecraft:snow_layer"); };
    const before = makeWorld(step, snow);
    const p0 = bind(before);
    p0.spots.red_ribbon_tower.garrisonPad = spec.garrison.pad.version; // como era antes
    before.players = [AT_DOOR];
    scans(before, p0, 15);
    const without = guards(before).length;
    const w = makeWorld(step, snow);
    const snapshot = new Map(w.blocks);
    const plan = bind(w);
    w.players = [AT_DOOR];
    scans(w, plan, 3);
    const changed = w.sets.filter((s) => s.from !== s.to);
    const onlyUp = changed.every((s) => (s.from === "minecraft:air" || s.from === "minecraft:snow_layer") && (s.to === "minecraft:dirt" || s.to === "minecraft:grass_block"));
    const outside = changed.every((s) => s.z >= SPOT.z + 32);
    const sets1 = w.sets.length;
    scans(w, plan, 20);
    const once = w.sets.length === sets1 && plan.spots.red_ribbon_tower.garrisonPad === spec.garrison.pad.version;
    const kept = [...snapshot].every(([k, t]) => w.blocks.get(k) === t || t === "minecraft:air" || t === "minecraft:snow_layer");
    check("patamar", without === 0 && guards(w).length === 2 && onlyUp && outside && once && kept,
      "sem patamar " + without + ", com patamar " + guards(w).length + "; " + changed.length + " bloco(s), só para cima " + onlyUp + ", fora da torre " + outside + ", 1 vez " + once + ", nada cortado " + kept);
  }
  // abaixo do piso (G1 de 11/12): chão plano 5 abaixo do piso da torre fora dela; o patamar 1 punha 0 blocos e ninguém cabia
  {
    logs.length = 0;
    const low = (x, z) => (z >= SPOT.z + SZ ? 59 : 64);
    const before = makeWorld(low);
    const p0 = bind(before);
    p0.spots.red_ribbon_tower.garrisonPad = spec.garrison.pad.version; // sem o patamar novo
    before.players = [AT_DOOR];
    scans(before, p0, 15);
    const without = guards(before).length;
    const reason = logs.find((l) => /missing \(no standing room: \[0\] minecraft:grass_block at y 59/.test(l));
    const w = makeWorld(low);
    const plan = bind(w);
    w.players = [AT_DOOR];
    scans(w, plan, 3);
    const changed = w.sets.filter((s) => s.from !== s.to);
    const onlyUp = changed.every((s) => s.from === "minecraft:air" && (s.to === "minecraft:dirt" || s.to === "minecraft:grass_block") && s.y >= 60 && s.y <= 64);
    const g = guards(w);
    check("abaixo", without === 0 && !!reason && g.length === 2 && g.every((e) => e.location.y === 65) && onlyUp && changed.length === 2 * 9 * 5,
      "antes " + without + " guarda(s) (motivo no log: " + !!reason + "), agora " + g.length + " em y " + g.map((e) => e.location.y).join(",") + "; " + changed.length + " bloco(s), só para cima até o piso " + onlyUp);
  }
  // acima do piso: chão 5 acima fora da torre; nada é cortado e o log diz por quê
  {
    logs.length = 0;
    const w = makeWorld((x, z) => (z >= SPOT.z + SZ ? 69 : 64));
    const plan = bind(w);
    w.players = [{ ...AT_DOOR, y: 70 }];
    scans(w, plan, 16);
    const said = logs.some((l) => /guard pad done, 0 block\(s\); left as is: \[0\] ground more than 3 above the floor/.test(l));
    check("acima", w.sets.length === 0 && guards(w).length === 0 && said, "blocos mexidos " + w.sets.length + ", guardas " + guards(w).length + ", aviso " + said);
  }
  // agua
  {
    logs.length = 0;
    const w = makeWorld(() => 64, (w) => { for (let x = SPOT.x + 19; x <= SPOT.x + 21; x++) for (let z = SPOT.z + 32; z <= SPOT.z + 34; z++) w.set(x, 64, z, "minecraft:water"); });
    const plan = bind(w);
    w.players = [AT_DOOR];
    scans(w, plan, 3);
    const nearWater = w.sets.filter((s) => s.x >= SPOT.x + 19);
    check("agua", nearWater.length === 0 && guards(w).length === 1 && logs.some((l) => /guard pad done.*left as is: \[1\] minecraft:water/.test(l)),
      "blocos postos na água " + nearWater.length + ", guardas " + guards(w).length);
  }
  // evento: guardas novos recebem dbe:garrison_guard no spawn, no tick seguinte e em cada check do lote
  {
    const w = makeWorld();
    const plan = bind(w);
    w.players = [AT_DOOR];
    scans(w, plan, 1);
    const first = guards(w).map((e) => e.events.length);
    scans(w, plan, 6);
    const ok = guards(w).length === 2 && first.every((n) => n === 2) && guards(w).every((e) => e.events.length >= 3 && e.events.every((v) => v === "dbe:garrison_guard"));
    check("evento", ok, "eventos logo depois " + first.join("/") + ", depois do check " + guards(w).map((e) => e.events.length).join("/"));
  }
  const OLD = [[16, 1, 1], [17, 1, 28], [10, 48, 14]]; // os 3 pontos da 1.7.20
  const oldGuards = (w) => OLD.map((at, i) => w.add("dbe:battle_jacket", { x: SPOT.x + at[0] + 0.5, y: SPOT.y + at[1], z: SPOT.z + at[2] + 0.5 }, ["dbe_garrison:red_ribbon_tower", "dbe_garrison:red_ribbon_tower:" + i]));
  // legado-longe: mundo da 1.7.20, os 3 carregam com o jogador longe -> saem os 3 (despawn), e na porta nascem os 2 novos
  {
    logs.length = 0;
    const w = makeWorld();
    const plan = bind(w);
    w.players = [{ x: SPOT.x + 16, y: 65, z: SPOT.z - 120 }];
    const old = oldGuards(w);
    const r = old.map((e) => G.settleGuard(e));
    w.players = [AT_DOOR];
    scans(w, plan, 3);
    const g = guards(w);
    check("legado-longe", r.join() === "left,left,left" && g.length === 2 && g.every((e) => !old.includes(e)) && old.every((e) => e.events.join() === "dbe:despawn") && logs.filter((l) => l.includes("old guard")).length === 3,
      "ao carregar " + r.join(",") + "; depois " + g.length + " novo(s)");
  }
  // legado-perto: o jogador já está na porta quando eles carregam -> os perto dele esperam (nenhum novo no índice deles); saem
  // quando ele se afasta; os 2 novos nascem quando ele volta
  {
    const w = makeWorld();
    const plan = bind(w);
    w.players = [AT_DOOR];
    const old = oldGuards(w);
    old.forEach((e) => G.settleGuard(e));
    scans(w, plan, 10);
    // por índice: enquanto o velho daquele índice existe, nenhum novo nele (o [0] da porta norte fica a mais de 32 e sai já)
    const clash = [0, 1].filter((i) => old[i].isValid && guards(w).some((e) => !old.includes(e) && e.hasTag("dbe_garrison:red_ribbon_tower:" + i))).length;
    const waiting = G.unsettled.size, during = clash, top = old[1].isValid; // o [1] (corredor) fica a menos de 32 do jogador; o do topo, 47 acima, não
    w.players = [{ x: SPOT.x + 16, y: 65, z: SPOT.z - 200 }];
    scans(w, plan, 2);
    const gone = old.every((e) => !e.isValid);
    w.players = [AT_DOOR];
    scans(w, plan, 6);
    check("legado-perto", during === 0 && top && gone && guards(w).length === 2 && G.unsettled.size === 0,
      "com o jogador perto: " + waiting + " esperando, " + during + " índice(s) com velho e novo; longe: saíram " + gone + "; de volta: " + guards(w).length);
  }
  // legado-1.7.21: os 2 da 1.7.21 nos pontos novos -> ficam (recebem o evento), nenhum novo, nenhum sai
  {
    const w = makeWorld();
    const plan = bind(w);
    const mobs = spec.garrison.mobs;
    const old = [0, 1].map((i) => w.add("dbe:battle_jacket", { x: SPOT.x + mobs[i].at[0] + 0.5, y: SPOT.y + 1, z: SPOT.z + mobs[i].at[2] + 0.5 }, ["dbe_garrison:red_ribbon_tower", "dbe_garrison:red_ribbon_tower:" + i]));
    w.players = [{ x: SPOT.x + 16, y: 65, z: SPOT.z - 120 }];
    const r = old.map((e) => G.settleGuard(e));
    w.players = [AT_DOOR];
    scans(w, plan, 6);
    check("legado-1.7.21", r.join() === "kept,kept" && guards(w).length === 2 && old.every((e) => e.isValid && e.events.every((v) => v === "dbe:garrison_guard")),
      "ao carregar " + r.join(",") + "; guardas " + guards(w).length);
  }
  // com-alvo e sem-tag: fora do lugar com alvo espera; sem a tag de guarnição não recebe nada
  {
    const w = makeWorld();
    bind(w);
    w.players = [];
    const chasing = w.add("dbe:battle_jacket", { x: SPOT.x + 80, y: 65, z: SPOT.z + 80 }, ["dbe_garrison:red_ribbon_tower", "dbe_garrison:red_ribbon_tower:0"]);
    chasing.target = { id: "alguém" };
    const loose = w.add("dbe:battle_jacket", { x: SPOT.x + 80, y: 65, z: SPOT.z + 80 });
    const a = G.settleGuard(chasing), b = G.settleGuard(loose);
    check("alvo-e-sem-tag", a === "waiting" && chasing.isValid && b === undefined && loose.events.length === 0, "com alvo: " + a + "; sem tag: " + b);
  }
  // evento-ausente: triggerEvent lança (JSON sem o evento): o guarda conta, nenhum duplicado
  {
    const w = makeWorld();
    const plan = bind(w);
    const add = w.add.bind(w);
    w.add = (...a) => { const e = add(...a); e.triggerEvent = () => { throw new Error("event not found"); }; return e; };
    w.players = [AT_DOOR];
    scans(w, plan, 20);
    check("evento-ausente", guards(w).length === 2, guards(w).length + " guarda(s) em 20 passadas com o evento lançando");
  }
  // congelado: com um sorteio ou colocação em curso (busy), os guardas continuam, mas o plano não é gravado; a morte ainda
  // não gravada conta e não é consumida, e o patamar espera
  {
    const w = makeWorld();
    const plan = bind(w);
    plan.spots.red_ribbon_tower.garrisonPad = spec.garrison.pad.version;
    w.players = [AT_DOOR];
    scans(w, plan, 3);
    const saves0 = w.saves;
    const dead = guards(w)[0];
    G.recordGarrisonDeath(dead);
    dead.remove();
    const gone = guards(w)[0];
    gone.remove(); // o outro some sem morrer
    scans(w, plan, 8, true);
    const during = guards(w).length, pend = G.pendingKills.length, saved = w.saves === saves0, notMerged = !plan.spots.red_ribbon_tower.garrisonKills;
    scans(w, plan, 6); // acabou o busy: a morte é gravada e continua segurando 1
    const after = guards(w).length, merged = !!plan.spots.red_ribbon_tower.garrisonKills && G.pendingKills.length === 0;
    // sem patamar e congelado: o patamar não é feito
    const w2 = makeWorld();
    const p2 = bind(w2);
    w2.players = [AT_DOOR];
    scans(w2, p2, 3, true);
    check("congelado", during === 1 && pend === 1 && saved && notMerged && after === 1 && merged && p2.spots.red_ribbon_tower.garrisonPad === undefined && !w2.saves,
      "durante o busy: " + during + " guarda(s) (o que sumiu voltou, o morto não), morte pendente " + pend + ", plano não gravado " + saved + "; depois: " + after + ", morte gravada " + merged + "; patamar esperou " + (p2.spots.red_ribbon_tower.garrisonPad === undefined));
  }
} finally {
  console.log = origLog;
  console.warn = origWarn;
}

let failed = 0;
for (const r of results) {
  if (!r.ok) failed++;
  console.log((r.ok ? "ok    " : "FALHOU") + " " + r.name.padEnd(9) + " " + r.detail);
}
if (failed) console.log(logs.slice(-15).join("\n"));
console.log(failed ? failed + " caso(s) falharam." : "OK: " + results.length + " casos.");
process.exitCode = failed ? 1 : 0;
