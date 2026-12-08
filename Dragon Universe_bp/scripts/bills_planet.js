/**
 * Bills' planet (dbe:bills_planet): one fixed build floating in its own space dimension.
 * The whole build is placed before the first arrival.
 *
 * Travel: Bills Invitation (dbe:bills_invitation, craftable): use it to go, use it again inside to return.
 *   /scriptevent dbe:bills_planet        -> go
 *   /scriptevent dbe:bills_planet_return -> go back
 *   /scriptevent dbe:bills_planet_rebuild -> place the build again (operators; run it twice within 10 s to confirm)
 *
 * Bills, Whis, the table cushions and the aquarium fish are residents (world_residents.js), not saved in the pieces, so a
 * rebuild never doubles them.
 */
import * as mc from "@minecraft/server";
import { createSpaceArena } from "./space_arena.js";
import { BILLS_TREE_RUNS } from "./data/bills_tree_cells.js";

/**
 * 1.7.21 (user's decision of 05/12, reverts dec. 36): the island is again the one with the central tree (pieces 1-4 as they
 * were before c68176b) and the palace pieces are retired (kept in the list: the index is what dbe:bills_planet_pieces saves).
 * Worlds of 1.7.19/1.7.20 (the tree removed in place by the migration to version 2, then the palace placed) go back in
 * place, once (dbe:bills_planet_version = 3), only in the cells the palace placed or the tree had: a cell gets the block of
 * the island piece again only if it still holds what the palace put there (any of its types in that cell; water first, so
 * the pond never runs) or, in a tree cell, what the removal left (air, grass at y = 140). A block a player put anywhere else
 * stays, and nothing outside those cells is touched. A world that never had the palace nor the removal is left as it is;
 * a piece of a removal that stopped half way (version not saved) is told by its tree cells (95%+ empty).
 * Idempotent: a cell that already holds the island block is skipped, so a closed world just starts again.
 */
const PIECES_PROP = "dbe:bills_planet_pieces";
const VERSION_PROP = "dbe:bills_planet_version";
const SPAWN = { x: 0.5, y: 130, z: 1.5 }; // on the planks at build offset (69, 69, 54)
const TREE_GROUND_Y = 140;
const PALACE = [
  { index: 5, id: "dbe:bills_planet/bills_palace_b", x: -24, y: 140, z: -22, sx: 47, sy: 3, sz: 50 },
  { index: 6, id: "dbe:bills_planet/bills_palace_a", x: -15, y: 130, z: -15, sx: 31, sy: 58, sz: 31 },
];
// block entity data is not read from a structure by script: the one sign the palace took ((5,133,8), the old bills_3) gets
// its text back by hand
const SIGNS = [{ x: 5, y: 133, z: 8, text: "cozinha" }];
const REMOVED_SHARE = 0.95;
const WATER = new Set(["minecraft:water", "minecraft:flowing_water"]);

function savedPieces() {
  try {
    const raw = mc.world.getDynamicProperty(PIECES_PROP);
    return new Set(typeof raw === "string" ? JSON.parse(raw) : []);
  } catch {
    return new Set();
  }
}

/** Players inside the box of the cells about to change go to the arrival first (the tree grows back where they stand). */
function moveOut(dim, box) {
  for (const player of dim.getPlayers()) {
    const { x, y, z } = player.location;
    if (Math.hypot(x - SPAWN.x, z - SPAWN.z) < 2 && Math.abs(y - SPAWN.y) < 2) continue;
    if (x < box.x0 - 1 || x > box.x1 + 2 || y < box.y0 - 2 || y > box.y1 + 2 || z < box.z0 - 1 || z > box.z1 + 2) continue;
    try {
      player.teleport(SPAWN, { rotation: { x: 0, y: 0 } });
      player.sendMessage({ translate: "dbe.arena.tree_moved", with: { rawtext: [{ translate: "dbe.arena.name.bills_planet" }] } });
    } catch (e) {
      console.warn("[Bills' planet] tree back: could not move " + player.name + ": " + e);
    }
  }
}

function* restoreTree(dim, p) {
  if (p.retired) return;
  const sm = mc.world.structureManager;
  const island = sm.get(p.id);
  if (!island) throw new Error("structure " + p.id + " not found");
  const placed = savedPieces();
  const palaces = PALACE.filter((q) => placed.has(q.index));
  const inside = (x, y, z) => x >= p.x && x < p.x + p.sx && y >= p.y && y < p.y + p.sy && z >= p.z && z < p.z + p.sz;
  let n = 0;
  let treeRemoved = palaces.length > 0 || mc.world.getDynamicProperty(VERSION_PROP) === 2;
  if (!treeRemoved) {
    // the migration to version 2 may have stopped half way (a closed world): its pieces have no tree but the version was
    // never saved. A piece counts as cut by it when at least REMOVED_SHARE of its tree cells hold air (grass at y = 140);
    // a player cutting the tree by hand leaves much more of it, and that piece is left as it is.
    let cells = 0, gone = 0;
    for (const [x, z, y0, y1] of BILLS_TREE_RUNS) {
      for (let y = y0; y <= y1; y++) {
        if (!inside(x, y, z)) continue;
        cells++;
        const type = dim.getBlock({ x, y, z })?.typeId;
        if (type === "minecraft:air" || (y === TREE_GROUND_Y && type === "dbe:namek_grass")) gone++;
      }
      if (++n % 64 === 0) yield;
    }
    treeRemoved = cells > 0 && gone >= cells * REMOVED_SHARE;
    if (treeRemoved) console.warn("[Bills' planet] " + p.id + ": " + gone + "/" + cells + " tree cells empty (removal stopped half way); tree put back");
  }
  if (!palaces.length && !treeRemoved) return;
  const stale = new Map(); // "x,y,z" -> Set of the types that mean "untouched since the palace / the removal"
  const add = (x, y, z, type) => {
    const key = x + "," + y + "," + z;
    let set = stale.get(key);
    if (!set) stale.set(key, (set = new Set()));
    set.add(type);
    if (WATER.has(type)) for (const w of WATER) set.add(w);
  };
  const box = { x0: Infinity, y0: Infinity, z0: Infinity, x1: -Infinity, y1: -Infinity, z1: -Infinity };
  const grow = (x, y, z) => {
    box.x0 = Math.min(box.x0, x); box.y0 = Math.min(box.y0, y); box.z0 = Math.min(box.z0, z);
    box.x1 = Math.max(box.x1, x); box.y1 = Math.max(box.y1, y); box.z1 = Math.max(box.z1, z);
  };
  for (const q of palaces) {
    const palace = sm.get(q.id);
    if (!palace) throw new Error("structure " + q.id + " not found");
    for (let x = 0; x < q.sx; x++) for (let y = 0; y < q.sy; y++) for (let z = 0; z < q.sz; z++) {
      if (++n % 512 === 0) yield;
      if (!inside(q.x + x, q.y + y, q.z + z)) continue;
      const perm = palace.getBlockPermutation({ x, y, z });
      if (!perm) continue; // structure void: the palace did not touch the cell
      add(q.x + x, q.y + y, q.z + z, perm.type.id);
      grow(q.x + x, q.y + y, q.z + z);
    }
  }
  if (treeRemoved) {
    for (const [x, z, y0, y1] of BILLS_TREE_RUNS) {
      for (let y = y0; y <= y1; y++) {
        if (!inside(x, y, z)) continue;
        add(x, y, z, "minecraft:air");
        if (y === TREE_GROUND_Y) add(x, y, z, "dbe:namek_grass");
        grow(x, y, z);
      }
      if (++n % 64 === 0) yield;
    }
  }
  if (!stale.size) return;
  // water first: with the pond gone before its banks, no water runs out of it
  const cells = [...stale.entries()];
  const order = [...cells.filter(([, set]) => set.has("minecraft:water")), ...cells.filter(([, set]) => !set.has("minecraft:water"))];
  let restored = 0, moved = false;
  for (const [key, set] of order) {
    if (++n % 64 === 0) yield;
    const [x, y, z] = key.split(",").map(Number);
    const local = { x: x - p.x, y: y - p.y, z: z - p.z };
    const want = island.getBlockPermutation(local);
    const block = dim.getBlock({ x, y, z });
    if (!block) throw new Error("block " + key + " not loaded");
    const target = want ?? mc.BlockPermutation.resolve("minecraft:air");
    if (!set.has(block.typeId) || block.permutation.matches(target.type.id, target.getAllStates())) continue;
    if (!moved) {
      moveOut(dim, box); // only once a cell really changes (nobody is moved when there is nothing to put back)
      moved = true;
    }
    block.setPermutation(target);
    if (block.isWaterlogged && !island.getIsWaterlogged?.(local)) block.setWaterlogged(false);
    restored++;
    const sign = SIGNS.find((s) => s.x === x && s.y === y && s.z === z);
    if (sign) block.getComponent("minecraft:sign")?.setText(sign.text);
  }
  console.warn("[Bills' planet] tree back in " + p.id + ": " + restored + " cell(s) restored" + (palaces.length ? ", palace removed" : ""));
}

const X = -69, Y = 60, Z = -53;
const piece = (n, dx, dz, sx, sz) => ({ id: "dbe:bills_planet/bills_" + n, x: X + dx, y: Y, z: Z + dz, sx, sy: 134, sz });

createSpaceArena({
  label: "Bills' planet",
  nameKey: "dbe.arena.name.bills_planet",
  dimId: "dbe:bills_planet",
  item: "dbe:bills_invitation",
  events: { go: "dbe:bills_planet", back: "dbe:bills_planet_return", rebuild: "dbe:bills_planet_rebuild" },
  spawn: SPAWN,
  arrivalClear: { height: 2 },
  arrivalFloor: "minecraft:dark_oak_planks",
  fogTag: "dbe_bills_planet",
  originProp: "dbe:bills_origin",
  stateProp: PIECES_PROP,
  fallY: 20,
  migration: { prop: VERSION_PROP, version: 3, piece: restoreTree },
  pieces: [piece(1, 0, 0, 64, 64), piece(2, 0, 64, 64, 42), piece(3, 64, 0, 64, 64), piece(4, 64, 64, 64, 42), piece(5, 128, 0, 10, 64),
    // 1.7.19 palace (indices 5 and 6), retired in 1.7.21: never placed again; restoreTree takes it out of the worlds that
    // have it. The files stay in the pack, unused.
    { ...PALACE[0], retired: true },
    { ...PALACE[1], retired: true }],
  arrivalRadius: 1000,
  rebuildWarning: "the whole planet is placed again: whatever players built, broke or changed on it goes back to the original (built blocks are lost).",
  loadRadius: 1000,
});
