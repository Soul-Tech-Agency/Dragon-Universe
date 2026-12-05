// Testa a volta do Planeta do Bills (restoreTree de Dragon Universe_bp/scripts/bills_planet.js, migração para a versão 3)
// sem o jogo: um @minecraft/server falso, as estruturas de verdade e um mundo em memória montado para cada caso.
// As peças sem a árvore (as da 1.7.19/1.7.20) saem do git (c68176b); as com a árvore são as do pack.
// Casos:
//   palace      1.7.20: ilha sem árvore + palácio, version 2, 4 blocos de jogador -> igual à ilha original menos esses 4
//   v2          ilha sem árvore, sem palácio, version 2, blocos de jogador -> igual menos os blocos de jogador
//   E           migração v2 interrompida: ilha sem árvore, version undefined -> 9.780 restauradas, 0 diferenças
//   E-half      v2 interrompida no meio: peças 1, 3 e 5 sem árvore, 2 e 4 com ela -> 0 diferenças
//   cut-player  1.7.18 com 60% da árvore cortada à mão, version undefined -> nada restaurado
//   cut-158     1.7.18 com a árvore inteira e 158 células cortadas à mão (caso da Sentinela) -> nada muda
//   tree-v1     1.7.18 intacto -> nada muda
// Todo caso roda 2 vezes: a 2ª não pode trocar nenhum bloco (idempotente).
// Uso: node tools/test-bills-restore.mjs   (sai com código 1 se algum caso falhar)
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import url from "node:url";
import { execFileSync } from "node:child_process";
import { readMcstructure, structureParts } from "./mcstructure.mjs";

const ROOT = path.resolve(path.dirname(url.fileURLToPath(import.meta.url)), "..");
const BP = path.join(ROOT, "Dragon Universe_bp");
const STRUCT = path.join(BP, "structures", "dbe", "bills_planet");
const TREELESS_REV = "c68176b"; // "Palácio do Bills 1: peças da ilha sem a árvore central"
const work = fs.mkdtempSync(path.join(os.tmpdir(), "du-bills-"));

fs.writeFileSync(path.join(work, "fake-mc.mjs"), `
export const store = globalThis.__fakeBills = globalThis.__fakeBills ?? { props: {}, structures: {} };
export class BlockPermutation {
  constructor(id, states = {}) { this.type = { id }; this.states = states; }
  static resolve(id, states = {}) { return new BlockPermutation(id, states); }
  getAllStates() { return { ...this.states }; }
  matches(id, states = {}) { return id === this.type.id && Object.entries(states).every(([k, v]) => this.states[k] === v); }
}
export const world = {
  getDynamicProperty: (k) => store.props[k],
  setDynamicProperty: (k, v) => { store.props[k] = v; },
  structureManager: { get: (id) => store.structures[id] },
};
`);
const source = fs.readFileSync(path.join(BP, "scripts", "bills_planet.js"), "utf8")
  .replace(/import \* as mc from "@minecraft\/server";/, 'import * as mc from "./fake-mc.mjs";')
  .replace(/import \{ createSpaceArena \} from "\.\/space_arena\.js";/, "let CFG; const createSpaceArena = (c) => { CFG = c; }; export const cfg = () => CFG;")
  .replace(/"\.\/data\/bills_tree_cells\.js"/, JSON.stringify(url.pathToFileURL(path.join(BP, "scripts", "data", "bills_tree_cells.js")).href));
fs.writeFileSync(path.join(work, "bills_planet.mjs"), source);
const mc = await import(url.pathToFileURL(path.join(work, "fake-mc.mjs")).href);
const C = (await import(url.pathToFileURL(path.join(work, "bills_planet.mjs")).href)).cfg();
const { BILLS_TREE_RUNS } = await import(url.pathToFileURL(path.join(BP, "scripts", "data", "bills_tree_cells.js")).href);

function structure(buf) {
  const s = structureParts((() => { const f = path.join(work, "s.mcstructure"); fs.writeFileSync(f, buf); return readMcstructure(f); })());
  const pal = s.palette.v.items.map((e) => {
    const o = Object.fromEntries(e.map(([k, n]) => [k.v, n]));
    return new mc.BlockPermutation(o.name.v.v, Object.fromEntries(o.states.v.map(([k, n]) => [k.v, n.v?.v ?? n.v])));
  });
  const [, sy, sz] = s.size;
  return { size: s.size, getBlockPermutation: ({ x, y, z }) => { const i = s.layers[0][(x * sy + y) * sz + z]; return i >= 0 ? pal[i] : undefined; }, getIsWaterlogged: () => false };
}
const island = C.pieces.filter((p) => !p.retired);
const withTree = island.map((p) => structure(fs.readFileSync(path.join(STRUCT, p.id.split("/")[1] + ".mcstructure"))));
const treeless = island.map((p) => structure(execFileSync("git", ["show", TREELESS_REV + ":Dragon Universe_bp/structures/dbe/bills_planet/" + p.id.split("/")[1] + ".mcstructure"], { cwd: ROOT, maxBuffer: 1 << 26 })));
const palace = Object.fromEntries(C.pieces.filter((p) => p.retired).map((p) => [p.id, structure(fs.readFileSync(path.join(STRUCT, p.id.split("/")[1] + ".mcstructure")))]));
island.forEach((p, i) => (mc.store.structures[p.id] = withTree[i]));
Object.assign(mc.store.structures, palace);

const k = (x, y, z) => x + "," + y + "," + z;
const PLAYER = [[-5, 150, 0, "minecraft:chest"], [20, 142, 30, "minecraft:stone"], [0, 141, 0, "minecraft:stone"], [-20, 141, 0, "minecraft:stone"]];

function run(name, { pieces, palacePlaced = false, version, player = false, cut = false, cutCount }) {
  const W = new Map();
  const place = (s, p) => { const [sx, sy, sz] = s.size; for (let x = 0; x < sx; x++) for (let y = 0; y < sy; y++) for (let z = 0; z < sz; z++) { const b = s.getBlockPermutation({ x, y, z }); if (b) W.set(k(p.x + x, p.y + y, p.z + z), b); } };
  island.forEach((p, i) => place(pieces(i), p));
  if (palacePlaced) for (const p of C.pieces.filter((q) => q.retired)) place(palace[p.id], p);
  const cutCells = new Set();
  if (cut) { let i = 0; for (const [x, z, y0, y1] of BILLS_TREE_RUNS) for (let y = y0; y <= y1; y++) if (cutCount !== undefined ? i++ < cutCount : i++ % 10 < 6) { W.set(k(x, y, z), new mc.BlockPermutation(y === 140 ? "dbe:namek_grass" : "minecraft:air")); cutCells.add(k(x, y, z)); } }
  const playerCells = new Set();
  if (player) for (const [x, y, z, t] of PLAYER) { W.set(k(x, y, z), new mc.BlockPermutation(t)); playerCells.add(k(x, y, z)); }
  mc.store.props = { "dbe:bills_planet_pieces": JSON.stringify(palacePlaced ? [0, 1, 2, 3, 4, 5, 6] : [0, 1, 2, 3, 4]), "dbe:bills_planet_version": version };
  let sets = 0;
  const dim = {
    getPlayers: () => [],
    getBlock: ({ x, y, z }) => {
      const p = W.get(k(x, y, z)) ?? new mc.BlockPermutation("minecraft:air");
      return { typeId: p.type.id, permutation: p, isWaterlogged: false, setPermutation: (np) => { W.set(k(x, y, z), np); sets++; }, getComponent: () => ({ setText() {} }) };
    },
  };
  const warn = console.warn;
  console.warn = () => {};
  const passes = [];
  try {
    for (let pass = 0; pass < 2; pass++) {
      sets = 0;
      for (const p of C.pieces) { const g = C.migration.piece(dim, p); while (!g.next().done); }
      passes.push(sets);
    }
  } finally {
    console.warn = warn;
  }
  // what is not the original island: must be exactly the player's blocks (and the hand cut, which stays)
  let wrong = 0, kept = 0;
  island.forEach((p, i) => {
    const s = withTree[i]; const [sx, sy, sz] = s.size;
    for (let x = 0; x < sx; x++) for (let y = 0; y < sy; y++) for (let z = 0; z < sz; z++) {
      const want = s.getBlockPermutation({ x, y, z }); const key = k(p.x + x, p.y + y, p.z + z); const got = W.get(key);
      const same = (want?.type.id ?? "void") === (got?.type.id ?? "void") && (!want || !got || got.matches(want.type.id, want.states));
      if (same) continue;
      if (playerCells.has(key) || cutCells.has(key)) kept++;
      else wrong++;
    }
  });
  return { name, passes, wrong, kept, expectedKept: playerCells.size + cutCells.size };
}

const cases = [
  ["palace", { pieces: (i) => treeless[i], palacePlaced: true, version: 2, player: true }],
  ["v2", { pieces: (i) => treeless[i], version: 2, player: true }],
  ["E", { pieces: (i) => treeless[i], version: undefined }, 9780],
  ["E-half", { pieces: (i) => (i % 2 ? withTree[i] : treeless[i]), version: undefined }],
  ["cut-player", { pieces: (i) => withTree[i], version: undefined, cut: true }, 0],
  ["cut-158", { pieces: (i) => withTree[i], version: undefined, cut: true, cutCount: 158 }, 0],
  ["tree-v1", { pieces: (i) => withTree[i], version: undefined, player: true }, 0],
];
let failed = 0;
for (const [name, opts, firstPass] of cases) {
  const r = run(name, opts);
  const ok = r.wrong === 0 && r.kept === r.expectedKept && r.passes[1] === 0 && (firstPass === undefined || r.passes[0] === firstPass);
  if (!ok) failed++;
  console.log((ok ? "ok    " : "FALHOU") + " " + name.padEnd(10) + " trocas " + r.passes.join(" / ") + " · fora da ilha original: " + r.kept + " (esperado " + r.expectedKept + ", do jogador) + " + r.wrong + " errado(s)");
}
fs.rmSync(work, { recursive: true, force: true });
console.log(failed ? failed + " caso(s) falharam." : "OK: " + cases.length + " casos.");
process.exitCode = failed ? 1 : 0;
