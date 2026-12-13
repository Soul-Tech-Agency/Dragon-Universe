// Testa o sorteio e o veredito de terreno dos marcos do Overworld (world_landmarks.js) sem o jogo, num mundo falso parecido
// com o do pack: planícies em retalhos de minecraft:plains, dbe:dirtstone_plains e dbe:dirtstone (mesa com pilares, o
// replace_biomes do pack), florestas em retalhos de minecraft:forest e dbe:west_forest, savana, taiga, deserto, oceano e rios.
// O módulo de verdade roda com os imports trocados por falsos (o @minecraft/server, travel_safety, etc.).
//
//   node tools/test-landmark-draw.mjs                 casos do código atual (taxa da Cápsula e do Torneio, v3, sorteio perto)
//   node tools/test-landmark-draw.mjs --compare REV   também a taxa do código de REV (ex.: 1ba84ca), para o antes/depois
//   --seeds N                                         mundos falsos por marco (padrão 24)
//
// Taxa de aceitação: em cada mundo, o marco é sorteado como no jogo (drawOverworld) e o chão é conferido como na 1ª visita
// (chooseOverworldLevel com SHIFT); se falha, até NEARBY_TRIES sorteios vizinhos sem SHIFT. "aceito" = um deles serviu.
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import url from "node:url";
import { execFileSync } from "node:child_process";

const ROOT = path.resolve(path.dirname(url.fileURLToPath(import.meta.url)), "..");
const FILE = "Dragon Universe_bp/scripts/world_landmarks.js";
const args = process.argv.slice(2);
const opt = (name) => { const i = args.indexOf(name); return i >= 0 ? args[i + 1] : undefined; };
const compareRev = opt("--compare");
const SEEDS = Number(opt("--seeds") ?? 24);

const work = fs.mkdtempSync(path.join(os.tmpdir(), "du-landmarks-"));
const href = (f) => url.pathToFileURL(path.join(work, f)).href;

// ---------------------------------------------------------------- mundo falso
const W = (globalThis.__fakeLandmarks = { props: {}, dim: undefined, tick: 0 });
fs.writeFileSync(path.join(work, "fake-mc.mjs"), `
const W = globalThis.__fakeLandmarks;
const events = new Proxy({}, { get: () => ({ subscribe() {}, unsubscribe() {} }) });
export const world = {
  getDynamicProperty: (k) => W.props[k],
  setDynamicProperty: (k, v) => { if (v === undefined) delete W.props[k]; else W.props[k] = v; },
  getDefaultSpawnLocation: () => ({ x: 0, y: 64, z: 0 }),
  getDimension: () => W.dim,
  getPlayers: () => [],
  getAbsoluteTime: () => 0,
  structureManager: { get: () => undefined },
  get tickingAreaManager() { return W.tam; },
  afterEvents: events, beforeEvents: events,
};
const cancelled = new Set();
let timers = 0;
export const system = {
  get currentTick() { return W.tick; },
  runTimeout: (f) => { const id = ++timers; W.tick++; setImmediate(() => { if (!cancelled.delete(id)) f(); }); return id; },
  clearRun: (id) => cancelled.add(id),
  run: (f) => setImmediate(f),
  runJob: (g) => { setImmediate(function step() { for (let i = 0; i < 5000; i++) if (g.next().done) return; setImmediate(step); }); return 0; },
  clearJob() {},
  afterEvents: events, beforeEvents: events,
};
export class BlockVolume { constructor(a, b) { this.a = a; this.b = b; } }
export class BlockPermutation {}
`);
fs.writeFileSync(path.join(work, "fake-travel.mjs"), `
let n = 0;
export const acquireLoadedArea = async (dim, a, b, label) => {
  if (globalThis.__fakeLandmarks.timeouts > 0) {
    globalThis.__fakeLandmarks.timeouts--;
    const e = new Error(label + ": chunk loading timed out"); e.stage = "loading"; throw e;
  }
  return "area" + n++;
};
export const releaseLoadedArea = () => {};
export const isSafeStanding = () => true;
export const areaReady = () => true;
`);
fs.writeFileSync(path.join(work, "fake-misc.mjs"), `
export const friezaLandmarkEnv = { id: "dbe:frieza_planet" };
export const namekLandmarkEnv = { id: "dbe:namek" };
export const tournaments_data = [{}];
export const addResident = () => {};
export const every = () => 0;
`);

// travel_safety.js de verdade (acquireLoadedArea com o TickingAreaManager), para o caso da saia por faixas
fs.writeFileSync(path.join(work, "travel_real.mjs"), fs.readFileSync(path.join(ROOT, "Dragon Universe_bp/scripts/travel_safety.js"), "utf8").replace(/from "@minecraft\/server"/g, 'from "./fake-mc.mjs"'));

/** Carrega uma versão do módulo (texto) e devolve as funções internas usadas aqui. realTravel: com o travel_safety.js real. */
async function load(source, name, realTravel = false) {
  const text = source
    .replace(/from "@minecraft\/server"/g, 'from "./fake-mc.mjs"')
    .replace(/from "\.\/travel_safety\.js"/, realTravel ? 'from "./travel_real.mjs"' : 'from "./fake-travel.mjs"')
    .replace(/from "\.\/(space_planets|namek_dimension|world_residents)\.js"/g, 'from "./fake-misc.mjs"')
    .replace(/from "\.\/data\/tournaments_data\.js"/, 'from "./fake-misc.mjs"')
    .replace(/from "\.\/core\/scheduler\.js"/, 'from "./fake-misc.mjs"')
    + "\nexport const __t = { scan: typeof scan === 'function' ? scan : undefined, drawOverworld, chooseOverworldLevel, migratePlan, loadPlan, savePlan, SPECS, placeLandmark, drawMissing, skirtJob, reskirt, typeof_redraw: typeof REDRAW_MAX === 'number' ? { min: REDRAW_MIN, max: REDRAW_MAX, tries: typeof REDRAW_NEAR_TRIES === 'number' ? REDRAW_NEAR_TRIES : 1 } : undefined, NEARBY_TRIES, MIN_DIST };\n";
  fs.writeFileSync(path.join(work, name), text);
  return (await import(href(name))).__t;
}

// ruído determinístico
function hash(x, z, s) {
  let h = (x * 374761393 + z * 668265263 + s * 2147483647) | 0;
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
}
function noise(x, z, s) {
  const x0 = Math.floor(x), z0 = Math.floor(z), fx = x - x0, fz = z - z0;
  const u = fx * fx * (3 - 2 * fx), v = fz * fz * (3 - 2 * fz);
  const a = hash(x0, z0, s), b = hash(x0 + 1, z0, s), c = hash(x0, z0 + 1, s), d = hash(x0 + 1, z0 + 1, s);
  return a + (b - a) * u + (c - a) * v + (a - b - c + d) * u * v;
}
const fbm = (x, z, s) => (noise(x, z, s) * 0.6 + noise(x * 2.1, z * 2.1, s + 7) * 0.3 + noise(x * 4.3, z * 4.3, s + 13) * 0.1);

function makeDim(seed, { skipWater = true, getBiome = true, boundedBroken = false, api } = {}) {
  const vanilla = (x, z) => {
    // limiares pelos quantis do fbm (0,369 = 20%, 0,54 = 60%, 0,605 = 75%, 0,63 = 80%, 0,692 = 90%)
    const v = fbm(x / 700, z / 700, seed);
    if (v < 0.369) return "minecraft:ocean"; // 20%
    if (v < 0.54) return "minecraft:plains"; // 40%
    if (v < 0.605) return "minecraft:forest"; // 15%
    if (v < 0.63) return "minecraft:savanna"; // 5%
    if (v < 0.692) return "minecraft:taiga"; // 10%
    return "minecraft:desert"; // 10%
  };
  const biomeAt = (x, z) => {
    const b = vanilla(x, z);
    if (b === "minecraft:plains") {
      // replace_biomes do pack: dbe:dirtstone 60% das planícies (noise 0,1: retalhos maiores), dbe:dirtstone_plains 60% do
      // resto (noise 0,2). O tamanho absoluto dos retalhos é suposição (não há como ler do jogo aqui).
      if (fbm(x / 200, z / 200, seed + 101) < 0.54) return "dbe:dirtstone"; // mesa com pilares
      if (fbm(x / 100, z / 100, seed + 202) < 0.54) return "dbe:dirtstone_plains";
      return fbm(x / 300, z / 300, seed + 303) < 0.2 ? "minecraft:sunflower_plains" : "minecraft:plains";
    }
    if (b === "minecraft:forest") return fbm(x / 100, z / 100, seed + 404) < 0.63 ? "dbe:west_forest" : b; // 80%
    return b;
  };
  const river = (x, z) => Math.abs(fbm(x / 400, z / 400, seed + 505) - 0.5) < 0.012;
  const ground = (x, z) => {
    const b = biomeAt(x, z);
    if (b === "minecraft:ocean") return 48;
    let h = 66 + 12 * (fbm(x / 160, z / 160, seed + 606) - 0.5) + 4 * (noise(x / 40, z / 40, seed + 707) - 0.5);
    if (b === "dbe:dirtstone") {
      h += 4 + Math.floor(fbm(x / 40, z / 40, seed + 808) * 3) * 2; // terraços
      if (hash(x >> 2, z >> 2, seed + 909) < 0.05) h += 16; // pilares de 4x4
    }
    if (b.includes("forest") || b === "minecraft:taiga") h += 8 * (fbm(x / 60, z / 60, seed + 111) - 0.5);
    return Math.round(h);
  };
  const tree = (x, z) => {
    const b = biomeAt(x, z);
    const dense = b.includes("forest") ? 0.35 : b === "minecraft:taiga" ? 0.25 : b === "minecraft:savanna" ? 0.05 : 0.01;
    return hash(x >> 2, z >> 2, seed + 222) < dense;
  };
  /** O bloco da coluna (x, z) na altura y. */
  const typeAt = (x, y, z) => {
    const g = ground(x, z), b = biomeAt(x, z);
    const wet = b === "minecraft:ocean" || river(x, z);
    // no fundo, algas (kelp) até perto da superfície em parte das colunas, como no oceano do teste de 10/12
    if (wet) return y <= g - 1 ? "minecraft:sand" : y === g ? "minecraft:gravel" : y <= 58 && hash(x, z, seed + 333) < 0.3 ? "minecraft:kelp" : y <= 62 ? "minecraft:water" : "minecraft:air";
    if (y < g) return "minecraft:dirt";
    if (y === g) return b === "dbe:dirtstone" ? "dbe:dirtstone" : b === "minecraft:desert" ? "minecraft:sand" : b.startsWith("dbe:") ? "dbe:dirtstone_grass" : "minecraft:grass_block";
    if (tree(x, z)) {
      if (y <= g + 4) return "minecraft:oak_log";
      if (y <= g + 7) return "minecraft:oak_leaves";
    }
    return "minecraft:air";
  };
  const block = (x, y, z) => {
    const t = typeAt(x, y, z);
    return { typeId: t, location: { x, y, z }, isAir: t === "minecraft:air", isLiquid: t === "minecraft:water", isWaterlogged: false, below: () => block(x, y - 1, z), above: () => block(x, y + 1, z) };
  };
  // skipWater: getTopmostBlock que não devolve a água (o 26.70 deu o fundo do mar sob as algas); sem ele, devolve a água
  const top = (x, z) => {
    for (let y = Math.max(ground(x, z) + 8, 64); y > -64; y--) {
      const t = typeAt(x, y, z);
      if (t !== "minecraft:air" && !(skipWater && t === "minecraft:water")) return y;
    }
  };
  // busca pela seed: o ponto mais próximo do bioma; com boundingSize, só dentro da caixa
  const closest = (from, biome, options) => {
    const fx = Math.round(from.x), fz = Math.round(from.z);
    if (biomeAt(fx, fz) === biome) return { x: fx, y: 64, z: fz };
    const step = 16;
    const limit = options?.boundingSize ? options.boundingSize.x / 2 : 4000;
    for (let r = step; r <= limit; r += step) {
      let best;
      for (let i = -r; i <= r; i += step)
        for (const [x, z] of [[fx + i, fz - r], [fx + i, fz + r], [fx - r, fz + i], [fx + r, fz + i]]) {
          if (biomeAt(x, z) !== biome) continue;
          const d = Math.hypot(x - fx, z - fz);
          if (!best || d < best.d) best = { x, z, d };
        }
      if (best) return { x: best.x, y: 64, z: best.z };
    }
    return undefined;
  };
  return {
    id: "minecraft:overworld",
    heightRange: { min: -64, max: 320 },
    biomeAt,
    // boundedBroken: a busca com boundingSize nunca acha nada (o que o log de 10/12 sugere no 26.70: tudo na borda)
    // api: o que a busca do 26.70 pode estar fazendo (teste de 11/12, nenhuma sonda acertou): "h2" nunca devolve a própria
    // origem (a resposta é o vizinho mais próximo da grade, a 16 ou mais); "h1" devolve numa grade de 32 deslocada em 8;
    // "garbage" devolve um ponto a ~300 blocos sem relação com o bioma
    calculateClosestBiomeFromSeed: (from, biome, options) => {
      if (boundedBroken && options?.boundingSize) return undefined;
      if (api === "garbage") {
        const a = hash(Math.round(from.x), Math.round(from.z), seed + 31) * Math.PI * 2;
        return { x: Math.round(from.x + Math.cos(a) * 300), y: 64, z: Math.round(from.z + Math.sin(a) * 300) };
      }
      const nudge = api === "h2" && biomeAt(Math.round(from.x), Math.round(from.z)) === biome;
      const p = nudge ? closest({ x: from.x + 16, z: from.z }, biome, options) : closest(from, biome, options);
      if (!p || api !== "h1") return p;
      const snap = (v) => Math.round((v - 8) / 32) * 32 + 8;
      return { x: snap(p.x), y: 64, z: snap(p.z) };
    },
    getTopmostBlock: ({ x, z }) => { const y = top(x, z); return y === undefined ? undefined : block(x, y, z); },
    getBlock: ({ x, y, z }) => block(x, y, z),
    getBlocks: () => ({ getCapacity: () => 0, getBlockLocationIterator: function* () {} }),
    ...(getBiome ? { getBiome: ({ x, z }) => ({ id: biomeAt(Math.floor(x), Math.floor(z)) }) } : {}),
    getPlayers: () => [],
  };
}

function seeded(s) {
  let a = s >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** Taxa de aceitação de um marco numa versão: SEEDS mundos, cada um com o sorteio do jogo e até NEARBY_TRIES vizinhos. */
const SEARCH_ROUNDS = 4; // sorteios repetidos da busca contínua antes de contar "sem sorteio" (30, 60, 120 s no jogo)
async function acceptance(T, key) {
  const spec = T.SPECS.find((s) => s.key === key);
  const out = { first: 0, nearby: 0, none: 0, noDraw: 0, reasons: {} };
  const center = (s) => ({ x: s.x + spec.size.x / 2, z: s.z + spec.size.z / 2 });
  for (let n = 0; n < SEEDS; n++) {
    W.dim = makeDim(1000 + n * 7919);
    W.props = {};
    const realRandom = Math.random;
    Math.random = seeded(n * 31 + key.length);
    try {
      const plan = { v: 2, spots: {} };
      // Busca contínua, como o jogo (1.7.22): um sorteio que não acha nada é repetido (30/60/120 s depois, aqui na hora),
      // até SEARCH_ROUNDS vezes; só então conta como "sem sorteio". Os marcos do Overworld só no interior dos biomas, e os
      // vizinhos sempre (versões antigas ignoram o 6º argumento e sorteiam como antes).
      let drawn, rounds = 0;
      while (!drawn && rounds++ < SEARCH_ROUNDS) drawn = await T.drawOverworld(spec, plan, W.dim, undefined, undefined, true);
      if (rounds > 1 && drawn) out.redrawn = (out.redrawn ?? 0) + 1;
      if (!drawn) { out.noDraw++; continue; }
      if (drawn.edge) out.edge = (out.edge ?? 0) + 1;
      let level = await T.chooseOverworldLevel(W.dim, spec, drawn);
      if (level.y !== undefined) { out.first++; continue; }
      const why = (level.reason ?? "?").replace(/\d+/g, "N").replace(/;.*/, "");
      out.reasons[why] = (out.reasons[why] ?? 0) + 1;
      let ok = false;
      for (let k = 0; k < T.NEARBY_TRIES && !ok; k++) {
        const alt = await T.drawOverworld(spec, plan, W.dim, center(drawn), undefined, true);
        if (!alt) continue;
        level = await T.chooseOverworldLevel(W.dim, spec, alt, 0);
        ok = level.y !== undefined;
      }
      if (ok) out.nearby++;
      else out.none++;
    } finally {
      Math.random = realRandom;
    }
  }
  out.rate = Math.round((100 * (out.first + out.nearby)) / SEEDS);
  return out;
}
const LANDS = ["minecraft:plains", "minecraft:sunflower_plains", "minecraft:forest", "minecraft:birch_forest", "minecraft:savanna", "minecraft:taiga", "dbe:dirtstone_plains", "dbe:west_forest"];
const fmt = (r) => r.rate + "% (borda " + (r.edge ?? 0) + ", " + r.first + " na 1ª, " + r.nearby + " em vizinho, " + r.none + " rejeitados, " + r.noDraw + " sem sorteio" + (r.redrawn ? ", " + r.redrawn + " achados ao repetir o sorteio" : "") + ") motivos: " + JSON.stringify(r.reasons);

const results = [];
const check = (name, ok, detail) => results.push({ name, ok, detail });
const warn = console.warn, log = console.log;
const quiet = () => { console.warn = () => {}; console.log = () => {}; };
const loud = () => { console.warn = warn; console.log = log; };

try {
  quiet();
  const now = await load(fs.readFileSync(path.join(ROOT, FILE), "utf8"), "now.mjs");
  const before = compareRev ? await load(execFileSync("git", ["show", compareRev + ":" + FILE], { cwd: ROOT, encoding: "utf8", maxBuffer: 1 << 26 }), "before.mjs") : undefined;

  // ------------------------------------------------------------ taxa de aceitação
  const rates = {};
  for (const key of ["capsule_corp", "martial_arts_tournament"]) {
    const after = await acceptance(now, key);
    rates[key] = { after };
    if (before) rates[key].before = await acceptance(before, key);
  }
  loud();
  for (const [key, r] of Object.entries(rates)) {
    if (r.before) log("  " + key.padEnd(24) + " antes  " + fmt(r.before));
    log("  " + key.padEnd(24) + " depois " + fmt(r.after));
  }
  quiet();
  for (const [key, r] of Object.entries(rates))
    // sem piora contra o antes (igual vale: o antes já pode estar em 100%)
    check("taxa " + key, r.after.rate >= 50 && (!r.before || r.after.rate >= r.before.rate), r.after.rate + "%" + (r.before ? " (antes " + r.before.rate + "%)" : ""));

  // ------------------------------------------------------------ oceano com algas e borda do bioma (falha 6 do teste de 10/12)
  {
    const spec = now.SPECS.find((s) => s.key === "red_ribbon_tower");
    // procura um oceano e uma borda planície/deserto num mundo falso
    const dim = makeDim(1000);
    let ocean, edge;
    for (let x = -3000; x <= 3000 && !(ocean && edge); x += 32)
      for (let z = -3000; z <= 3000 && !(ocean && edge); z += 32) {
        const b = (dx, dz) => dim.biomeAt(x + dx, z + dz);
        if (!ocean && [0, 32, 64].every((d) => b(d, 0) === "minecraft:ocean" && b(0, d) === "minecraft:ocean" && b(d, d) === "minecraft:ocean")) ocean = { x, z };
        if (!edge && b(0, 0) === "minecraft:desert" && b(spec.size.x - 1, 0) === "minecraft:desert" && b(0, spec.size.z - 1) === "minecraft:desert" && b(16, 16) === "minecraft:desert" && [b(-48, 16), b(-40, 16)].every((v) => LANDS.includes(v))) edge = { x: x - 18, z };
      }
    const run = async (T, d, at) => { W.dim = d; return T.chooseOverworldLevel(d, spec, at, 0); };
    const nowOcean = await run(now, makeDim(1000), ocean);
    const oldOcean = before ? await run(before, makeDim(1000), ocean) : undefined;
    // o agora tem de recusar; o antes só aparece no detalhe (uma revisão que já recusava também está certa)
    check("oceano com algas", nowOcean.y === undefined && /water/.test(nowOcean.reason),
      "agora: " + (nowOcean.reason ?? "aceito y " + nowOcean.y) + (oldOcean ? "; antes: " + (oldOcean.reason ?? "aceito em y " + oldOcean.y + " (fundo do mar)") : ""));
    const withWater = await run(now, makeDim(1000, { skipWater: false }), ocean);
    check("oceano sem algas", withWater.y === undefined && /water/.test(withWater.reason), withWater.reason ?? "aceito");
    if (edge) {
      const nowEdge = await run(now, makeDim(1000), edge);
      const noApi = await run(now, makeDim(1000, { getBiome: false }), edge);
      check("borda do bioma", nowEdge.y === undefined && /in its biomes/.test(nowEdge.reason) && noApi.y !== undefined,
        "com getBiome: " + (nowEdge.reason ?? "aceito") + "; sem getBiome (API antiga): " + (noApi.reason ?? "aceito, como antes"));
    } else check("borda do bioma", false, "nenhuma borda achada no mundo falso");
  }

  // ------------------------------------------------------------ busca limitada que nunca acha (falha 7 do teste de 10/12)
  {
    const edgesOf = async (T) => {
      let edge = 0, interior = 0;
      for (let n = 0; n < 8; n++) {
        W.dim = makeDim(1000 + n * 7919, { boundedBroken: true });
        const realRandom = Math.random;
        Math.random = seeded(9000 + n);
        try {
          const d = await T.drawOverworld(T.SPECS.find((x) => x.key === "red_ribbon_tower"), { v: 3, spots: {} }, W.dim);
          if (d?.edge) edge++;
          else if (d) interior++;
        } finally {
          Math.random = realRandom;
        }
      }
      return { edge, interior };
    };
    const fresh = await load(fs.readFileSync(path.join(ROOT, FILE), "utf8"), "fresh.mjs");
    const n = await edgesOf(fresh);
    const old = compareRev ? await edgesOf(await load(execFileSync("git", ["show", compareRev + ":" + FILE], { cwd: ROOT, encoding: "utf8", maxBuffer: 1 << 26 }), "fresh_before.mjs")) : undefined;
    // sem piora contra o antes (uma revisão que já achava o interior também está certa)
    check("busca limitada quebrada", n.interior >= 6 && (!old || n.interior >= Math.min(old.interior, 8)),
      "Red Ribbon, 8 mundos: " + n.interior + " dentro do bioma, " + n.edge + " na borda" + (old ? " (antes: " + old.interior + " dentro, " + old.edge + " na borda)" : ""));
  }

  // ------------------------------------------------------------ busca da seed com outra precisão (teste de 11/12: 0/N sondas)
  {
    const drawsOf = async (T, api, key) => {
      let edge = 0, interior = 0, none = 0;
      for (let n = 0; n < 8; n++) {
        W.dim = makeDim(3000 + n * 7919, { api });
        const realRandom = Math.random;
        Math.random = seeded(9100 + n);
        try {
          const d = await T.drawOverworld(T.SPECS.find((x) => x.key === key), { v: 3, spots: {} }, W.dim);
          if (d?.edge) edge++;
          else if (d) interior++;
          else none++;
        } finally {
          Math.random = realRandom;
        }
      }
      return { edge, interior, none };
    };
    const src = fs.readFileSync(path.join(ROOT, FILE), "utf8");
    const before = compareRev && execFileSync("git", ["show", compareRev + ":" + FILE], { cwd: ROOT, encoding: "utf8", maxBuffer: 1 << 26 });
    for (const api of ["h1", "h2"]) {
      const n = await drawsOf(await load(src, "api_" + api + ".mjs"), api, "red_ribbon_tower");
      const old = before ? await drawsOf(await load(before, "api_" + api + "_before.mjs"), api, "red_ribbon_tower") : undefined;
      check("busca " + api, n.interior >= 6 && (!old || old.interior < n.interior),
        "Red Ribbon, 8 mundos: " + n.interior + " dentro do bioma, " + n.edge + " na borda" + (old ? " (antes: " + old.interior + " dentro, " + old.edge + " na borda)" : ""));
    }
    // respostas sem relação: a calibração diz que a busca não serve, e o sorteio ainda termina (borda), sem travar
    const logs = [];
    const realWarn = console.warn;
    console.warn = (...a) => logs.push(a.join(" "));
    let g;
    try {
      g = await drawsOf(await load(src, "api_garbage.mjs"), "garbage", "red_ribbon_tower");
    } finally {
      console.warn = realWarn;
    }
    check("busca sem relação", g.none + g.edge + g.interior === 8 && logs.some((l) => /cannot tell inside from outside/.test(l)),
      g.interior + " dentro, " + g.edge + " na borda, " + g.none + " sem ponto; aviso de busca inútil: " + logs.some((l) => /cannot tell inside from outside/.test(l)));
  }

  // ------------------------------------------------------------ mundo existente com todos os pontos na borda (Arquiteto, a8a52b6)
  {
    // nenhum marco faltando: nenhum sorteio, e antes a calibração nunca rodava; o scan calibra a partir de um ponto de borda
    W.dim = makeDim(5151, { api: "h2" });
    W.props = { "dbe:martial_arts_mode": "relative" };
    const fresh = await load(fs.readFileSync(path.join(ROOT, FILE), "utf8"), "border_world.mjs");
    const spots = {};
    for (const spec of fresh.SPECS) spots[spec.key] = { x: 100000, z: 100000, placed: true };
    // a borda: o canto é um ponto do bioma achado de fora (como drawOverworld fazia)
    const edge = (key, biome) => {
      const p = W.dim.calculateClosestBiomeFromSeed({ x: 3000, y: 64, z: key.length * 400 }, biome);
      spots[key] = { x: p.x, z: p.z, edge: true };
    };
    edge("capsule_corp", "minecraft:plains");
    edge("martial_arts_tournament", "minecraft:plains");
    edge("yamcha_house", "minecraft:desert");
    W.props["dbe:world_landmarks"] = JSON.stringify({ v: 3, spots });
    const logs = [];
    const realWarn = console.warn, realLog = console.log;
    console.warn = console.log = (...a) => logs.push(a.join(" "));
    try {
      for (let i = 0; i < 40 && !logs.some((l) => /dropped before any check/.test(l)); i++) {
        fresh.scan();
        await new Promise((r) => setTimeout(r, 20));
      }
    } finally {
      console.warn = realWarn;
      console.log = realLog;
    }
    const calibrated = logs.some((l) => /calibrating from it/.test(l)) && logs.some((l) => /probe tolerance now \d+/.test(l));
    const dropped = logs.filter((l) => /biome-border spot .* dropped before any check/.test(l)).length;
    check("bordas antigas", calibrated && dropped === 3, "calibrou pelo ponto de borda: " + calibrated + "; bordas descartadas " + dropped + "/3");
    await new Promise((r) => setTimeout(r, 300)); // o sorteio que o scan começou termina antes do próximo caso
  }

  // ------------------------------------------------------------ sem interior perto: a busca continua, com espera crescente
  {
    // deserto só em faixas de 40 blocos (nenhuma pegada da Casa do Yamcha cabe inteira com a margem): nada de borda, nada de água
    const thin = makeDim(77);
    const biomeAt = (x, z) => (((Math.floor(x / 40) % 6) + 6) % 6 === 0 ? "minecraft:desert" : "minecraft:ocean");
    const closest = (from, biome) => {
      if (biome !== "minecraft:desert") return undefined;
      if (biomeAt(Math.round(from.x), 0) === biome) return { x: Math.round(from.x), y: 64, z: Math.round(from.z) };
      const k = Math.round((from.x - 20) / 240);
      return { x: k * 240 + (from.x < k * 240 ? 0 : 39), y: 64, z: Math.round(from.z) };
    };
    W.dim = { ...thin, biomeAt, calculateClosestBiomeFromSeed: closest, getBiome: ({ x, z }) => ({ id: biomeAt(Math.floor(x), Math.floor(z)) }) };
    W.props = {};
    const fresh = await load(fs.readFileSync(path.join(ROOT, FILE), "utf8"), "searching.mjs");
    const spec = fresh.SPECS.find((x) => x.key === "yamcha_house");
    const plan = { v: 3, spots: {} };
    const realRandom = Math.random;
    Math.random = seeded(4242);
    const logs = [];
    const realWarn = console.warn;
    console.warn = (...a) => logs.push(a.join(" "));
    try {
      for (let t = 0; t < 3; t++) await fresh.drawMissing(spec, plan);
    } finally {
      console.warn = realWarn;
      Math.random = realRandom;
    }
    const saved = JSON.parse(W.props["dbe:world_landmarks"] ?? "{}");
    const waits = logs.filter((l) => /still searching/.test(l)).map((l) => Number(/next draw in (\d+) s/.exec(l)?.[1]));
    check("busca continua", !plan.spots.yamcha_house && saved.searching?.yamcha_house?.draws === 3 && waits.length === 3 && waits[0] < waits[1] && waits[1] < waits[2],
      "sem ponto: " + !plan.spots.yamcha_house + "; salvo: " + JSON.stringify(saved.searching) + "; esperas " + waits.join(", ") + " s");
  }

  // ------------------------------------------------------------ vizinho com timeout de carga (falha 7)
  {
    const spec = now.SPECS.find((x) => x.key === "martial_arts_tournament");
    W.dim = makeDim(1000);
    const plan = { v: 3, spots: { martial_arts_tournament: { x: 300, z: 300, nearby: { k: 0, reason: "ground uneven by 21 blocks (max 10)" } } } };
    const spot = plan.spots.martial_arts_tournament;
    const realRandom = Math.random;
    Math.random = seeded(4242);
    W.timeouts = 99; // toda carga dá timeout
    const ks = [];
    for (let i = 0; i < 3; i++) {
      await now.placeLandmark(W.dim, spec, spot, plan);
      ks.push(spot.nearby?.k);
    }
    const kept = !!plan.spots.martial_arts_tournament && spot.nearby?.timeouts === 3;
    await now.placeLandmark(W.dim, spec, spot, plan); // 4º timeout: agora conta como rejeição deste vizinho
    const counted = spot.nearby?.k === 1;
    W.timeouts = 0;
    Math.random = realRandom;
    check("vizinho com timeout", ks.join() === "0,0,0" && kept && counted, "k depois de 3 timeouts: " + ks.join(",") + "; no 4º: k " + spot.nearby?.k);
  }

  // ------------------------------------------------------------ item b: limites e saia com o chão do lugar
  {
    const cap = now.SPECS.find((x) => x.key === "capsule_corp"), mar = now.SPECS.find((x) => x.key === "martial_arts_tournament");
    // o followUp da saia só pega uma saia começada por uma colocação (skirtTiles); Cápsula já colocada antes: nada
    const old = { x: 0, z: 0, y: 70, placed: true };
    const limits = cap.maxRange === 14 && mar.maxRange === 10 && cap.skirt?.width === 8 && mar.skirt === cap.skirt && !cap.followUp.pending(old) && !mar.followUp.pending(old);
    check("item b: limites", limits, "Cápsula " + cap.maxRange + ", Torneio " + mar.maxRange + ", saia " + JSON.stringify(cap.skirt) + ", followUp numa Cápsula já colocada: " + cap.followUp.pending(old));
    // saia ao redor da Cápsula com piso em y=70 sobre chão natural em y=64 (dbe:dirtstone_grass sobre dbe:dirtstone);
    // uma coluna com água, uma com folha e uma com bloco de jogador (baú) no chão: ficam como estão
    const blocks = new Map(), K = (x, y, z) => x + "," + y + "," + z;
    const spot = { x: 0, z: 0, y: 70 };
    const inside = (x, z) => x >= 0 && x < cap.size.x && z >= 0 && z < cap.size.z;
    const special = { "-3,10": "minecraft:water", "-3,20": "minecraft:oak_leaves", "-3,30": "minecraft:chest" };
    const typeAt = (x, y, z) => {
      const k = K(x, y, z);
      if (blocks.has(k)) return blocks.get(k);
      if (inside(x, z)) return y <= 70 ? "minecraft:smooth_stone" : "minecraft:air";
      if (y === 64 && special[x + "," + z]) return special[x + "," + z];
      return y > 64 ? "minecraft:air" : y === 64 ? "dbe:dirtstone_grass" : "dbe:dirtstone";
    };
    const block = (x, y, z) => { const t = typeAt(x, y, z); return { typeId: t, location: { x, y, z }, isAir: t === "minecraft:air", isLiquid: /water/.test(t), below: () => block(x, y - 1, z), above: () => block(x, y + 1, z), setType: (n) => blocks.set(K(x, y, z), n) }; };
    const dim = { getBlock: ({ x, y, z }) => block(x, y, z), getPlayers: () => [] };
    const job = now.skirtJob(dim, cap, spot);
    while (!job.next().done);
    // na linha z = 50, a oeste da Cápsula (x = -1 ... -8): o topo desce de 69 a 62; abaixo de 64 (d >= 7) não há nada a pôr
    const col = (x, z) => { const out = []; for (let y = 65; y <= 70; y++) out.push(typeAt(x, y, z)); return out; };
    let ramp = true;
    for (let d = 1; d <= 8; d++) {
      const t = 70 - d, c = col(-d, 50);
      for (let y = 65; y <= 70; y++) {
        const want = y > t ? "minecraft:air" : y === t ? "dbe:dirtstone_grass" : "dbe:dirtstone";
        if (c[y - 65] !== want) ramp = false;
      }
    }
    const untouched = ["-3,10", "-3,20", "-3,30"].every((k) => { const [x, z] = k.split(",").map(Number); return [65, 66, 67].every((y) => typeAt(x, y, z) === "minecraft:air"); });
    const onlyAir = [...blocks.keys()].every((k) => { const [x, y, z] = k.split(",").map(Number); return !inside(x, z) && y > 64; });
    check("item b: saia", ramp && untouched && onlyAir && blocks.size > 0, "rampa 1 por 1 com o bloco do chão: " + ramp + "; água/folha/baú intactos: " + untouched + "; só ar fora da área: " + onlyAir + " (" + blocks.size + " blocos)");
  }

  // ------------------------------------------------------------ saia por faixas com um TickingAreaManager pequeno (Sentinela 2)
  {
    const R = await load(fs.readFileSync(path.join(ROOT, FILE), "utf8"), "real_travel.mjs", true);
    const T2 = await import(href("travel_real.mjs"));
    const cap = R.SPECS.find((x) => x.key === "capsule_corp");
    const CAP = 30;
    const loaded = new Map(); // "cx,cz" -> referências
    const chunksOf = ({ from, to }) => { const out = []; for (let cx = Math.floor(Math.min(from.x, to.x) / 16); cx <= Math.floor(Math.max(from.x, to.x) / 16); cx++) for (let cz = Math.floor(Math.min(from.z, to.z) / 16); cz <= Math.floor(Math.max(from.z, to.z) / 16); cz++) out.push(cx + "," + cz); return out; };
    const areas = new Map();
    let maxArea = 0, creates = 0;
    W.tam = {
      maxChunkCount: CAP,
      get chunkCount() { let n = 0; for (const c of areas.values()) n += c.length; return n; },
      hasCapacity(o) { return this.chunkCount + chunksOf(o).length <= CAP; },
      createTickingArea(id, o) {
        creates++;
        if (W.failArea?.(o)) return Promise.reject(new Error("falha de teste"));
        const c = chunksOf(o);
        if (this.chunkCount + c.length > CAP) return Promise.reject(new Error("over capacity"));
        maxArea = Math.max(maxArea, c.length);
        areas.set(id, c);
        for (const k of c) loaded.set(k, (loaded.get(k) ?? 0) + 1);
        return Promise.resolve();
      },
      removeTickingArea(id) { for (const k of areas.get(id) ?? []) loaded.set(k, loaded.get(k) - 1); areas.delete(id); },
    };
    const blocks = new Map(), K = (x, y, z) => x + "," + y + "," + z;
    const inside = (x, z) => x >= 0 && x < cap.size.x && z >= 0 && z < cap.size.z;
    const typeAt = (x, y, z) => blocks.get(K(x, y, z)) ?? (inside(x, z) ? (y <= 70 ? "minecraft:smooth_stone" : "minecraft:air") : y > 64 ? "minecraft:air" : y === 64 ? "minecraft:grass_block" : "minecraft:dirt");
    const isLoaded = (x, z) => (loaded.get(Math.floor(x / 16) + "," + Math.floor(z / 16)) ?? 0) > 0;
    const block = (x, y, z) => {
      if (!isLoaded(x, z)) { const e = new Error("LocationInUnloadedChunk"); e.name = "LocationInUnloadedChunkError"; throw e; }
      const t = typeAt(x, y, z);
      return { typeId: t, location: { x, y, z }, isAir: t === "minecraft:air", isLiquid: false, below: () => block(x, y - 1, z), above: () => block(x, y + 1, z), setType: (n) => blocks.set(K(x, y, z), n) };
    };
    const dim = { id: "minecraft:overworld", getBlock: ({ x, y, z }) => block(x, y, z), isChunkLoaded: ({ x, z }) => isLoaded(x, z), getPlayers: () => [] };
    // antes: uma área só para a saia toda
    const whole = chunksOf({ from: { x: -8, z: -8 }, to: { x: cap.size.x + 7, z: cap.size.z + 7 } }).length;
    let wholeError = "";
    try { await T2.acquireLoadedArea(dim, { x: -8, y: 70, z: -8 }, { x: cap.size.x + 7, y: 70, z: cap.size.z + 7 }, "uma área"); } catch (e) { wholeError = String(e.message); }
    check("saia: uma área só (antes)", whole > CAP && /capacity exceeded/.test(wholeError), whole + " chunks numa área; " + wholeError.slice(0, 90));
    // agora: por faixas
    const spot = { x: 0, z: 0, y: 70, placed: false };
    creates = 0;
    const okLogs = [];
    const ll = console.log; console.log = (...a) => okLogs.push(a.join(" "));
    const ok = await R.reskirt(dim, cap, spot);
    console.log = ll;
    const capAreas = creates;
    const ramp = [1, 2, 3, 4, 5, 6].every((d) => typeAt(-d, 70 - d, 50) === "minecraft:grass_block" && typeAt(-d, 70 - d + 1, 50) === "minecraft:air");
    // o Torneio: 8 faixas com saia (a do meio, toda dentro da pegada, não pede área)
    creates = 0;
    const mar = R.SPECS.find((x) => x.key === "martial_arts_tournament");
    const marOk = await R.reskirt(dim, mar, { x: 0, z: 0, y: 70, placed: false });
    const marAreas = creates;
    check("saia: por faixas", ok && spot.skirt === 1 && spot.skirtTiles === undefined && maxArea <= 25 && W.tam.chunkCount === 0 && ramp && blocks.size > 0 &&
      capAreas === 12 && okLogs.some((l) => l.includes("skirt done (12 strip(s))")) && marOk && marAreas === 8,
      "áreas pedidas: Cápsula " + capAreas + " (das 16 da grade, 4 inteiras dentro da pegada puladas), Torneio " + marAreas + " (das 9); feita " + ok + ", maior área " + maxArea + " chunks (limite " + CAP + "), áreas abertas no fim " + W.tam.chunkCount + ", rampa " + ramp + ", " + blocks.size + " blocos");
    // uma faixa falha: fica pendente, o resto é feito; o followUp espera e depois termina só ela
    blocks.clear();
    const spot2 = { x: 0, z: 0, y: 70, placed: true };
    let failOnce = true;
    W.failArea = (o) => { if (failOnce && o.from.x <= 40 && o.to.x >= 40 && o.from.z <= 100 && o.to.z >= 100) { failOnce = false; return true; } return false; };
    const logs = [];
    const lw = console.warn; console.warn = (...a) => logs.push(a.join(" "));
    const first = await R.reskirt(dim, cap, spot2);
    console.warn = lw;
    const left = spot2.skirtTiles && spot2.skirt === undefined;
    const doneFirst = spot2.skirtTiles?.length; // 11 com saia (as 4 de dentro não entram na lista)
    const waits = !cap.followUp.pending(spot2);
    W.tick += 601;
    const due = cap.followUp.pending(spot2);
    creates = 0;
    await cap.followUp.run(spot2, dim);
    W.failArea = undefined;
    check("saia: faixa falha", first === false && left && doneFirst === 11 && waits && due && creates === 1 && spot2.skirt === 1 && spot2.skirtTiles === undefined && logs.some((l) => /skirt not finished, 1 of 12 strip\(s\) left \(tried again when a player comes near\)/.test(l)),
      "1ª vez: " + first + " (" + doneFirst + " faixas feitas e gravadas em skirtTiles, saia ainda não marcada); espera antes de tentar de novo " + waits + ", depois " + due + "; na 2ª, " + creates + " área(s) nova(s); log: " + (logs[0] ?? "").slice(0, 120));
    W.tam = undefined;
  }

  // ------------------------------------------------------------ v3: zera none e contadores dos não colocados, placed intacto
  {
    const PROP = "dbe:world_landmarks";
    const placed = { x: 1200, z: -900, y: 70, placed: true, rejects: 3, tries: 1, garrisonKills: { 0: [5] }, garrisonPad: 1, garrisonAt: 9 };
    const v2 = {
      v: 2,
      spots: {
        red_ribbon_tower: placed,
        capsule_corp: { none: true, rejects: 12, lastReject: "ground uneven by 14 blocks (max 10)" },
        martial_arts_tournament: { x: 2000, z: 300, rejects: 5, tries: 2, lastReject: "water", waits: 1, edge: true },
      },
      rejects: { piccolo_house: 2 },
      lastRejects: { piccolo_house: "x" },
      redrawNear: { piccolo_house: { x: 1, z: 2 } },
    };
    W.props = { [PROP]: JSON.stringify(v2) };
    const plan = now.loadPlan();
    const saved = JSON.parse(W.props[PROP]);
    const again = now.loadPlan();
    const ok = saved.v === 3 && !saved.spots.capsule_corp && JSON.stringify(saved.spots.red_ribbon_tower) === JSON.stringify(placed) &&
      JSON.stringify(saved.spots.martial_arts_tournament) === JSON.stringify({ x: 2000, z: 300, edge: true }) &&
      !saved.rejects && !saved.lastRejects && !saved.redrawNear && JSON.stringify(again) === JSON.stringify(saved) && plan.v === 3;
    check("v3", ok, "salvo: " + JSON.stringify(saved));
    // um plano v3 não é migrado de novo
    W.props = { [PROP]: JSON.stringify({ v: 3, spots: { capsule_corp: { none: true, rejects: 12 } } }) };
    const v3 = now.loadPlan();
    check("v3 idempotente", v3.spots.capsule_corp?.none === true, JSON.stringify(v3));
  }

  // ------------------------------------------------------------ sorteio perto do ponto rejeitado
  {
    const spec = now.SPECS.find((s) => s.key === "capsule_corp");
    const center = (s) => ({ x: s.x + spec.size.x / 2, z: s.z + spec.size.z / 2 });
    const realRandom = Math.random;
    const dNear = [], dOld = [];
    let rejectedNear = 0, fallback = 0, nearTries = 0;
    for (let n = 0; n < 12; n++) {
      Math.random = seeded(7000 + n);
      // 1) um ponto no oceano: os vizinhos não acham bioma, a rejeição grava redrawNear
      const ocean = makeDim(1000 + n * 7919);
      W.dim = { ...ocean, calculateClosestBiomeFromSeed: () => undefined };
      const bad = { x: 1500 + n * 37, z: -1200 };
      const plan = { v: 3, spots: { capsule_corp: { ...bad, nearby: { k: now.NEARBY_TRIES - 1, reason: "water on 80% of the ground (max 10%)" } } } };
      await now.placeLandmark(W.dim, spec, plan.spots.capsule_corp, plan);
      const near = plan.redrawNear?.capsule_corp;
      if (near && !plan.spots.capsule_corp && plan.rejects.capsule_corp === 1) rejectedNear++;
      // 2) o próximo sorteio, no mundo normal: perto do ponto rejeitado
      W.dim = ocean;
      W.props = {};
      // até REDRAW_NEAR_TRIES sorteios perto (um por scan no jogo), cada um mais longe, antes de qualquer lugar
      for (let t = 0; t < now.typeof_redraw.tries && !plan.spots.capsule_corp; t++) {
        if (t) nearTries++;
        await now.drawMissing(spec, plan);
      }
      const drawn = plan.spots.capsule_corp;
      if (drawn && near) dNear.push(Math.hypot(center(drawn).x - near.x, center(drawn).z - near.z));
      if (plan.redrawNear) fallback++;
      // a regra antiga (qualquer lugar do anel) para comparar
      const any = await now.drawOverworld(spec, { v: 3, spots: {} }, W.dim);
      if (any && near) dOld.push(Math.hypot(center(any).x - near.x, center(any).z - near.z));
    }
    const med = (a) => { const b = [...a].sort((x, y) => x - y); return Math.round(b[b.length >> 1] ?? NaN); };
    // o sorteio vai de REDRAW_MIN a REDRAW_MAX até o 1º ponto do bioma, e o centro entra no bioma até 2,5 meias-diagonais
    const half = Math.hypot(spec.size.x, spec.size.z) / 2 + 24;
    const limit = now.typeof_redraw.max * now.typeof_redraw.tries + 2.5 * half + 200;
    const ok = rejectedNear === 12 && dNear.length === 12 && Math.max(...dNear) <= limit && med(dNear) < med(dOld) && fallback === 0;
    check("sorteio perto", ok, "rejeições com redrawNear " + rejectedNear + "/12; distância do ponto rejeitado: mediana " + med(dNear) + " (máx " + Math.round(Math.max(...dNear)) + ", limite " + Math.round(limit) + "), regra antiga " + med(dOld) + "; sorteios perto além do 1º: " + nearTries);
    // sem bioma perto: cai para qualquer lugar, e redrawNear sai do plano
    W.dim = { ...makeDim(42), calculateClosestBiomeFromSeed: (from, biome, o) => (Math.hypot(from.x - 5000, from.z) < 1500 ? undefined : makeDim(42).calculateClosestBiomeFromSeed(from, biome, o)) };
    const plan2 = { v: 3, spots: {}, rejects: { capsule_corp: 2 }, redrawNear: { capsule_corp: { x: 5000, z: 0 } } };
    const saved2 = [];
    for (let t = 0; t < now.typeof_redraw.tries && !plan2.spots.capsule_corp; t++) {
      await now.drawMissing(spec, plan2);
      saved2.push(JSON.parse(W.props["dbe:world_landmarks"] ?? "{}").redrawNear?.capsule_corp?.n ?? "-");
    }
    Math.random = realRandom;
    check("sem bioma perto", !!plan2.spots.capsule_corp && !plan2.redrawNear && plan2.spots.capsule_corp.rejects === 2, JSON.stringify(plan2.spots.capsule_corp) + "; redrawNear.n salvo a cada sorteio: " + saved2.join(","));
  }
} finally {
  loud();
}

let failed = 0;
for (const r of results) {
  if (!r.ok) failed++;
  console.log((r.ok ? "ok    " : "FALHOU") + " " + r.name.padEnd(30) + " " + r.detail);
}
fs.rmSync(work, { recursive: true, force: true });
console.log(failed ? failed + " caso(s) falharam." : "OK: " + results.length + " casos.");
process.exitCode = failed ? 1 : 0;
