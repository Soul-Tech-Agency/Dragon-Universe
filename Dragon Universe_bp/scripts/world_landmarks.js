/**
 * Unique landmarks placed once per world from .mcstructure pieces (see relatorios/F_estruturas.md).
 *
 * Every landmark gets one random spot per world, saved in PLAN_PROP, on the surface of its dimension:
 *   - the spot is drawn the first time the script runs in a world and placed only when a player comes close. Overworld
 *     draws look for a footprint well inside the biome (seed probes, no chunk loaded): the closest point of a biome is on its
 *     border, next to hills, rivers or beaches, and that is where large landmarks used to be rejected;
 *   - before anything is written, the surface under the whole footprint is sampled and the footprint is searched for
 *     blocks a player or a village would have placed (PLACED_BLOCKS). Overworld: a spot that fails tries nearby positions
 *     (SHIFT), then a few nearby draws during the same visit (NEARBY_TRIES, one per scan, without SHIFT); only then is it drawn
 *     again anywhere. Nothing is written before a spot passes, so worlds created before this module keep what they have;
 *   - pieces are placed one at a time inside their own temporary loaded area, and the piece count is saved, so an
 *     interrupted placement resumes at the piece it stopped on;
 *   - whatever the lowest layer of the structure does not touch is filled down to the ground (FOUNDATION_DEPTH).
 *
 * Operators: /scriptevent dbe:landmarks            -> lists every spot and its state
 *            /scriptevent dbe:landmarks_retry key  -> unlocks a spot that gave up
 */
import * as mc from "@minecraft/server";
import { acquireLoadedArea, releaseLoadedArea, isSafeStanding, areaReady } from "./travel_safety.js";
import { friezaLandmarkEnv } from "./space_planets.js";
import { namekLandmarkEnv } from "./namek_dimension.js";
import { tournaments_data } from "./data/tournaments_data.js";
import { addResident } from "./world_residents.js";
import { every } from "./core/scheduler.js";

const { world, system, BlockVolume } = mc;

const OVERWORLD = "minecraft:overworld";
const PLAN_PROP = "dbe:world_landmarks"; // JSON { v, spots: { key: { x, z, y?, done?, placed?, tries?, rejects?, none? } } }
const PLAN_VERSION = 3; // 2: 1.7.15 and 3: 1.7.22 reset the reject and try counters of landmarks not placed yet (migratePlan)
const STRUCTURES_PROP = "dbe:world_structures"; // plan of world_structures.js, read only
const SCAN_TICKS = 40;
const PLACE_MARGIN = 64; // planets: a player this close to the footprint (horizontally) triggers the placement
const OVERWORLD_MARGIN = 160; // overworld: further out, so the build is finished before the player gets there and sees it
const MIN_SEPARATION = 400; // between the landmarks and the spots of world_structures.js
const MIN_DIST = 900; // overworld: distance range from the world spawn
const MAX_DIST = 3500;
const MAX_TRIES = 5; // placement errors before a spot gives up
const MAX_REJECTS = 12; // spots drawn again before a landmark gives up
const SAMPLE_STEP = 8; // blocks between surface samples
const MAX_WET = 0.1; // share of samples that may be liquid
// Share of the ground samples (loaded, dim.getBiome) that must be in spec.biomes; spec.biomeShare when set. The seed probes of the
// draw only choose where to look: a spot on the biome border used to be accepted over the ocean (test of 10/12, Red Ribbon).
const GROUND_BIOME_SHARE = 0.75;
const FOUNDATION_DEPTH = 48;
const SHIFT = 48; // overworld: a spot whose ground fails first tries every position this close (SAMPLE_STEP apart)
const NEARBY_TRIES = 3; // overworld: then this many draws around it, one per scan (spot.nearby keeps the count)
const NEARBY_MIN = 160; // distance of those draws from the failed spot
const NEARBY_TIMEOUTS = 3; // nearby draws whose area did not load in time, tried again before they count as rejected
const NEARBY_MAX = 320;
// A landmark rejected after its nearby draws is drawn again near the rejected spot (plan.redrawNear[key], its center), at
// REDRAW_MIN..REDRAW_MAX, instead of anywhere between MIN_DIST and MAX_DIST: the player was sent across the map on every
// reject. Up to REDRAW_NEAR_TRIES near draws (redrawNear.n), each one out to REDRAW_MAX more; then anywhere (1.7.22, 11/12: a
// near draw now has to find an area inside the biomes, and one miss sent the landmark across the map again).
const REDRAW_MIN = 200;
const REDRAW_MAX = 600;
const REDRAW_NEAR_TRIES = 3;
const BIOME_TOL = 12; // a seed probe closer than this to its biome is inside it
const BIOME_MARGIN = 24; // ground around the footprint that must also be inside the biome
const PROBE_STEP = 48; // at most this far between two biome probes across the footprint
const DRAW_COOLDOWN = 600; // ticks before a landmark whose draw found nothing is drawn again (placements go on meanwhile)
const SAMPLE_TILE = 64; // side of each temporary loaded area while the ground is sampled
const SETTLE_TICKS = 10; // wait after loading a sample area, so chunks a teleport just loaded are complete

const LAND = ["minecraft:plains", "minecraft:sunflower_plains", "minecraft:forest", "minecraft:birch_forest", "minecraft:savanna", "minecraft:taiga", "dbe:dirtstone_plains", "dbe:west_forest"];

// Not part of any natural surface here. Found inside a footprint, they mean a player build or an existing structure.
const PLACED_BLOCKS = ["chest", "trapped_chest", "barrel", "ender_chest", "crafting_table", "furnace", "blast_furnace", "smoker", "bed", "torch",
  "lantern", "glass", "glass_pane", "oak_planks", "spruce_planks", "birch_planks", "jungle_planks", "acacia_planks", "dark_oak_planks", "mangrove_planks",
  "cherry_planks", "stone_bricks", "cobblestone", "brick_block", "wooden_door", "iron_door", "spruce_door", "birch_door", "oak_fence", "spruce_fence",
  "white_wool", "white_concrete", "quartz_block", "smooth_quartz", "bookshelf", "lectern", "anvil", "enchanting_table", "hopper", "dispenser", "dropper", "lever",
  "redstone_wire", "rail", "ladder", "standing_sign", "wall_sign", "flower_pot", "composter", "bell", "purple_concrete", "polished_blackstone_bricks"]
  .map((id) => "minecraft:" + id);

const SOFT = /leaves|_log$|_wood$|vine|short_grass|tall_grass|fern|flower|poppy|dandelion|tulip|orchid|allium|bluet|daisy|cornflower|lily|peony|rose|lilac|snow_layer|mushroom|bush|azalea|sapling|dead_bush|bamboo|sugar_cane|cactus|pumpkin|melon|seagrass|kelp|moss_carpet|web|^minecraft:air$/;

// What a foundation column may replace: plants only. Trunks and wood below the structure may be a player's wall.
const FOUNDATION_SOFT = /leaves|vine|short_grass|tall_grass|fern|flower(?!_pot)|poppy|dandelion|tulip|orchid|allium|bluet|daisy|cornflower|lily|peony|rose|lilac|snow_layer|bush|sapling|seagrass|kelp|moss_carpet/;

/**
 * Ground of a structure recolored where it is placed, so the .mcstructure stays as it was made: the bottom `layers` layers of
 * each piece get `swap` (`support`: what a swapped block becomes where nothing is under it). The Frieza base was saved on Earth
 * grass; on the planet that was a green square under it. version is
 * saved in the spot (spot.floor), so a base placed before this also gets it once, when a player comes near (followUp).
 */
const FRIEZA_FLOOR = {
  version: 1,
  layers: 3,
  swap: { "minecraft:grass_block": "dbe:frieza_soil", "minecraft:dirt": "dbe:frieza_soil", "minecraft:moss_block": "dbe:frieza_rock", "minecraft:mossy_cobblestone": "dbe:frieza_rock" },
};

/**
 * The Yamcha house was saved on a square of dirt (its whole bottom layer): in the desert that was a brown slab under it. The
 * dirt of that layer becomes sand, or sandstone where nothing holds the sand up (support).
 */
const YAMCHA_FLOOR = {
  version: 1,
  layers: 1,
  swap: { "minecraft:dirt": "minecraft:sand" },
  support: { "minecraft:sand": "minecraft:sandstone" },
};

// What a skirt may cover: low plants only. Leaves, trunks and anything else are left as they are.
const SKIRT_SOFT = /short_grass|tall_grass|fern|flower(?!_pot)|poppy|dandelion|tulip|orchid|allium|bluet|daisy|cornflower|lily|peony|rose|lilac|snow_layer|dead_bush|sapling|moss_carpet/;
// What a skirt may rest on: natural ground only. Over leaves, trunks, cactus, mushrooms or anything else the column is skipped.
const SKIRT_GROUND = /^minecraft:(grass_block|dirt|coarse_dirt|podzol|rooted_dirt|mycelium|mud|sand|red_sand|sandstone|red_sandstone|stone|gravel|clay|andesite|diorite|granite|deepslate|tuff|calcite|hardened_clay|[a-z_]*terracotta|snow)$|^dbe:[a-z_]*(soil|stone|grass|dirt|sand|rock)[a-z_]*$/;

/**
 * Slope around a landmark whose bottom layer stands above the ground: up to `width` blocks out, one block lower per block, so the
 * foundation is not a square wall. `top` covers it and `fill` is under it ("ground": the blocks of the natural ground there). Saved as spot.skirt = version, like spot.floor.
 * Known and accepted: on a house placed before this (follow-up), a hole a player dug inside the skirt below the house level, or
 * low plants they planted there, get covered once, like any natural dip.
 */
const PICCOLO_SKIRT = { version: 1, width: 4, top: "minecraft:grass_block", fill: "minecraft:dirt" };
// Capsule and Tournament (1.7.22, item b): ground uneven by up to maxRange (14 / 10, was 10 / 6) is accepted; the low side gets
// this slope, 8 blocks out, made of the ground of each column. Only on a new placement: a Capsule or a Tournament already
// placed keeps the ground around it as it is (its followUp, skirtLeft, only finishes strips of a skirt started by a placement).
const BIG_SKIRT = { version: 1, width: 8, top: "ground", fill: "ground" };
const YAMCHA_SKIRT = { version: 1, width: 4, top: "minecraft:sand", fill: "minecraft:sandstone" };

/** Floor swap and skirt of a landmark placed before them (spot.floor / spot.skirt older), done once when a player comes near. */
const touchUp = (key) => {
  const specOf = () => SPECS.find((s) => s.key === key);
  const floorDue = (spec, spot) => spec.floor && spot.floor !== spec.floor.version;
  const skirtDue = (spec, spot) => spec.skirt && spot.skirt !== spec.skirt.version;
  return {
    pending: (spot) => floorDue(specOf(), spot) || (skirtDue(specOf(), spot) && skirtMayRetry(key)),
    run: async (spot, dim) => {
      const spec = specOf();
      if (floorDue(spec, spot)) await refloor(dim, key, spot);
      if (skirtDue(spec, spot) && skirtMayRetry(key)) await reskirt(dim, spec, spot);
    },
  };
};

/** followUp of the Capsule and the Tournament: only the strips of a skirt that a placement started and could not finish. */
const skirtLeft = (key) => ({
  pending: (spot) => Array.isArray(spot.skirtTiles) && skirtMayRetry(key),
  run: async (spot, dim) => {
    await reskirt(dim, SPECS.find((s) => s.key === key), spot);
  },
});

const single = (id, size) => [{ id, dx: 0, dz: 0, ...size }];
const grid = (prefix, widths, depths) => {
  const pieces = [];
  let dx = 0;
  for (const x of widths) {
    let dz = 0;
    for (const z of depths) {
      pieces.push({ id: prefix + (pieces.length + 1), dx, dz, x, z });
      dz += z;
    }
    dx += x;
  }
  return pieces;
};
/**
 * dim: "overworld" or a key of ENV. size: x, y, z of the assembled structure. pieces: structure ids with their offset.
 * biomes: overworld biomes to look for. biomeShare: share of the biome probes (footprint + BIOME_MARGIN) that must be in them,
 * the center always (default 1, every probe). maxRange: allowed height difference across the footprint. foundation: fill block.
 */
// The Capsule and the Tournament (1.7.22): the plains of this pack are patches of plains, dbe:dirtstone_plains and dbe:dirtstone
// (replace_biomes of minecraft:plains, a mesa with pillars). A ~190 x 200 area without one probe outside was rare, so the spot
// went to the biome border, failed the ground check and moved away again on every visit. 85%: a corner on another biome is
// accepted, the ground check (maxRange, water) still decides.
const BIG_BIOME_SHARE = 0.85;
// Garrison: enemies of a landmark, put back with a player near; a killed guard comes back GARRISON_EVERY ticks of game time
// after its death (one that left without dying, on the next check). pad: level ground under points outside the build. Troops only: a boss as guard would be born weak and complete its saga step (quests count every kill of the type).
const GARRISON_EVERY = 36000; // 30 min
const GARRISON_TYPES = new Set(["dbe:frieza_soldier", "dbe:battle_jacket", "dbe:bear_thief"]);
// minecraft:collision_box of each guard (entities/opponents/*): a guard is only put where its whole box fits, never in a wall.
// tools/check-garrison.mjs checks this table against the JSON and the points of the specs against the structures.
const GARRISON_BOX = { "dbe:frieza_soldier": { width: 0.6, height: 1.9 }, "dbe:battle_jacket": { width: 2.5, height: 5.5 }, "dbe:bear_thief": { width: 1.5, height: 2.5 } };

const SPECS = [
  { key: "piccolo_house", dim: "overworld", size: { x: 42, y: 27, z: 23 }, pieces: single("dbe:landmarks/piccolo_house", { x: 42, z: 23 }), biomes: LAND, maxRange: 8, foundation: "minecraft:dirt", skirt: PICCOLO_SKIRT, followUp: touchUp("piccolo_house") },
  { key: "yamcha_house", dim: "overworld", size: { x: 26, y: 45, z: 25 }, pieces: single("dbe:landmarks/yamcha_house", { x: 26, z: 25 }), biomes: ["minecraft:desert"], maxRange: 8, foundation: "minecraft:sandstone", floor: YAMCHA_FLOOR, skirt: YAMCHA_SKIRT, followUp: touchUp("yamcha_house"),
    garrison: { every: GARRISON_EVERY, mobs: [{ type: "dbe:bear_thief", n: 1, at: [13, 1, 13] }, { type: "dbe:bear_thief", n: 1, at: [8, 1, 18] }] } }, // ground floor
  { key: "red_ribbon_tower", dim: "overworld", size: { x: 33, y: 65, z: 32 }, pieces: single("dbe:landmarks/red_ribbon_tower", { x: 33, z: 32 }), biomes: LAND, maxRange: 8, foundation: "minecraft:dirt",
    // 2 outside the south piston door (x=17-18, z=29), one on each side; the inside is too narrow for a Battle Jacket.
    // The 3rd entry (top) stays with n: 0: the index of an entry is in the tags of its guards (dbe_garrison:<key>:<i>).
    garrison: { every: GARRISON_EVERY, pad: { version: 2, top: "minecraft:grass_block", fill: "minecraft:dirt", depth: 8 }, mobs: [{ type: "dbe:battle_jacket", n: 1, at: [15, 1, 33] }, { type: "dbe:battle_jacket", n: 1, at: [20, 1, 33] }, { type: "dbe:battle_jacket", n: 0, at: [10, 48, 14] }] } },
  { key: "frieza_army_base", dim: "frieza", size: { x: 59, y: 46, z: 59 }, pieces: single("dbe:landmarks/frieza_army_base", { x: 59, z: 59 }), maxRange: 7, foundation: "dbe:frieza_soil", floor: FRIEZA_FLOOR, followUp: touchUp("frieza_army_base"),
    garrison: { every: GARRISON_EVERY, mobs: [{ type: "dbe:frieza_soldier", n: 5, at: [23, 1, 23], spread: 4 }] } }, // ground floor, a corner of the yard (off the stage)
  { key: "guru_house", dim: "namek", size: { x: 91, y: 105, z: 91 }, pieces: grid("dbe:landmarks/guru_house_", [64, 27], [64, 27]), maxRange: 12, foundation: "dbe:namek_stone",
    residents: [{ id: "guru", type: "dbe:grand_elder_guru", at: [45.5, 75, 45.5] }] }, // center of the dome, on the carpet
  { key: "capsule_corp", dim: "overworld", size: { x: 141, y: 42, z: 154 }, pieces: grid("dbe:landmarks/capsule_corp_", [64, 64, 13], [64, 64, 26]), biomes: ["minecraft:plains", "minecraft:sunflower_plains", "dbe:dirtstone_plains", "dbe:west_forest"], biomeShare: BIG_BIOME_SHARE, maxRange: 14, foundation: "minecraft:dirt", skirt: BIG_SKIRT, followUp: skirtLeft("capsule_corp"),
    // ground floor of the dome house (capsule_corp_5, oak floor at y=1): new worlds have no engineer since West City left
    residents: [74.5, 76.5, 78.5].map((x, i) => ({ id: "capsule_engineer_" + (i + 1), type: "dbe:capsule_corp_engineer", at: [x, 2, 80.5] })) },
  { key: "martial_arts_tournament", dim: "overworld", size: { x: 110, y: 21, z: 100 }, pieces: grid("dbe:landmarks/martial_arts_tournament_", [64, 46], [64, 36]), biomes: ["minecraft:plains", "minecraft:sunflower_plains", "dbe:dirtstone_plains", "dbe:west_forest"], biomeShare: BIG_BIOME_SHARE, maxRange: 10, foundation: "minecraft:dirt", skirt: BIG_SKIRT, followUp: skirtLeft("martial_arts_tournament"), enabled: () => martialArtsMode() === "relative", onPlaced: martialArtsPlaced,
    // the announcer opens the tournament queue; one already placed by an older version (no tag) is adopted
    residents: [{ id: "tournament_announcer", type: "dbe:announcer", at: [38.5, 1, 53.5], adopt: true, onPresent: markAnnouncer }] },
];

// ---------------------------------------------------------------- World Martial Arts Tournament
// Worlds that already have the old build keep it in its own dimension. The others get the new one in a plains biome, and
// the tournament data follows the drawn spot. index.js settles the mode once, when the old region loads.
const MARTIAL_MODE_PROP = "dbe:martial_arts_mode";
const MARTIAL = { fighterOne: [54, 2, 44], fighterTwo: [71, 2, 61], spectator: [66, 1, 34], announcer: [38, 1, 53], ring: [50, 40, 75, 65] };
const martialListeners = [];

const martialArtsMode = () => world.getDynamicProperty(MARTIAL_MODE_PROP);

export function resolveMartialArtsMode(alreadyLoaded) {
  let mode = martialArtsMode();
  if (mode !== "legacy" && mode !== "relative") {
    mode = alreadyLoaded ? "legacy" : "relative";
    world.setDynamicProperty(MARTIAL_MODE_PROP, mode);
  }
  return mode;
}

/** The two regions of a placed tournament, for index.js: they are not saved, so they are registered again on every load. */
export function onMartialArtsSite(listener) {
  martialListeners.push(listener);
}

function applyMartialSite(spot) {
  const at = ([x, y, z]) => ({ x: spot.x + x, y: spot.y + y, z: spot.z + z });
  const data = tournaments_data[0];
  data.dimensionId = OVERWORLD;
  data.spectatorSpawn = at(MARTIAL.spectator);
  data.opponentOneSpawnLocation = at(MARTIAL.fighterOne);
  data.opponentTwoSpawnLocation = at(MARTIAL.fighterTwo);
  const [x1, z1, x2, z2] = MARTIAL.ring;
  const common = { dimensionId: OVERWORLD, allowQuests: false, blockProtection: true, preventMobSpawning: true };
  const regions = [
    { ...common, id: "world_martial_arts_tournament", allowPvP: false, pos1: { x: spot.x, y: spot.y, z: spot.z }, pos2: { x: spot.x + 109, y: 319, z: spot.z + 99 }, spawnLocation: data.spectatorSpawn },
    { ...common, id: "world_martial_arts_tournament_arena", allowPvP: true, priority: 1, pos1: { x: spot.x + x1, y: spot.y, z: spot.z + z1 }, pos2: { x: spot.x + x2, y: 319, z: spot.z + z2 } },
  ];
  for (const listener of martialListeners) listener(regions);
}

function martialArtsPlaced(spot) {
  applyMartialSite(spot);
}

/**
 * The announcer is the resident tournament_announcer (world_residents.js). spot.announcer is still written, once, when it is
 * first seen: an older version opened afterwards then does not spawn another one.
 */
function markAnnouncer() {
  if (savedSpot("martial_arts_tournament")?.announcer) return;
  const plan = loadPlan();
  const spot = plan.spots.martial_arts_tournament;
  if (!spot?.placed || spot.announcer) return;
  spot.announcer = true;
  savePlan(plan);
}

const ENV = { frieza: friezaLandmarkEnv, namek: namekLandmarkEnv };

const enabled = (spec) => !spec.enabled || spec.enabled();
const waitTicks = (n) => new Promise((resolve) => system.runTimeout(resolve, n));

function runJobAsync(gen) {
  return new Promise((resolve, reject) => {
    system.runJob((function* () {
      try {
        yield* gen;
        resolve();
      } catch (e) {
        reject(e);
      }
    })());
  });
}

/**
 * Version 1 (1.7.14) rejected spots without trying nearby ground, so test worlds may hold landmarks that gave up. Version 2
 * (1.7.15-1.7.21) gave up on the Capsule and the Tournament after 12 rejects (biome probes of the whole area, see
 * BIG_BIOME_SHARE). Once per version, every landmark not placed yet loses none, rejects, tries and its last reject (a spot
 * that gave up is drawn again); placed ones are not touched.
 */
function migratePlan(plan) {
  const reset = [];
  for (const [key, spot] of Object.entries(plan.spots)) {
    if (spot.placed) continue;
    if (spot.none) delete plan.spots[key];
    else for (const k of ["rejects", "tries", "lastError", "lastReject", "waits"]) delete spot[k];
    reset.push(key);
  }
  delete plan.rejects;
  delete plan.lastRejects;
  delete plan.redrawNear;
  plan.v = PLAN_VERSION;
  console.warn("[Landmarks] plan updated to v" + PLAN_VERSION + "; counters reset for: " + (reset.join(", ") || "none"));
  return plan;
}

function loadPlan() {
  let plan;
  try {
    const raw = world.getDynamicProperty(PLAN_PROP);
    plan = typeof raw === "string" ? JSON.parse(raw) : null;
  } catch (e) {
    console.warn("[Landmarks] saved plan unreadable, planning again: " + e);
    return { v: PLAN_VERSION, spots: {} };
  }
  if (plan && plan.spots && Number.isInteger(plan.v) && plan.v >= 1 && plan.v < PLAN_VERSION) {
    migratePlan(plan); // in memory: a failed save below must not look like an unreadable plan
    try {
      savePlan(plan);
    } catch (e) {
      console.warn("[Landmarks] migrated plan not saved yet, kept in memory (migrated again on the next load): " + e);
    }
    return plan;
  }
  if (plan && plan.v === PLAN_VERSION && plan.spots) return plan;
  return { v: PLAN_VERSION, spots: {} };
}

const savePlan = (plan) => world.setDynamicProperty(PLAN_PROP, JSON.stringify(plan));

// Residents of the landmarks (world_residents.js): their place follows the saved spot. The plan is parsed again only when
// the saved text changes, so the resident cycle does not parse it on every look.
let spotCache = { raw: undefined, spots: {} };
function savedSpot(key) {
  const raw = world.getDynamicProperty(PLAN_PROP);
  if (raw !== spotCache.raw) {
    let spots = {};
    try {
      spots = (typeof raw === "string" && JSON.parse(raw)?.spots) || {};
    } catch {}
    spotCache = { raw, spots };
  }
  return spotCache.spots[key];
}

for (const spec of SPECS) {
  for (const res of spec.residents ?? []) {
    const [dx, dy, dz] = res.at;
    addResident({
      ...res,
      dim: spec.dim === "overworld" ? OVERWORLD : ENV[spec.dim].id,
      at: () => {
        const spot = savedSpot(spec.key);
        return spot?.placed && spot.y !== undefined ? { x: spot.x + dx, y: spot.y + dy, z: spot.z + dz } : undefined;
      },
      enabled: () => enabled(spec),
    });
  }
}

function structureSpots() {
  try {
    const raw = world.getDynamicProperty(STRUCTURES_PROP);
    return (typeof raw === "string" ? JSON.parse(raw) : {}).spots ?? {};
  } catch (e) {
    return {};
  }
}

/** Overworld landmark spots, so world_structures.js does not plan a city on top of one. */
export function overworldLandmarkCenters() {
  const plan = loadPlan();
  return SPECS.filter((s) => s.dim === "overworld" && plan.spots[s.key] && !plan.spots[s.key].none).map((s) => centerOf(s, plan.spots[s.key]));
}

const dimensionOf = (spec) => world.getDimension(spec.dim === "overworld" ? OVERWORLD : ENV[spec.dim].id);
const centerOf = (spec, spot) => ({ x: spot.x + spec.size.x / 2, z: spot.z + spec.size.z / 2 });

function spawnPoint() {
  try {
    const s = world.getDefaultSpawnLocation();
    return { x: s.x, z: s.z };
  } catch (e) {
    return { x: 0, z: 0 };
  }
}

/** Centers of every planned spot in this dimension, to keep the landmarks apart. */
function takenCenters(spec, plan) {
  const taken = [];
  for (const other of SPECS) {
    const s = plan.spots[other.key];
    if (other !== spec && other.dim === spec.dim && s && !s.none) taken.push(centerOf(other, s));
  }
  if (spec.dim === "overworld") for (const s of Object.values(structureSpots())) if (!s.none) taken.push(s);
  return taken;
}

const farFrom = (taken, x, z) => !taken.some((t) => Math.hypot(t.x - x, t.z - z) < MIN_SEPARATION);

/** Overworld center allowed: apart from the other spots and at least MIN_DIST from the world spawn (nearby draws too). */
const overworldFree = (taken, spawn, x, z) => farFrom(taken, x, z) && Math.hypot(x - spawn.x, z - spawn.z) >= MIN_DIST;

/** Taken again right before a drawn spot is saved: world_structures.js may have planned one meanwhile. */
function stillFree(spec, plan, spot) {
  const c = centerOf(spec, spot);
  const taken = takenCenters(spec, plan);
  return spec.dim === "overworld" ? overworldFree(taken, spawnPoint(), c.x, c.z) : farFrom(taken, c.x, c.z);
}

// One native seed search cannot be split across ticks (at most one runs per tick); its cost is kept for dbe:landmarks.
const biomeCost = { calls: 0, total: 0, max: 0 };
function closestBiome(dim, from, biome, options) {
  const start = Date.now();
  try {
    return dim.calculateClosestBiomeFromSeed(from, biome, options);
  } catch (e) {
    return undefined; // biome unknown in this world type (e.g. flat world), or options not supported
  } finally {
    const ms = Date.now() - start;
    biomeCost.calls++;
    biomeCost.total += ms;
    if (ms > biomeCost.max) biomeCost.max = ms;
  }
}

// A probe only needs to know whether the biome is right here, so its search is bounded to a small box. Until a bounded search
// has found a biome once, every bounded miss is checked with an open search; after PROBE_OPEN_HITS open hits with no bounded
// hit, the bounded search is dropped for the session. (Before 1.7.22 three misses on which both agreed made the bounded search
// trusted for good: on 26.70 every landmark then fell to "using the biome border", test of 10/12.)
const PROBE_BOX = { boundingSize: { x: 64, y: 64, z: 64 } };
const PROBE_OPEN_HITS = 2;
let probeBounded = true, probeVerified = false, probeOpenHits = 0;
const probeStats = { bounded: 0, boundedHits: 0, open: 0, openHits: 0 }; // shown by dbe:landmarks

// Calibration (1.7.22, 11/12). On 26.70 no probe ever hit with BIOME_TOL (bounded 0/N, open 0/N in every draw of both worlds),
// while getBiome on the loaded ground works: how far the answer lies from a point already inside the biome is not documented
// (2.13.0-beta typings: only `Vector3 | undefined`). Either the answer comes on a coarse or shifted grid (H1), or the origin
// itself is never returned (H2). Each session measures it instead of guessing: the first CALIBRATE_RUNS biome points a draw
// finds are followed CALIBRATE_STEPS blocks into the biome (away from the search origin) and asked again from there; the
// farthest answer from its asked point, plus CALIBRATE_SLACK, is the probe tolerance. It is only the precision of the probe:
// the ground check (biome share, water, maxRange) decides as before. Answers farther than PROBE_TOL_MAX in every run: the
// seed search cannot tell inside from outside here (seedSearchUsable false, shown by dbe:landmarks).
const CALIBRATE_STEPS = [0, 8, 16, 32];
const CALIBRATE_RUNS = 3;
const CALIBRATE_SLACK = 4;
const PROBE_TOL_MAX = 64;
const calibration = { runs: 0, usableRuns: 0, worst: 0, tol: BIOME_TOL };
const probeTol = () => calibration.tol;
const seedSearchUsable = () => calibration.runs === 0 || calibration.usableRuns > 0;
const nearTo = (p, x, z) => !!p && Math.hypot(p.x - x, p.z - z) <= probeTol();

const fmtPoint = (p) => (p ? Math.round(p.x) + ", " + Math.round(p.y ?? 0) + ", " + Math.round(p.z) : "undefined");
const fmtDist = (p, x, z) => (p ? " (d " + Math.round(Math.hypot(p.x - x, p.z - z)) + ")" : "");

/** One calibration run from p, the point the search for `biome` returned from `from`. One search per tick. */
async function calibrate(dim, biome, from, p) {
  if (calibration.runs >= CALIBRATE_RUNS) return;
  calibration.runs++;
  const len = Math.hypot(p.x - from.x, p.z - from.z);
  let ux = len > 1 ? (p.x - from.x) / len : 1, uz = len > 1 ? (p.z - from.z) / len : 0;
  if (len <= 1) {
    // from already in the biome (a border spot): no way in is known. Of the 4 directions, the one whose point 16 blocks out
    // gets the closest answer is the one that stays inside (one search per tick).
    let best = Infinity;
    for (const [dx, dz] of [[1, 0], [0, 1], [-1, 0], [0, -1]]) {
      const q = { x: Math.round(p.x + dx * 16), y: 64, z: Math.round(p.z + dz * 16) };
      const a = closestBiome(dim, q, biome);
      await waitTicks(1);
      const d = a ? Math.hypot(a.x - q.x, a.z - q.z) : Infinity;
      if (d < best) [best, ux, uz] = [d, dx, dz];
    }
  }
  const asked = [];
  let worst = 0, answered = 0;
  for (const step of CALIBRATE_STEPS) {
    const q = { x: Math.round(p.x + ux * step), y: 64, z: Math.round(p.z + uz * step) };
    const a = closestBiome(dim, q, biome);
    await waitTicks(1);
    asked.push(q.x + ", " + q.z + " -> " + fmtPoint(a) + fmtDist(a, q.x, q.z));
    if (!a) continue;
    answered++;
    worst = Math.max(worst, Math.hypot(a.x - q.x, a.z - q.z));
  }
  const usable = answered > 0 && worst <= PROBE_TOL_MAX;
  if (usable) {
    calibration.usableRuns++;
    calibration.worst = Math.max(calibration.worst, worst);
    calibration.tol = Math.max(BIOME_TOL, Math.min(PROBE_TOL_MAX, Math.ceil(calibration.worst) + CALIBRATE_SLACK));
  }
  console.warn("[Landmarks] biome search calibration " + calibration.runs + "/" + CALIBRATE_RUNS + " (" + biome + ", from " + fmtPoint(from) + " found " + fmtPoint(p) + fmtDist(p, from.x, from.z) +
    "): asked again " + asked.join("; ") + " => " + (usable ? "farthest " + Math.round(worst) + ", probe tolerance now " + calibration.tol : "not usable (farthest " + (answered ? Math.round(worst) : "none") + ", max " + PROBE_TOL_MAX + ")") +
    (seedSearchUsable() ? "" : "; the seed search cannot tell inside from outside here"));
}

// DEBUG_PROBES: the first PROBE_TRACE probes of a session log the asked point, the returned points and their distance, plus the
// biome at the asked point when its chunk happens to be loaded (Sentinela, 11/12). Off in releases: the calibration lines say it.
const DEBUG_PROBES = false;
const PROBE_TRACE = 5;
let probeTraced = 0;
function traceProbe(dim, biome, x, z, bounded, open) {
  const here = biomeIdAt(dim, { x, y: 64, z });
  console.warn("[Landmarks] probe trace " + probeTraced + "/" + PROBE_TRACE + ": asked " + x + ", 64, " + z + " for " + biome + "; bounded -> " +
    (bounded === null ? "not asked" : fmtPoint(bounded) + fmtDist(bounded, x, z)) + "; open -> " + (open === null ? "not asked" : fmtPoint(open) + fmtDist(open, x, z)) +
    "; getBiome there: " + (here ?? "not loaded") + " (tolerance " + probeTol() + ")");
}

/** True when (x, z) is in one of the biomes, by the seed: nothing is loaded. One search per tick (they can be slow). */
async function inBiome(dim, biomes, x, z) {
  const at = { x, y: 64, z };
  const open = (biome) => {
    probeStats.open++;
    const hit = nearTo(closestBiome(dim, at, biome), x, z);
    if (hit) probeStats.openHits++;
    return hit;
  };
  for (const biome of biomes) {
    let inside, boundedAt = null;
    if (probeBounded) {
      probeStats.bounded++;
      boundedAt = closestBiome(dim, at, biome, PROBE_BOX);
      inside = nearTo(boundedAt, x, z);
      if (inside) {
        probeStats.boundedHits++;
        probeVerified = true;
      } else if (!probeVerified) {
        await waitTicks(1); // the open check is a second search: next tick
        if (open(biome)) {
          inside = true;
          if (++probeOpenHits >= PROBE_OPEN_HITS) {
            probeBounded = false;
            console.warn("[Landmarks] bounded biome search not usable here (" + probeOpenHits + " open hits, no bounded hit); probes use the open search");
          }
        }
      }
    } else inside = open(biome);
    await waitTicks(1);
    if (DEBUG_PROBES && probeTraced < PROBE_TRACE) {
      probeTraced++;
      const openAt = closestBiome(dim, at, biome); // trace only: not counted in probeStats, on its own tick
      traceProbe(dim, biome, x, z, boundedAt, openAt);
      await waitTicks(1);
    }
    if (inside) return true;
  }
  return false;
}

/** Probe points covering the footprint centered on c, plus BIOME_MARGIN: the center first, then the edges. */
function probePoints(spec, c) {
  const hx = spec.size.x / 2 + BIOME_MARGIN, hz = spec.size.z / 2 + BIOME_MARGIN;
  const nx = Math.max(2, Math.ceil((2 * hx) / PROBE_STEP)), nz = Math.max(2, Math.ceil((2 * hz) / PROBE_STEP));
  const points = [[Math.round(c.x), Math.round(c.z)]];
  for (let i = 0; i <= nx; i++)
    for (let j = 0; j <= nz; j++) points.push([Math.round(c.x - hx + (2 * hx * i) / nx), Math.round(c.z - hz + (2 * hz * j) / nz)]);
  return points;
}

/**
 * A center whose footprint (and its margin) lies inside the allowed biomes (spec.biomeShare of the probes, the center always),
 * found from p, the closest biome point to `from`. p is on the border of the biome, so the candidates go into it, away from
 * `from`. Returns the center with biome: % of the probes inside.
 */
async function interiorCenter(dim, spec, from, p, taken, spawn, budget = { left: Infinity }) {
  const len = Math.hypot(p.x - from.x, p.z - from.z);
  const half = Math.hypot(spec.size.x, spec.size.z) / 2 + BIOME_MARGIN;
  // into the biome, straight on first, then turned up to ~70 degrees each way (1.7.22: three candidates on one line were not
  // enough for the Capsule and the Tournament)
  const base = len > 1 ? Math.atan2(p.z - from.z, p.x - from.x) : 0;
  const turns = len > 1 ? [0, 0.6, -0.6, 1.2, -1.2] : [0, Math.PI / 2, Math.PI, -Math.PI / 2];
  const candidates = [];
  if (len <= 1) candidates.push({ x: p.x, z: p.z });
  for (const k of [1, 1.75, 2.5]) for (const t of turns) candidates.push({ x: p.x + Math.cos(base + t) * half * k, z: p.z + Math.sin(base + t) * half * k });
  for (const c of candidates) {
    if (budget.left <= 0) return undefined;
    if (!overworldFree(taken, spawn, c.x, c.z)) continue;
    const points = probePoints(spec, c);
    const allowed = Math.floor(points.length * (1 - (spec.biomeShare ?? 1)) + 1e-9); // probes that may miss
    let miss = 0, inside = true;
    for (const [k, [x, z]] of points.entries()) {
      const calls = biomeCost.calls;
      const hit = await inBiome(dim, spec.biomes, x, z);
      budget.left -= biomeCost.calls - calls;
      if (hit) continue;
      if (k === 0 || ++miss > allowed) {
        inside = false; // the center (first probe) never misses
        break;
      }
    }
    if (inside) return { ...c, biome: Math.round((100 * (points.length - miss)) / points.length) };
  }
}

/**
 * Overworld draw. around: the center of a spot that failed, to draw near it (range, NEARBY_MIN..NEARBY_MAX by default) instead of anywhere
 * between MIN_DIST and MAX_DIST from the world spawn. Returns the corner { x, z }, with edge: true when no footprint fully
 * inside the biome was found and the closest biome point is used as before; undefined when no biome is found.
 */
// A draw tries DRAW_ATTEMPTS starting points before it settles for a biome border, within DRAW_PROBE_BUDGET seed searches
// (one per tick: the draw runs in the background, ~1 min at most).
const DRAW_ATTEMPTS = 3;
const DRAW_PROBE_BUDGET = 1200;

// interiorOnly: no biome border as fallback (undefined instead). Nearby draws always (a border spot is checked without SHIFT and
// half of it lies outside the biome: the 3 nearby draws of 11/12 could not pass), and every overworld draw (interiorOnlyOf). Not
// while the seed search cannot tell inside from outside (calibration): the border is then the only spot it gives, and the
// ground check decides as before.
async function drawOverworld(spec, plan, dim, around, range = { min: NEARBY_MIN, max: NEARBY_MAX }, interiorOnly = false) {
  const spawn = spawnPoint();
  const taken = takenCenters(spec, plan);
  const base = around ?? spawn;
  const corner = (c) => ({ x: Math.round(c.x - spec.size.x / 2), z: Math.round(c.z - spec.size.z / 2) });
  const budget = { left: DRAW_PROBE_BUDGET };
  let border;
  for (let attempt = 0; attempt < DRAW_ATTEMPTS && budget.left > 0; attempt++) {
    const a = Math.random() * Math.PI * 2;
    const d = around ? range.min + Math.random() * (range.max - range.min) : MIN_DIST + Math.random() * (MAX_DIST - MIN_DIST);
    const from = { x: Math.round(base.x + Math.cos(a) * d), y: 64, z: Math.round(base.z + Math.sin(a) * d) };
    const found = [];
    for (const biome of spec.biomes) {
      const p = closestBiome(dim, from, biome);
      await waitTicks(1);
      if (p) await calibrate(dim, biome, from, p); // the first CALIBRATE_RUNS points of a session, before any probe of this draw
      if (!p || !overworldFree(taken, spawn, p.x, p.z)) continue;
      found.push({ x: p.x, z: p.z, d: Math.hypot(p.x - from.x, p.z - from.z) });
    }
    if (!found.length) continue;
    found.sort((u, v) => u.d - v.d);
    for (const p of found.slice(0, 2)) {
      const c = await interiorCenter(dim, spec, from, p, taken, spawn, budget);
      if (c) return { ...corner(c), biome: c.biome }; // biome: % of the probes in the biomes (saved in the spot, shown by dbe:landmarks)
    }
    border ??= corner(found[0]);
  }
  return border && !(interiorOnly && seedSearchUsable()) ? { ...border, edge: true } : undefined;
}

/**
 * Overworld landmarks are only drawn inside their biomes (see drawOverworld): a border spot of the Capsule or the Tournament
 * (biomeShare 85%) never passes, and the border spots of the Yamcha House lay on the coast (11/12: 4 rejects with 63-100%
 * water, then a spot in the sea, and in the 2nd world the house on the beach sand).
 */
const interiorOnlyOf = (spec) => spec.dim === "overworld";
const insideText = (spec) => (spec.biomeShare !== undefined ? "with " + Math.round(spec.biomeShare * 100) + "% in its biomes" : "fully inside its biomes");

async function draw(spec, plan, dim, around, range) {
  return spec.dim === "overworld" ? drawOverworld(spec, plan, dim, around, range, interiorOnlyOf(spec)) : drawOnPlanet(spec, plan);
}

// Planet draws and level checks compute heights (and Frieza replays chunk decoration) for every sample point: up to
// hundreds of ms in one tick (perf 23/11: 180 ms average, 737 ms max per scan). They run in slices of at most SLICE_MS
// per tick instead; the points, their order and the answer are the same.
const SLICE_MS = 2;
function slicer() {
  let start = Date.now();
  return async () => {
    if (Date.now() - start < SLICE_MS) return;
    await waitTicks(1);
    start = Date.now();
  };
}

/** Heights of the planets are known without loading anything, so a bad spot is discarded here. */
async function drawOnPlanet(spec, plan) {
  const env = ENV[spec.dim];
  const taken = takenCenters(spec, plan);
  const pause = slicer();
  for (let attempt = 0; attempt < 40; attempt++) {
    const a = Math.random() * Math.PI * 2;
    const d = 300 + Math.random() * 1200;
    const x = Math.round(Math.cos(a) * d);
    const z = Math.round(Math.sin(a) * d);
    if (!farFrom(taken, x, z)) continue;
    if (await planetSurface(spec, env, { x, z }, pause)) return { x, z };
  }
  return undefined;
}

async function planetSurface(spec, env, spot, pause = slicer()) {
  const heights = [], points = [];
  for (let x = spot.x; x <= spot.x + spec.size.x + SAMPLE_STEP - 1; x += SAMPLE_STEP) {
    for (let z = spot.z; z <= spot.z + spec.size.z + SAMPLE_STEP - 1; z += SAMPLE_STEP) {
      await pause();
      if (!env.clear(x, z)) return undefined;
      const h = env.surface(x, z);
      if (h <= env.sea + 1) return undefined;
      heights.push(h);
      points.push([x, z]);
    }
  }
  const y = surfaceLevel(spec, heights);
  // env.free is the expensive test (Frieza replays the chunk decoration), so it only runs on terrain that already passed
  if (y === undefined) return undefined;
  if (env.free) {
    for (const [x, z] of points) {
      await pause();
      if (!env.free(x, z)) return undefined;
    }
  }
  return y;
}

/** The level the lowest layer sits on, or undefined when the ground is too uneven or the top leaves the world. */
function surfaceLevel(spec, heights) {
  heights.sort((a, b) => a - b);
  if (heights[heights.length - 1] - heights[0] > spec.maxRange) return undefined;
  const y = heights[heights.length >> 1];
  return y + spec.size.y > 319 ? undefined : y;
}

const pieceFrom = (spot, piece, y) => ({ x: spot.x + piece.dx, y, z: spot.z + piece.dz });
const pieceTo = (spot, piece, y, height) => ({ x: spot.x + piece.dx + piece.x - 1, y: y + height - 1, z: spot.z + piece.dz + piece.z - 1 });

async function withPieceArea(dim, spec, spot, piece, y, work) {
  const from = pieceFrom(spot, piece, y);
  const to = pieceTo(spot, piece, y, 1);
  const area = await acquireLoadedArea(dim, from, to, "landmark " + spec.key);
  try {
    return await work();
  } finally {
    releaseLoadedArea(area);
  }
}

// Same test as the core (aF.isUnavailable in index.js): the block is outside loaded chunks or the world, not a real error.
const isUnavailable = (error) => /LocationInUnloadedChunk|LocationOutOfWorldBoundaries|unloaded chunk|outside.*(?:world|bound)/i.test(error?.name + ": " + error);

// Water plants and waterlogged blocks: the ground under them is under water (test of 10/12: the Red Ribbon read the sea bed under
// kelp and seagrass as dry ground and was placed at y=46 with the sea above it).
const UNDERWATER = /kelp|seagrass|sea_pickle|coral|water/;
function isWet(block) {
  try {
    return !!block && (block.isLiquid || block.isWaterlogged || UNDERWATER.test(block.typeId));
  } catch (e) {
    return false;
  }
}

/** Surface of a column: { block, wet } (wet: water at or above the ground), or undefined. */
function surfaceAt(dim, x, z) {
  let block = dim.getTopmostBlock({ x, z });
  let wet = false;
  while (block && !block.isLiquid && SOFT.test(block.typeId)) {
    if (isWet(block)) wet = true;
    block = block.below();
  }
  if (!block) return undefined;
  // getTopmostBlock may skip the water itself: the block right above the ground tells
  if (block.isLiquid || isWet(block) || isWet(block.above())) wet = true;
  return { block, wet };
}

/** Biome id at a loaded location, or undefined (API without getBiome, or not readable). */
function biomeIdAt(dim, location) {
  try {
    return dim.getBiome?.(location)?.id;
  } catch (e) {
    return undefined;
  }
}

/** Sample offsets of a spec relative to its spot: every SAMPLE_STEP inside each piece. */
function sampleOffsets(spec) {
  const offsets = new Map();
  for (const piece of spec.pieces)
    for (let i = 0; i < piece.x; i += SAMPLE_STEP) for (let j = 0; j < piece.z; j += SAMPLE_STEP) offsets.set(piece.dx + i + "," + (piece.dz + j), [piece.dx + i, piece.dz + j]);
  return [...offsets.values()];
}

/** Surface of every SAMPLE_STEP grid column around the spot (SHIFT on each side): "x,z" -> { y, wet } or null when unreadable. */
async function sampleGround(dim, spec, spot, offsets, shift) {
  const maxI = Math.max(...offsets.map((o) => o[0])), maxJ = Math.max(...offsets.map((o) => o[1]));
  const x1 = spot.x - shift, x2 = spot.x + maxI + shift, z1 = spot.z - shift, z2 = spot.z + maxJ + shift;
  const ground = new Map();
  for (let tx = x1; tx <= x2; tx += SAMPLE_TILE) {
    for (let tz = z1; tz <= z2; tz += SAMPLE_TILE) {
      const ex = Math.min(tx + SAMPLE_TILE - 1, x2), ez = Math.min(tz + SAMPLE_TILE - 1, z2);
      const area = await acquireLoadedArea(dim, { x: tx, y: -64, z: tz }, { x: ex, y: -64, z: ez }, "landmark " + spec.key + " ground");
      try {
        await waitTicks(SETTLE_TICKS);
        for (let x = tx; x <= ex; x += SAMPLE_STEP) {
          for (let z = tz; z <= ez; z += SAMPLE_STEP) {
            let block;
            try {
              block = surfaceAt(dim, x, z);
            } catch (e) {
              if (!isUnavailable(e)) throw e; // any other error is a real failure of this attempt
              ground.set(x + "," + z, null); // chunk not readable yet
              continue;
            }
            ground.set(x + "," + z, block ? { y: block.block.location.y, wet: block.wet, biome: biomeIdAt(dim, { x, y: block.block.location.y + 1, z }) } : { none: true });
          }
        }
      } finally {
        releaseLoadedArea(area);
      }
    }
  }
  return ground;
}

/** Verdict of the ground for the spot moved by (ox, oz): { y } or { why, unreadable? }. */
function groundVerdict(spec, spot, offsets, ground, ox, oz) {
  const heights = [];
  let wet = 0, known = 0, inBiomes = 0;
  for (const [i, j] of offsets) {
    const sample = ground.get(spot.x + ox + i + "," + (spot.z + oz + j));
    if (!sample) return { why: "surface not readable", unreadable: true };
    if (sample.none) return { why: "no ground in a column" };
    heights.push(sample.y);
    if (sample.wet) wet++;
    if (sample.biome !== undefined && spec.biomes) {
      known++;
      if (spec.biomes.includes(sample.biome)) inBiomes++;
    }
  }
  if (wet / heights.length > MAX_WET) return { why: "water on " + Math.round((100 * wet) / heights.length) + "% of the ground (max " + MAX_WET * 100 + "%)" };
  const need = spec.biomeShare ?? GROUND_BIOME_SHARE;
  if (spec.biomes && known && inBiomes / known < need) return { why: "only " + Math.round((100 * inBiomes) / known) + "% of the ground in its biomes (min " + Math.round(need * 100) + "%)" };
  const low = Math.min(...heights), high = Math.max(...heights);
  const y = surfaceLevel(spec, heights);
  if (y === undefined) return { why: high - low > spec.maxRange ? "ground uneven by " + (high - low) + " blocks (max " + spec.maxRange + ")" : "top would leave the world" };
  return { y };
}

/**
 * Overworld: the drawn spot, or the closest position up to `shift` blocks away, whose ground and footprint are usable. The
 * nearby draws use shift 0: each one samples only its own footprint, so it stays short.
 */
async function chooseOverworldLevel(dim, spec, spot, shift = SHIFT) {
  const offsets = sampleOffsets(spec);
  const ground = await sampleGround(dim, spec, spot, offsets, shift);
  const shifts = [];
  for (let ox = -shift; ox <= shift; ox += SAMPLE_STEP) for (let oz = -shift; oz <= shift; oz += SAMPLE_STEP) shifts.push([ox, oz]);
  shifts.sort((a, b) => Math.hypot(a[0], a[1]) - Math.hypot(b[0], b[1]));
  const usable = [];
  let first;
  for (let k = 0; k < shifts.length; k++) {
    const [ox, oz] = shifts[k];
    if (k && k % 10 === 0) await waitTicks(1); // up to ~29k cached reads for the Capsule: spread over ticks
    const verdict = groundVerdict(spec, spot, offsets, ground, ox, oz);
    if (!ox && !oz) first = verdict;
    if (verdict.y !== undefined) usable.push({ x: spot.x + ox, z: spot.z + oz, y: verdict.y });
  }
  // The drawn spot itself unreadable: nothing is known about it yet, so it is kept and tried again later.
  if (!usable.length && first.unreadable) return { reason: "surface not readable yet", transient: true };
  let builds;
  for (const candidate of usable.slice(0, 3)) {
    builds = await findBuilds(dim, spec, candidate, candidate.y);
    if (!builds) return candidate;
  }
  return { reason: builds ? "found " + builds : first.why + (shift ? "; no position within " + shift + " blocks is better" : "") };
}

/** The first block from PLACED_BLOCKS where the piece would be written ("type at x,y,z"), or undefined. */
async function pieceHasBuilds(dim, spec, spot, piece, y) {
  const top = y + spec.size.y - 1;
  const ignored = ENV[spec.dim]?.generated ?? [];
  const types = ignored.length ? PLACED_BLOCKS.filter((t) => !ignored.includes(t)) : PLACED_BLOCKS;
  for (let cx = spot.x + piece.dx; cx < spot.x + piece.dx + piece.x; cx += 16) {
    for (let cz = spot.z + piece.dz; cz < spot.z + piece.dz + piece.z; cz += 16) {
      const volume = new BlockVolume({ x: cx, y, z: cz }, {
        x: Math.min(cx + 15, spot.x + piece.dx + piece.x - 1),
        y: top,
        z: Math.min(cz + 15, spot.z + piece.dz + piece.z - 1),
      });
      const found = dim.getBlocks(volume, { includeTypes: types }, true);
      if (found.getCapacity() > 0) {
        for (const p of found.getBlockLocationIterator()) return (dim.getBlock(p)?.typeId ?? "a placed block") + " at " + p.x + "," + p.y + "," + p.z;
        return "a placed block";
      }
      await waitTicks(1);
    }
  }
}

/** First PLACED_BLOCKS block found under any piece at this level, or undefined. */
async function findBuilds(dim, spec, spot, y) {
  for (const piece of spec.pieces) {
    const found = await withPieceArea(dim, spec, spot, piece, y, () => pieceHasBuilds(dim, spec, spot, piece, y));
    if (found) return found;
  }
}

/**
 * Decides where and how high a drawn spot is built. Returns { x, z, y }, or { reason } when the spot has to be drawn
 * again, or { reason, transient: true } when the ground could not be read yet (the spot is kept and tried later).
 */
async function chooseLevel(dim, spec, spot, shift) {
  const env = ENV[spec.dim];
  if (!env) return chooseOverworldLevel(dim, spec, spot, shift);
  const y = await planetSurface(spec, env, spot);
  if (y === undefined) return { reason: "planet ground too uneven, wet or reserved" };
  const first = (v) => Math.floor(v / 16);
  const ready = await env.prepare(first(spot.x), first(spot.z), first(spot.x + spec.size.x - 1), first(spot.z + spec.size.z - 1));
  if (!ready) return { reason: "planet chunk edited by a player (protected) or legacy" };
  const builds = await findBuilds(dim, spec, spot, y);
  return builds ? { reason: "found " + builds } : { x: spot.x, z: spot.z, y };
}

/**
 * Swaps the floor blocks of spec.floor in the bottom layers of a piece. Only where the template itself has that block: dirt or
 * moss a player put on a base placed earlier stays as it is. Without the template nothing is swapped.
 */
function* floorJob(dim, spec, spot, piece, y) {
  const { swap, layers, support } = spec.floor;
  let template;
  try {
    template = world.structureManager.get(piece.id);
  } catch (e) {
    template = undefined;
  }
  if (!template) {
    console.warn("[Landmarks] " + spec.key + ": structure " + piece.id + " not found; floor left as is");
    return;
  }
  const templateType = (i, k, j) => {
    try {
      return template.getBlockPermutation({ x: i, y: k, z: j })?.type.id;
    } catch (e) {
      return undefined;
    }
  };
  for (let i = 0; i < piece.x; i++) {
    for (let j = 0; j < piece.z; j++) {
      for (let k = 0; k < layers; k++) {
        const block = dim.getBlock({ x: spot.x + piece.dx + i, y: y + k, z: spot.z + piece.dz + j });
        let to = block && swap[block.typeId];
        if (!to || templateType(i, k, j) !== block.typeId) continue;
        if (support?.[to]) {
          const below = block.below();
          if (!below || below.isAir || below.isLiquid) to = support[to];
        }
        block.setType(to);
      }
    }
    yield;
  }
}

/** Follow-up of a landmark placed before its floor swap (or of an interrupted one): swaps it now, once. */
async function refloor(dim, key, spot) {
  const spec = SPECS.find((s) => s.key === key);
  for (const piece of spec.pieces) await withPieceArea(dim, spec, spot, piece, spot.y, () => runJobAsync(floorJob(dim, spec, spot, piece, spot.y)));
  spot.floor = spec.floor.version;
  console.log("[Landmarks] " + key + ": floor swapped to the planet ground");
}

/** Fills the columns under the lowest layer of a piece. Only air, liquid and plants are replaced. */
function* foundationJob(dim, spec, spot, piece, y) {
  for (let i = 0; i < piece.x; i++) {
    for (let j = 0; j < piece.z; j++) {
      const x = spot.x + piece.dx + i;
      const z = spot.z + piece.dz + j;
      if (dim.getBlock({ x, y, z })?.isAir !== false) continue;
      for (let below = y - 1; below >= y - FOUNDATION_DEPTH; below--) {
        const block = dim.getBlock({ x, y: below, z });
        if (!block || !(block.isAir || block.isLiquid || FOUNDATION_SOFT.test(block.typeId))) break;
        block.setType(spec.foundation);
      }
    }
    yield;
  }
}

/**
 * Skirt of spec.skirt around the footprint. A column gets it only where the landmark has ground at its edge, the slope is above
 * the natural ground, and that ground is natural terrain (SKIRT_GROUND: never water, leaves, trunks, cactus or mushrooms). Only
 * air and low plants are replaced, and never in a column where a player is.
 */
function* skirtJob(dim, spec, spot, tile) {
  const { width, top, fill } = spec.skirt;
  const x0 = spot.x, z0 = spot.z, x1 = spot.x + spec.size.x - 1, z1 = spot.z + spec.size.z - 1, y = spot.y;
  const out = (v, lo, hi) => (v < lo ? lo - v : v > hi ? v - hi : 0);
  const clamp = (v, lo, hi) => Math.min(hi, Math.max(lo, v));
  // tile: only the columns of one strip (reskirt); without it, the whole skirt
  const xa = Math.max(x0 - width, tile?.x1 ?? -Infinity), xb = Math.min(x1 + width, tile?.x2 ?? Infinity);
  const za = Math.max(z0 - width, tile?.z1 ?? -Infinity), zb = Math.min(z1 + width, tile?.z2 ?? Infinity);
  for (let x = xa; x <= xb; x++) {
    const players = dim.getPlayers().map((p) => p.location); // read again each row: the job spans ticks
    for (let z = za; z <= zb; z++) {
      const d = out(x, x0, x1) + out(z, z0, z1);
      if (d === 0 || d > width) continue;
      if (players.some((p) => Math.abs(p.x - (x + 0.5)) < 1.3 && Math.abs(p.z - (z + 0.5)) < 1.3 && p.y > y - width - FOUNDATION_DEPTH && p.y < y + 2)) continue;
      const edge = dim.getBlock({ x: clamp(x, x0, x1), y, z: clamp(z, z0, z1) });
      if (!edge || edge.isAir || edge.isLiquid) continue;
      const t = y - d;
      let g = t;
      let ground;
      for (; g >= t - FOUNDATION_DEPTH; g--) {
        const block = dim.getBlock({ x, y: g, z });
        if (!block) break;
        if (block.isAir || SKIRT_SOFT.test(block.typeId)) continue;
        ground = block;
        break;
      }
      if (!ground || g >= t || !SKIRT_GROUND.test(ground.typeId)) continue;
      // "ground": the same blocks as the natural ground of that column (grass or dbe:dirtstone_grass on top, what is under it below)
      let under;
      if (fill === "ground") {
        const b = ground.below();
        under = b && SKIRT_GROUND.test(b.typeId) ? b.typeId : "minecraft:dirt";
      }
      const topType = top === "ground" ? ground.typeId : top, fillType = fill === "ground" ? under : fill;
      for (let k = g + 1; k <= t; k++) dim.getBlock({ x, y: k, z })?.setType(k === t ? topType : fillType);
    }
    yield;
  }
}

// The skirt is done in strips of SKIRT_TILE x SKIRT_TILE columns, each in its own temporary loaded area that also covers the
// skirt width around it (the edge of the landmark it reads): at most 64 x 64 blocks, 25 chunks, like a piece. One area for
// the whole skirt of the Capsule (~157 x 170, over 110 chunks) could pass the TickingAreaManager capacity, and the skirt was
// then never made. spot.skirtTiles: strips done while the skirt is owed; spot.skirt = version only when all are done.
const SKIRT_TILE = 48;
const SKIRT_RETRY_TICKS = 600; // a skirt with strips left is tried again this long after the failure, with a player near
const skirtRetryAt = new Map(); // key -> tick
const skirtMayRetry = (key) => system.currentTick >= (skirtRetryAt.get(key) ?? 0);

/** Skirt of a landmark (placement or follow-up), strip by strip. Never throws; true when the whole skirt is done. */
async function reskirt(dim, spec, spot) {
  const w = spec.skirt.width;
  const xa = spot.x - w, xb = spot.x + spec.size.x - 1 + w, za = spot.z - w, zb = spot.z + spec.size.z - 1 + w;
  const tiles = [];
  for (let x = xa; x <= xb; x += SKIRT_TILE) for (let z = za; z <= zb; z += SKIRT_TILE) tiles.push({ x1: x, x2: Math.min(x + SKIRT_TILE - 1, xb), z1: z, z2: Math.min(z + SKIRT_TILE - 1, zb) });
  // a strip entirely inside the footprint has no skirt column: it counts as done, with no area (the indices stay the same)
  const fx1 = spot.x + spec.size.x - 1, fz1 = spot.z + spec.size.z - 1;
  const empty = (t) => t.x1 >= spot.x && t.x2 <= fx1 && t.z1 >= spot.z && t.z2 <= fz1;
  const strips = tiles.filter((t) => !empty(t)).length;
  const done = new Set(spot.skirtTiles ?? []);
  spot.skirtTiles = [...done]; // the skirt is owed from here until every strip is done
  let failed = 0, lastError;
  for (const [i, t] of tiles.entries()) {
    if (done.has(i) || empty(t)) continue;
    let area;
    try {
      area = await acquireLoadedArea(dim, { x: t.x1 - w, y: spot.y, z: t.z1 - w }, { x: t.x2 + w, y: spot.y, z: t.z2 + w }, "landmark " + spec.key + " skirt " + (i + 1) + "/" + tiles.length);
      await runJobAsync(skirtJob(dim, spec, spot, t));
      done.add(i);
      spot.skirtTiles = [...done].sort((a, b) => a - b);
    } catch (e) {
      failed++;
      lastError = e;
    } finally {
      if (area) releaseLoadedArea(area);
    }
  }
  if (!failed) {
    spot.skirt = spec.skirt.version;
    delete spot.skirtTiles;
    skirtRetryAt.delete(spec.key);
    console.log("[Landmarks] " + spec.key + ": skirt done (" + strips + " strip(s))");
    return true;
  }
  skirtRetryAt.set(spec.key, system.currentTick + SKIRT_RETRY_TICKS);
  console.warn("[Landmarks] " + spec.key + ": skirt not finished, " + failed + " of " + strips + " strip(s) left (tried again when a player comes near): " + lastError);
  return false;
}

let busy = false;
const checkLogged = new Set(); // "key@x,z": the "checking the ground" line once per spot and session (not on every wait)
let checking; // { key, since }: the landmark placeLandmark is working on (dbe:landmarks: "checking the ground now")
let drawTurn = 0;
const drawAfter = new Map(); // key -> tick before which a landmark whose draw found nothing is not drawn again

/**
 * Overworld: one nearby draw for a spot that failed while a player was near (spot.nearby = { k, reason }, saved). Each call
 * checks one alternative without SHIFT and returns, so busy is released between them and the other landmarks go on. Returns a
 * usable level ({ x, z, y, nearby }), { pending: true } while draws remain, or the final verdict once NEARBY_TRIES failed.
 */
async function nextNearby(dim, spec, spot, plan) {
  const state = spot.nearby;
  const k = ++state.k;
  let alt, level;
  try {
    alt = await drawOverworld(spec, plan, dim, centerOf(spec, spot), undefined, true);
    level = alt ? await chooseLevel(dim, spec, alt, 0) : { reason: "no area " + insideText(spec) + " around it" };
    if (level.transient) level = { reason: level.reason }; // an alternative is never waited for
    if (level.y !== undefined && !stillFree(spec, plan, level)) level = { reason: "another spot was planned there meanwhile" };
  } catch (e) {
    // chunks of a nearby draw (up to ~480 blocks from the player) that did not load in time: this try does not count, and a
    // new nearby draw (another random point around the spot) runs on a later scan, up to NEARBY_TIMEOUTS times per spot
    // (test of 10/12: two of the three nearby draws were lost this way)
    if ((e?.stage === "loading" || /timed out/i.test(String(e?.message ?? e))) && (state.timeouts ?? 0) < NEARBY_TIMEOUTS) {
      state.timeouts = (state.timeouts ?? 0) + 1;
      state.k = k - 1;
      console.warn("[Landmarks] " + spec.key + ": nearby draw " + k + "/" + NEARBY_TRIES + ": area not loaded in time (" + state.timeouts + "/" + NEARBY_TIMEOUTS + "), drawing another one");
      return { pending: true };
    }
    level = { reason: "error: " + String(e?.message ?? e).slice(0, 80) }; // other failure: this draw is rejected
  }
  console.warn("[Landmarks] " + spec.key + ": nearby draw " + k + "/" + NEARBY_TRIES + (alt ? " at " + alt.x + ", " + alt.z + " (biome " + alt.biome + "% of the probes)" : "") + (level.y === undefined ? " rejected: " + level.reason : " usable"));
  if (level.y !== undefined) return { ...level, nearby: k };
  if (k < NEARBY_TRIES) return { pending: true };
  return { reason: state.reason + "; " + NEARBY_TRIES + " nearby draws also failed" };
}

/**
 * A landmark whose draw found no usable area keeps searching: each draw that finds nothing waits twice as long as the one
 * before (DRAW_COOLDOWN, up to SEARCH_COOLDOWN_MAX), and plan.searching[key] = { draws, last } keeps the count for
 * dbe:landmarks ("still searching"). Removed when a spot is drawn.
 */
const SEARCH_COOLDOWN_MAX = 9600; // 8 min
function searchCooldown(draws) {
  return Math.min(SEARCH_COOLDOWN_MAX, DRAW_COOLDOWN * 2 ** Math.max(0, Math.min(draws - 1, 10)));
}

/** Draws a spot for a landmark that has none. Runs over several ticks (seed probes), with busy set. */
async function drawMissing(spec, plan) {
  busy = true;
  let dirty = false;
  try {
    const rejects = plan.rejects?.[spec.key] ?? 0;
    const near = spec.dim === "overworld" ? plan.redrawNear?.[spec.key] : undefined;
    const nearTry = (near?.n ?? 0) + 1;
    let drawn = await draw(spec, plan, dimensionOf(spec), near, near && { min: REDRAW_MIN, max: REDRAW_MAX * nearTry });
    if (near) {
      dirty = true; // the count is saved even when nothing is drawn
      if (drawn || nearTry >= REDRAW_NEAR_TRIES) {
        delete plan.redrawNear[spec.key];
        if (!Object.keys(plan.redrawNear).length) delete plan.redrawNear;
      } else near.n = nearTry;
      if (!drawn && nearTry < REDRAW_NEAR_TRIES) {
        drawAfter.set(spec.key, system.currentTick + DRAW_COOLDOWN);
        console.warn("[Landmarks] " + spec.key + ": no area " + insideText(spec) + " within " + REDRAW_MAX * nearTry + " blocks of the rejected spot (near draw " + nearTry + "/" + REDRAW_NEAR_TRIES + "); next one farther in " + Math.round(DRAW_COOLDOWN / 20) + " s");
        return;
      }
      if (!drawn) {
        console.warn("[Landmarks] " + spec.key + ": no area " + insideText(spec) + " near the rejected spot after " + REDRAW_NEAR_TRIES + " near draws; drawing anywhere");
        drawn = await draw(spec, plan, dimensionOf(spec));
      }
    }
    if (drawn && !stillFree(spec, plan, drawn)) {
      console.warn("[Landmarks] " + spec.key + ": drawn spot " + drawn.x + ", " + drawn.z + " was taken meanwhile; drawing again");
      return;
    }
    if (!drawn) {
      const searching = ((plan.searching ??= {})[spec.key] ??= { draws: 0 });
      searching.draws++;
      searching.last = interiorOnlyOf(spec) && seedSearchUsable() ? "no area " + insideText(spec) + " found" : "no biome found";
      dirty = true;
      const wait = searchCooldown(searching.draws);
      drawAfter.set(spec.key, system.currentTick + wait);
      console.warn("[Landmarks] " + spec.key + ": still searching, " + searching.last + " (draw " + searching.draws + "); next draw in " + Math.round(wait / 20) + " s");
      return;
    }
    if (plan.searching?.[spec.key]) {
      delete plan.searching[spec.key];
      if (!Object.keys(plan.searching).length) delete plan.searching;
    }
    plan.spots[spec.key] = rejects ? { ...drawn, rejects, lastReject: plan.lastRejects?.[spec.key] } : drawn;
    dirty = true;
    const c = centerOf(spec, drawn);
    console.log("[Landmarks] " + spec.key + ": planned at X " + Math.round(c.x) + " Z " + Math.round(c.z) + (drawn.biome !== undefined ? " (biome " + drawn.biome + "% of the probes)" : "") + (near ? " near the rejected spot" : "") + (rejects ? ", after " + rejects + " reject(s)" : "") + "; probes so far: bounded " + probeStats.boundedHits + "/" + probeStats.bounded + " in, open " + probeStats.openHits + "/" + probeStats.open + " in");
    if (drawn.edge) console.warn("[Landmarks] " + spec.key + ": no footprint fully inside its biome found; using the biome border at " + drawn.x + ", " + drawn.z);
  } catch (e) {
    drawAfter.set(spec.key, system.currentTick + DRAW_COOLDOWN);
    console.warn("[Landmarks] " + spec.key + ": draw failed: " + e);
  } finally {
    try {
      if (dirty) savePlan(plan);
    } catch (e) {
      console.warn("[Landmarks] could not save the plan: " + e);
    }
    busy = false;
  }
}

/**
 * A biome-border spot of an overworld landmark, drawn before 1.7.22 (11/12) and not checked yet, is dropped and drawn again
 * inside the biomes (its ground cannot pass, and it would send the player there for nothing). Its rejects are kept.
 */
const uncheckedBorder = (spec, spot) => interiorOnlyOf(spec) && enabled(spec) && !!spot?.edge && !spot.placed && !spot.none && spot.y === undefined && !spot.nearby;

/**
 * A world where every overworld landmark already has a spot never draws, so the calibration (run by the draws) would never
 * run and dropBorderSpots would keep the old border spots (Arquiteto, a8a52b6: the test world of 11/12, with the Capsule, the
 * Tournament and the Yamcha House on borders). With such a spot and no calibration yet, scan calibrates from it: the search
 * for its first biome from its center, then calibrate. Once a session, with busy set (one search per tick).
 */
let borderCalibrated = false;
async function calibrateFromBorder(plan) {
  const spec = SPECS.find((s) => uncheckedBorder(s, plan.spots[s.key]));
  if (!spec) return;
  borderCalibrated = true;
  busy = true;
  try {
    const dim = dimensionOf(spec);
    const c = centerOf(spec, plan.spots[spec.key]);
    const from = { x: Math.round(c.x), y: 64, z: Math.round(c.z) };
    for (const biome of spec.biomes) {
      const p = closestBiome(dim, from, biome);
      await waitTicks(1);
      if (!p) continue;
      console.warn("[Landmarks] " + spec.key + ": old biome-border spot and no calibration yet this session; calibrating from it");
      await calibrate(dim, biome, from, p);
      break;
    }
  } catch (e) {
    console.warn("[Landmarks] calibration from a border spot: " + e);
  } finally {
    busy = false;
  }
}

function dropBorderSpots(plan) {
  let dirty = false;
  if (!calibration.usableRuns) return; // only once the seed search is known to tell inside from outside (else the same border comes back)
  for (const spec of SPECS) {
    const spot = plan.spots[spec.key];
    if (!uncheckedBorder(spec, spot)) continue;
    delete plan.spots[spec.key];
    if (spot.rejects) {
      (plan.rejects ??= {})[spec.key] = spot.rejects;
      if (spot.lastReject) (plan.lastRejects ??= {})[spec.key] = spot.lastReject;
    }
    console.warn("[Landmarks] " + spec.key + ": biome-border spot " + spot.x + ", " + spot.z + " dropped before any check; drawing one " + insideText(spec));
    dirty = true;
  }
  if (dirty) savePlan(plan);
}

async function placeLandmark(dim, spec, spot, plan) {
  busy = true;
  checking = { key: spec.key, since: system.currentTick };
  try {
    if (spot.y === undefined) {
      let level;
      const where = spec.key + "@" + spot.x + "," + spot.z;
      if (!spot.nearby && !checkLogged.has(where) && checkLogged.add(where)) console.log("[Landmarks] " + spec.key + ": player near, checking the ground at X " + Math.round(centerOf(spec, spot).x) + " Z " + Math.round(centerOf(spec, spot).z));
      if (spot.nearby) {
        level = await nextNearby(dim, spec, spot, plan);
        if (level.pending) return; // next alternative on a later scan
      } else {
        level = await chooseLevel(dim, spec, spot);
        if (spec.dim === "overworld" && level.y === undefined && !level.transient) {
          spot.nearby = { k: 0, reason: level.reason };
          console.warn("[Landmarks] " + spec.key + ": " + level.reason + "; trying " + NEARBY_TRIES + " nearby draws, one per scan");
          return;
        }
      }
      if (level.transient) {
        // Not an error: kept and tried again on a later scan, without counting towards MAX_TRIES.
        spot.waits = (spot.waits ?? 0) + 1;
        console.warn("[Landmarks] " + spec.key + ": spot kept, " + level.reason + " (wait " + spot.waits + ")");
        return;
      }
      if (level.y === undefined) {
        // No new spot right now is not the end: scan keeps drawing, with the count kept in plan.rejects.
        // The new draw runs in drawMissing on a later scan, so busy is not held for it here.
        const rejects = (spot.rejects ?? 0) + 1;
        const center = centerOf(spec, spot);
        for (const k of Object.keys(spot)) delete spot[k];
        if (rejects >= MAX_REJECTS) Object.assign(spot, { none: true, rejects, lastReject: level.reason });
        else {
          delete plan.spots[spec.key];
          (plan.rejects ??= {})[spec.key] = rejects;
          (plan.lastRejects ??= {})[spec.key] = level.reason;
          if (spec.dim === "overworld") (plan.redrawNear ??= {})[spec.key] = { x: Math.round(center.x), z: Math.round(center.z) };
        }
        console.warn("[Landmarks] " + spec.key + ": spot rejected (" + rejects + "): " + level.reason + (rejects >= MAX_REJECTS ? "; giving up" : "; drawing again"));
        return;
      }
      if (level.x !== spot.x || level.z !== spot.z) console.warn("[Landmarks] " + spec.key + ": moved " + (level.x - spot.x) + ", " + (level.z - spot.z) + " blocks to usable ground" + (level.nearby ? " (nearby draw " + level.nearby + ")" : ""));
      delete spot.edge;
      delete spot.nearby;
      spot.x = level.x;
      spot.z = level.z;
      spot.y = level.y;
      spot.done = 0;
      savePlan(plan);
    }
    for (let i = spot.done ?? 0; i < spec.pieces.length; i++) {
      const piece = spec.pieces[i];
      await withPieceArea(dim, spec, spot, piece, spot.y, async () => {
        world.structureManager.place(piece.id, dim, pieceFrom(spot, piece, spot.y));
      });
      spot.done = i + 1;
      savePlan(plan);
      await waitTicks(10);
    }
    for (const piece of spec.pieces) {
      await withPieceArea(dim, spec, spot, piece, spot.y, async () => {
        await runJobAsync(foundationJob(dim, spec, spot, piece, spot.y)); // first: a swapped floor may need ground under it
        if (spec.floor) await runJobAsync(floorJob(dim, spec, spot, piece, spot.y));
      });
    }
    if (spec.floor) spot.floor = spec.floor.version;
    if (spec.skirt) await reskirt(dim, spec, spot); // never throws; strips left are finished by the followUp
    liftPlayersInside(dim, spec, spot);
    spot.placed = true;
    delete spot.lastError;
    console.log("[Landmarks] placed " + spec.key + " at " + spot.x + ", " + spot.y + ", " + spot.z);
    await spec.onPlaced?.(spot, dim);
  } catch (e) {
    if (e.stage !== "loading") spot.tries = (spot.tries ?? 0) + 1;
    spot.lastError = String(e?.message ?? e).slice(0, 120);
    // a loading failure is not counted (tried again on a later scan): "attempt undefined" in the log of 11/12
    console.warn("[Landmarks] could not place " + spec.key + (e.stage === "loading" ? " (area not loaded, tried again later; not counted)" : " (attempt " + spot.tries + "/" + MAX_TRIES + ")") + ": " + e);
  } finally {
    try {
      savePlan(plan);
    } catch (e) {
      console.warn("[Landmarks] could not save the plan: " + e);
    }
    checking = undefined;
    busy = false;
  }
}

/** A player who stood on the spot (a teleport right onto it) may now be inside the build: move them up to clear ground. */
function liftPlayersInside(dim, spec, spot) {
  for (const player of dim.getPlayers()) {
    try {
      const { x, y, z } = player.location;
      if (x < spot.x || x >= spot.x + spec.size.x || z < spot.z || z >= spot.z + spec.size.z || y < spot.y - 1 || y > spot.y + spec.size.y + 1) continue;
      if (isSafeStanding(dim, player.location)) continue;
      let target;
      for (let ty = Math.max(Math.floor(y), spot.y); ty <= spot.y + spec.size.y + 1 && !target; ty++) if (isSafeStanding(dim, { x, y: ty, z })) target = { x, y: ty, z };
      if (!target) {
        const top = dim.getTopmostBlock({ x: Math.floor(x), z: Math.floor(z) });
        if (top) target = { x, y: top.location.y + 1, z };
      }
      if (!target) continue;
      player.teleport(target);
      console.warn("[Landmarks] " + player.name + " was inside " + spec.key + "; moved up to y=" + target.y);
    } catch (e) {
      console.warn("[Landmarks] could not move a player out of " + spec.key + ": " + e);
    }
  }
}

async function finishFollowUp(dim, spec, spot, plan) {
  busy = true;
  try {
    await spec.followUp.run(spot, dim);
    savePlan(plan);
  } catch (e) {
    console.warn("[Landmarks] " + spec.key + " follow-up failed: " + e);
  } finally {
    busy = false;
  }
}

// ---------------------------------------------------------------- Bills and Whis leave Kami's Lookout
// They live on Bills' planet now (residents of world_residents.js). lookout.mcstructure no longer has them; in worlds where
// the old Lookout was already placed (index.js sets lookoutLoaded before placing it), the two saved there are removed once,
// with the area loaded and a player near. plan.lookoutMoved = 1 records that it is done (also with 0 found).
const LOOKOUT_BW = {
  center: { x: 141.5, y: 299, z: 178 }, // between Whis (140.5, 299, 177.5) and Beerus (142.5, 299, 178.5), from the NBT
  from: { x: 110, y: 280, z: 150 },
  to: { x: 170, y: 310, z: 205 },
  near: 96,
  radius: 48,
  settle: 60, // ticks of ready area before looking: entities of a chunk may show up after its blocks
  recheck: 1200, // with none found, a second look this much later (1 min) before it is marked done
};
let lookoutReadySince, lookoutEmptySince;

function moveLookoutResidents(plan) {
  if (plan.lookoutMoved) return;
  if (world.getDynamicProperty("lookoutLoaded") !== true) {
    plan.lookoutMoved = 1; // not placed yet: the new Lookout comes without them
    savePlan(plan);
    return;
  }
  const dim = world.getDimension(OVERWORLD);
  const { center } = LOOKOUT_BW;
  if (!dim.getPlayers().some((p) => Math.hypot(p.location.x - center.x, p.location.z - center.z) <= LOOKOUT_BW.near) ||
      !areaReady(dim, LOOKOUT_BW.from, LOOKOUT_BW.to)) {
    lookoutReadySince = undefined;
    return;
  }
  lookoutReadySince ??= system.currentTick;
  if (system.currentTick - lookoutReadySince < LOOKOUT_BW.settle) return;
  const counts = {};
  const found = [];
  for (const type of ["dbe:beerus", "dbe:whis"]) {
    counts[type] = 0;
    for (const entity of dim.getEntities({ type, location: center, maxDistance: LOOKOUT_BW.radius })) {
      if (entity.getTags().some((t) => t.startsWith("dbe_resident:")) || entity.getDynamicProperty("dbe:spawned_by") !== undefined) continue;
      found.push(entity);
      counts[type]++;
    }
  }
  // 0 found is final, so it is only trusted on a second look at least LOOKOUT_BW.recheck later: the entities up at y~299
  // may not have loaded yet on the first one
  if (!found.length) {
    if (lookoutEmptySince === undefined) {
      lookoutEmptySince = system.currentTick;
      return;
    }
    if (system.currentTick - lookoutEmptySince < LOOKOUT_BW.recheck) return;
  }
  for (const entity of found) entity.remove();
  plan.lookoutMoved = 1;
  savePlan(plan);
  console.warn("[Landmarks] Lookout: Beerus x" + counts["dbe:beerus"] + ", Whis x" + counts["dbe:whis"] + " moved to Bills' planet");
}

// ---------------------------------------------------------------- Garrison
// Guards carry "dbe_garrison:<key>" and "dbe_garrison:<key>:<entry>". They are counted by tag in the whole loaded dimension
// (they chase players out of the build). While a player is within GARRISON_NEAR of a guard point (the point, not the edge of
// the build: a Battle Jacket put at 48 from the far side was already past its 64-block despawn), the entries are counted at
// most every GARRISON_CHECK_TICKS; an entry short of guards opens a batch, which puts at most GARRISON_PER_SCAN per scan.
// Only a death holds a guard back (1.7.22, item b): each kill is saved in spot.garrisonKills[entry] with its game time and
// keeps one guard of that entry away for spec.garrison.every; a guard that left without dying (despawn) comes back on the
// next check. Kills during an open batch do not make more come in it (no farm). No dbe:spawned_by: guards count for the
// active quests of their type.
const GARRISON_NEAR = 32;
const GARRISON_CHECK_TICKS = 200;
const GARRISON_PER_SCAN = 3;
const GARRISON_MAX_SCANS = 15; // a batch that cannot be completed (no standing room) closes after this many scans
const GARRISON_PAD_LIFT = 3; // garrisonPoint tries up to 3 blocks above the landmark floor
const garrisonOpen = new Map(); // key -> { scans, created, present, killed } (per entry) while a batch is open
const garrisonNextCheck = new Map(); // key -> tick before which the entries are not counted again
const pendingKills = []; // { key, i, t } from entityDie, saved in the plan by the next garrison scan
// Battle Jacket (1.7.22, Aquarela 62f01a0): its despawn by distance is the group dbe:despawn_rules, which "dbe:garrison_guard"
// takes away from a garrison guard. A jacket saved before that has no such group, so it no longer despawns by distance and the
// old guards of a 1.7.20 world (3 of them, one on top of the tower) would stay forever. settleGuard sorts every jacket that
// carries dbe_garrison:<key>:<i> when it loads, when its batch opens, and again each scan while it waits: in its entry and in
// place -> "keep" (the event above); entry gone or n: 0 (the top guard), or out of place -> "leave" (the instant despawn of the
// JSON: no death, no drop, no kill counted, no quest step), only with no player within GARRISON_LEAVE_CLEAR and no target.
// A jacket without the tag (quest, summon) is left as it is.
const GARRISON_EVENT = { "dbe:battle_jacket": { keep: "dbe:garrison_guard", leave: "dbe:despawn" } };
const GARRISON_HOME = 4; // farther than this (+ spread) from its point, across or up and down, a guard is out of place
const GARRISON_LEAVE_CLEAR = 32;
const unsettled = new Set(); // ids of guards that must leave and wait for the players to go away

function checkGarrisonSpecs() {
  for (const spec of SPECS) {
    const bad = spec.garrison && (spec.key === "martial_arts_tournament" || spec.garrison.mobs.some((m) => !GARRISON_TYPES.has(m.type)));
    if (!bad) continue;
    console.warn("[Landmarks] " + spec.key + ": garrison refused (troops only, never in the tournament)");
    delete spec.garrison;
  }
}
checkGarrisonSpecs();

function recordGarrisonDeath(entity) {
  let tags;
  try {
    tags = entity.getTags();
  } catch (e) {
    return;
  }
  for (const tag of tags) {
    const m = /^dbe_garrison:([a-z_]+):(\d+)$/.exec(tag);
    if (m) pendingKills.push({ key: m[1], i: +m[2], t: world.getAbsoluteTime() });
  }
}

/** Triggers an event of the entity JSON; false (with a warning) when it fails, e.g. a pack without the event. */
function guardEvent(entity, ev) {
  try {
    entity.triggerEvent(ev);
    return true;
  } catch (e) {
    console.warn("[Landmarks] guard event " + ev + " on " + entity.typeId + " failed: " + e);
    return false;
  }
}

/** Sorts one garrison guard (see GARRISON_EVENT). spot: the saved spot of its landmark. Returns "kept", "left", "waiting", "failed" or undefined. */
function settleGuard(entity, spotOf = savedSpot) {
  const ev = GARRISON_EVENT[entity.typeId];
  if (!ev) return undefined;
  let m;
  for (const tag of entity.getTags()) if ((m = /^dbe_garrison:([a-z_]+):(\d+)$/.exec(tag))) break;
  if (!m) return undefined;
  const spec = SPECS.find((s) => s.key === m[1]);
  const mob = spec?.garrison?.mobs[+m[2]];
  const spot = spec && spotOf(spec.key);
  let why = !mob ? "entry gone" : !mob.n ? "entry off (n: 0)" : mob.type !== entity.typeId ? "entry of another type" : undefined;
  if (!why && spot?.y !== undefined) {
    const p = { x: spot.x + mob.at[0] + 0.5, y: spot.y + mob.at[1], z: spot.z + mob.at[2] + 0.5 }, l = entity.location;
    const d = Math.hypot(l.x - p.x, l.z - p.z);
    if (d > GARRISON_HOME + (mob.spread ?? 0) || Math.abs(l.y - p.y) > GARRISON_HOME) why = "out of place (" + Math.round(d) + " blocks from its point)";
  }
  if (!why) {
    guardEvent(entity, ev.keep);
    unsettled.delete(entity.id);
    return "kept";
  }
  let target;
  try {
    target = entity.target;
  } catch (e) {
    target = undefined;
  }
  if (target || entity.dimension.getPlayers({ location: entity.location, maxDistance: GARRISON_LEAVE_CLEAR }).length) {
    unsettled.add(entity.id);
    return "waiting";
  }
  unsettled.delete(entity.id);
  if (!guardEvent(entity, ev.leave)) return "failed"; // stays, counted as present: never a second guard in its entry
  console.log("[Landmarks] " + m[1] + ": old guard " + entity.typeId + " [" + m[2] + "] left: " + why);
  return "left";
}

/** Guards that must leave and had a player near: tried again each scan. */
function settleWaiting() {
  for (const id of [...unsettled]) {
    const entity = world.getEntity(id);
    if (!entity?.isValid) unsettled.delete(id);
    else settleGuard(entity);
  }
}

/** Saves the kills of this landmark and drops those older than `every` (a time set back restarts them from now). */
function mergeKills(spot, key, now, every) {
  let changed = false;
  for (let j = 0; j < pendingKills.length; ) {
    const k = pendingKills[j];
    if (k.key !== key) {
      j++;
      continue;
    }
    pendingKills.splice(j, 1);
    spot.garrisonKills ??= {};
    (spot.garrisonKills[k.i] ??= []).push(k.t);
    changed = true;
  }
  if (!spot.garrisonKills) return changed;
  for (const i of Object.keys(spot.garrisonKills)) {
    const before = spot.garrisonKills[i];
    const kept = before.map((t) => Math.min(t, now)).filter((t) => now - t < every);
    if (kept.length !== before.length || kept.some((t, n) => t !== before[n])) changed = true;
    if (kept.length) spot.garrisonKills[i] = kept;
    else delete spot.garrisonKills[i];
  }
  if (!Object.keys(spot.garrisonKills).length) delete spot.garrisonKills;
  return changed;
}

/** Block columns under the box of a guard of `mob` standing on its point. */
function guardColumns(spot, mob) {
  const half = GARRISON_BOX[mob.type].width / 2 - 0.0001;
  const cells = (c) => {
    const out = [];
    for (let v = Math.floor(c - half); v <= Math.floor(c + half); v++) out.push(v);
    return out;
  };
  const xs = cells(spot.x + mob.at[0] + 0.5), zs = cells(spot.z + mob.at[2] + 0.5);
  return xs.flatMap((x) => zs.map((z) => ({ x, z })));
}

/**
 * Pad of spec.garrison.pad (1.7.22, item d) under the guards of each entry: the box columns of a point outside the build stand
 * on natural ground, which is seldom level for a 3x3 box. Each column is raised to the highest ground among them, and at
 * least to the landmark floor (version 2, G1 of 11/12: flat ground 4+ blocks below the floor gave "guard pad done, 0 block(s)"
 * and then "no standing room", since garrisonPoint looks at most 3 below the floor). Never cut: only air and low plants
 * (SKIRT_SOFT) above natural ground (SKIRT_GROUND) are filled, up to pad.depth blocks per column. An entry over water, leaves,
 * a build, a drop deeper than pad.depth or ground more than GARRISON_PAD_LIFT above the floor is left as it is, and the log
 * says why. Done once per version (spot.garrisonPad). Returns true when done, false to try again later (a player stands on it
 * or a column is not readable).
 */
function padGarrison(dim, spec, spot) {
  const pad = spec.garrison.pad;
  const players = dim.getPlayers().map((p) => p.location);
  const plans = [];
  const skipped = [];
  for (const [i, mob] of spec.garrison.mobs.entries()) {
    if (!mob.n) continue;
    const level = spot.y + mob.at[1] - 1; // the floor the guard stands on
    const columns = guardColumns(spot, mob);
    if (players.some((p) => columns.some((c) => p.x > c.x - 1 && p.x < c.x + 2 && p.z > c.z - 1 && p.z < c.z + 2 && p.y > level - pad.depth - 1 && p.y < level + GARRISON_PAD_LIFT + 3))) return false;
    let why;
    for (const c of columns) {
      for (let y = level + GARRISON_PAD_LIFT + 1; y >= level - pad.depth; y--) {
        let block;
        try {
          block = dim.getBlock({ x: c.x, y, z: c.z });
        } catch (e) {
          block = undefined;
        }
        if (!block) return false;
        if (block.isAir || SKIRT_SOFT.test(block.typeId)) continue;
        if (block.isLiquid || !SKIRT_GROUND.test(block.typeId)) why = block.typeId + " at " + c.x + "," + y + "," + c.z;
        else c.ground = y;
        break;
      }
      if (!why && c.ground > level + GARRISON_PAD_LIFT) why = "ground more than " + GARRISON_PAD_LIFT + " above the floor (y " + level + ") at " + c.x + "," + c.z + ", never cut";
      if (why) break;
      if (c.ground === undefined) {
        why = "ground deeper than " + pad.depth + " under " + c.x + "," + c.z;
        break;
      }
    }
    if (why) skipped.push("[" + i + "] " + why);
    else plans.push({ columns, top: Math.max(level, ...columns.map((c) => c.ground)) });
  }
  let blocks = 0;
  for (const { columns, top } of plans) {
    for (const c of columns) {
      for (let y = c.ground + 1; y <= top; y++) {
        dim.getBlock({ x: c.x, y, z: c.z })?.setType(y === top ? pad.top : pad.fill);
        blocks++;
      }
    }
  }
  spot.garrisonPad = pad.version;
  console.log("[Landmarks] " + spec.key + ": guard pad done, " + blocks + " block(s)" + (skipped.length ? "; left as is: " + skipped.join("; ") : ""));
  return true;
}

/** Why a guard of `mob` has no standing room, for the log: the first block under its point, against the floor it should stand on. */
function standingWhy(dim, spot, mob) {
  const x = spot.x + mob.at[0], z = spot.z + mob.at[2], floor = spot.y + mob.at[1] - 1;
  try {
    for (let y = floor + GARRISON_PAD_LIFT + 3; y >= floor - 12; y--) {
      const block = dim.getBlock({ x, y, z });
      if (!block) return "not loaded";
      if (block.isAir || SKIRT_SOFT.test(block.typeId)) continue;
      return block.typeId + " at y " + y + " under " + x + "," + z + " (guard floor y " + floor + ", accepted " + (floor - GARRISON_PAD_LIFT) + ".." + (floor + GARRISON_PAD_LIFT) + ")";
    }
    return "nothing solid down to y " + (floor - 12) + " under " + x + "," + z;
  } catch (e) {
    return "not readable";
  }
}

function garrisonPoint(dim, spot, mob) {
  const spread = mob.spread ?? 0;
  for (let attempt = 0; attempt < 6; attempt++) {
    const ox = attempt && spread ? Math.round((Math.random() * 2 - 1) * spread) : 0;
    const oz = attempt && spread ? Math.round((Math.random() * 2 - 1) * spread) : 0;
    const base = { x: spot.x + mob.at[0] + ox + 0.5, y: spot.y + mob.at[1], z: spot.z + mob.at[2] + oz + 0.5 };
    // -2 and -3: a point outside the footprint stands on the terrain, which can be a little below the landmark floor
    for (const dy of [0, 1, -1, 2, -2, 3, -3]) {
      const p = { ...base, y: base.y + dy };
      if (isSafeStanding(dim, p, GARRISON_BOX[mob.type])) return p;
    }
    if (!spread) break;
  }
  return undefined;
}

function garrisons(plan, frozen = false) {
  for (const spec of SPECS) {
    try {
      garrisonOf(plan, spec, frozen);
    } catch (e) {
      console.warn("[Landmarks] " + spec.key + " garrison: " + e); // one spec never stops the others
    }
  }
}

/** frozen: the plan is not written (a draw or placement holds it); kills not saved yet still count, the pad waits. */
function garrisonOf(plan, spec, frozen = false) {
  if (!spec.garrison || !enabled(spec)) return;
  const spot = plan.spots[spec.key];
  if (!spot?.placed || spot.y === undefined) return;
  const key = spec.key;
  const now = world.getAbsoluteTime();
  let dirty = frozen ? false : mergeKills(spot, key, now, spec.garrison.every);
  try {
    const dim = dimensionOf(spec);
    const points = spec.garrison.mobs.filter((m) => m.n > 0).map((m) => ({ x: spot.x + m.at[0] + 0.5, z: spot.z + m.at[2] + 0.5 }));
    const near = dim.getPlayers().some((p) => points.some((q) => Math.hypot(p.location.x - q.x, p.location.z - q.z) <= GARRISON_NEAR));
    if (!near || !areaReady(dim, { x: spot.x, y: spot.y, z: spot.z }, { x: spot.x + spec.size.x - 1, y: spot.y, z: spot.z + spec.size.z - 1 })) return;
    if (!frozen && spec.garrison.pad && spot.garrisonPad !== spec.garrison.pad.version && padGarrison(dim, spec, spot)) dirty = true;
    let batch = garrisonOpen.get(key);
    if (!batch) {
      if (system.currentTick < (garrisonNextCheck.get(key) ?? 0)) return;
      garrisonNextCheck.set(key, system.currentTick + GARRISON_CHECK_TICKS);
      // presences and kills are counted once, when the batch opens; after that only the creations of this batch count
      const left = new Set();
      for (const entity of dim.getEntities({ tags: ["dbe_garrison:" + key] }))
        if (GARRISON_EVENT[entity.typeId] && settleGuard(entity, () => spot) === "left") left.add(entity.id);
      const present = spec.garrison.mobs.map((mob, i) => dim.getEntities({ type: mob.type, tags: ["dbe_garrison:" + key + ":" + i] }).filter((e) => !left.has(e.id)).length);
      const pending = (i) => (frozen ? pendingKills.filter((k) => k.key === key && k.i === i && now - Math.min(k.t, now) < spec.garrison.every).length : 0);
      const saved = (i) => (spot.garrisonKills?.[i] ?? []).filter((t) => now - Math.min(t, now) < spec.garrison.every).length;
      const killed = spec.garrison.mobs.map((mob, i) => saved(i) + pending(i));
      if (spec.garrison.mobs.every((mob, i) => mob.n - present[i] - killed[i] <= 0)) return;
      batch = { scans: 0, created: spec.garrison.mobs.map(() => 0), present, killed };
      garrisonOpen.set(key, batch);
    }
    const scans = ++batch.scans;
    let budget = GARRISON_PER_SCAN, missing = 0;
    const why = [];
    spec.garrison.mobs.forEach((mob, i) => {
      const tag = "dbe_garrison:" + key + ":" + i;
      let need = mob.n - batch.present[i] - batch.killed[i] - batch.created[i];
      while (need > 0 && budget > 0) {
        const at = garrisonPoint(dim, spot, mob);
        if (!at) break;
        budget--;
        try {
          const entity = dim.spawnEntity(mob.type, at);
          entity.addTag("dbe_garrison:" + key);
          entity.addTag(tag);
          batch.created[i]++; // counted before the event: an event that fails never makes a second guard
          need--;
          const keep = GARRISON_EVENT[mob.type]?.keep;
          if (keep) {
            // no despawn by distance; again on the next tick, in case minecraft:entity_spawned runs after it and adds the
            // group back (spawnEntity with "<event>" would skip entity_spawned: no walking, no attack). Each check of the
            // batch triggers it again on every guard found (settleGuard).
            guardEvent(entity, keep);
            system.run(() => {
              try {
                if (entity.isValid) entity.triggerEvent(keep);
              } catch (e) {
                /* gone */
              }
            });
          }
        } catch (e) {
          console.warn("[Landmarks] " + key + ": guard " + mob.type + " not spawned: " + e); // one failure never stops the others
          break;
        }
      }
      missing += Math.max(0, need);
      if (need > 0 && budget > 0) why.push("[" + i + "] " + standingWhy(dim, spot, mob)); // no point found, not just out of budget
    });
    if (missing && scans < GARRISON_MAX_SCANS) return;
    // one line per closed batch, so a test can tell the guards came: there (present + created) of the total
    const total = spec.garrison.mobs.reduce((a, m) => a + m.n, 0);
    const there = spec.garrison.mobs.reduce((a, m, i) => a + Math.min(m.n, batch.present[i] + batch.created[i]), 0);
    const created = batch.created.reduce((a, b) => a + b, 0);
    const killed = spec.garrison.mobs.reduce((a, m, i) => a + Math.min(m.n, batch.killed[i]), 0);
    const line = "[Landmarks] " + key + ": garrison: " + there + "/" + total + " (" + created + " new)" + (killed ? ", " + killed + " killed (back " + Math.round(spec.garrison.every / 1200) + " min after the kill)" : "") + (missing ? ", " + missing + " missing (no standing room" + (why.length ? ": " + why.join("; ") : "") + ")" : "");
    if (missing) console.warn(line);
    else console.log(line);
    garrisonOpen.delete(key);
    if (!frozen) {
      spot.garrisonAt = now;
      dirty = true;
    }
  } finally {
    if (dirty && !frozen) savePlan(plan);
  }
}

function scan() {
  // Guards go on while a draw or a placement runs (busy, ~1-2 min of biome searches): they do not wait for it. The plan is
  // then read only (frozen): the busy job saves its own copy of the plan later, so a garrison save now would be lost.
  const plan = loadPlan();
  try {
    garrisons(plan, busy);
    settleWaiting();
  } catch (e) {
    console.warn("[Landmarks] garrison: " + e);
  }
  if (busy) return;
  try {
    if (!calibration.runs && !borderCalibrated) {
      calibrateFromBorder(plan); // sets busy at once when it has a border spot to calibrate from
      if (busy) return;
    }
    dropBorderSpots(plan);
  } catch (e) {
    console.warn("[Landmarks] border spots: " + e);
  }
  try {
    moveLookoutResidents(plan);
  } catch (e) {
    console.warn("[Landmarks] Lookout move: " + e);
  }

  // Spots with a player near. Those already checked (level known, or a follow-up) go first: one landmark still looking for
  // ground (nearby draws, one per scan) never holds back one that only has to be written.
  const ready = [], unchecked = [];
  for (const spec of SPECS) {
    if (!enabled(spec)) continue;
    const spot = plan.spots[spec.key];
    if (!spot || spot.none) continue;
    const followUp = spot.placed && spec.followUp?.pending(spot);
    if (spot.placed ? !followUp : (spot.tries ?? 0) >= MAX_TRIES) continue;
    const dim = dimensionOf(spec);
    const margin = spec.dim === "overworld" ? OVERWORLD_MARGIN : PLACE_MARGIN;
    const near = dim.getPlayers().some((p) => {
      const dx = Math.max(spot.x - p.location.x, 0, p.location.x - (spot.x + spec.size.x));
      const dz = Math.max(spot.z - p.location.z, 0, p.location.z - (spot.z + spec.size.z));
      return Math.hypot(dx, dz) < margin;
    });
    if (near) (followUp || spot.y !== undefined ? ready : unchecked).push({ spec, spot, dim, followUp });
  }
  const job = ready[0];
  if (job) {
    if (job.followUp) finishFollowUp(job.dim, job.spec, job.spot, plan);
    else placeLandmark(job.dim, job.spec, job.spot, plan);
    return;
  }

  // A spot with a player near is checked before any draw (1.7.22, 11/12: the draws of the landmarks without a spot, ~1 min of
  // biome searches each, came first, and the Capsule was never checked while the player waited on it).
  const check = unchecked[0];
  if (check) {
    placeLandmark(check.dim, check.spec, check.spot, plan);
    return;
  }

  // one draw at a time, its biome searches spread over ticks; a landmark still without a spot (no usable draw yet) waits
  // (searchCooldown) and does not hold back the others
  const missing = SPECS.filter((s) => enabled(s) && !plan.spots[s.key] && !(system.currentTick < (drawAfter.get(s.key) ?? 0)));
  if (missing.length) drawMissing(missing[drawTurn++ % missing.length], plan);
}

/**
 * Every landmark used in this world, for the Star Navigator list (world_structures.js): key, dimension key ("overworld",
 * "frieza", "namek"), center x/z when a spot exists, y once known, and state: "placed", "planned" (drawn, not built yet),
 * "none" (no usable spot) or "unplanned" (not drawn yet).
 */
export function landmarkSummary() {
  const plan = loadPlan();
  return SPECS.filter(enabled).map((spec) => {
    const s = plan.spots[spec.key];
    const c = s && !s.none ? centerOf(spec, s) : undefined;
    return {
      key: spec.key,
      dim: spec.dim,
      x: c ? Math.round(c.x) : undefined,
      z: c ? Math.round(c.z) : undefined,
      y: s?.y,
      state: !s ? "unplanned" : s.none ? "none" : s.placed ? "placed" : "planned",
    };
  });
}

// The chat drops a "%" and the character after it ("77% of" read "77 of", test of 11/12): dbe:landmarks writes "pct".
const chatText = (text) => text.replace(/%/g, " pct");

function report(player) {
  const plan = loadPlan();
  const say = (text) => player.sendMessage(chatText(text));
  if (biomeCost.calls) say("§7[Landmarks] biome searches this session: " + biomeCost.calls + ", average " + (biomeCost.total / biomeCost.calls).toFixed(1) + " ms, max " + biomeCost.max + " ms; probes: bounded " + probeStats.boundedHits + "/" + probeStats.bounded + " in, open " + probeStats.openHits + "/" + probeStats.open + " in" + (probeBounded ? "" : " (open search only)") +
    "; calibration " + calibration.runs + "/" + CALIBRATE_RUNS + ", probe tolerance " + probeTol() + (seedSearchUsable() ? "" : " §c(seed search not usable here: spots come from the biome border)§7"));
  say("§e[Landmarks] spots:");
  for (const spec of SPECS) {
    const s = plan.spots[spec.key];
    let state;
    if (!enabled(spec)) state = "§7not used in this world";
    else if (!s) {
      const searching = plan.searching?.[spec.key], next = drawAfter.get(spec.key);
      state = (searching ? "§6still searching: " + searching.last + " in " + searching.draws + " draw(s)" + (next > system.currentTick ? ", next in " + Math.ceil((next - system.currentTick) / 20) + " s" : ", drawing again") : "§7not planned yet") +
        (plan.rejects?.[spec.key] ? " §7(rejected " + plan.rejects[spec.key] + "x; last: " + (plan.lastRejects?.[spec.key] ?? "?") + (plan.redrawNear?.[spec.key] ? "; next draw near X " + plan.redrawNear[spec.key].x + " Z " + plan.redrawNear[spec.key].z + (plan.redrawNear[spec.key].n ? " (" + plan.redrawNear[spec.key].n + "/" + REDRAW_NEAR_TRIES + " near draws found nothing)" : "") : "") + ")" : "");
    }
    else if (s.none) state = "§cno usable spot found";
    else if (s.placed) state = "§aplaced";
    else if ((s.tries ?? 0) >= MAX_TRIES) state = "§cgave up: " + s.lastError;
    else if (checking?.key === spec.key && s.y === undefined) state = "§echecking the ground now §7(" + Math.round((system.currentTick - checking.since) / 20) + " s)" + (s.nearby ? " §7(nearby draws " + s.nearby.k + "/" + NEARBY_TRIES + ")" : "");
    else if (checking?.key === spec.key) state = "§ebuilding now §7(" + (s.done ?? 0) + "/" + spec.pieces.length + " pieces)";
    else state = "§6waiting for a player nearby" + (s.waits ? " §7(ground not readable " + s.waits + "x)" : "") + (s.nearby ? " §7(nearby draws " + s.nearby.k + "/" + NEARBY_TRIES + ")" : "");
    // the center of the footprint: walking to the corner put the build behind the player
    const c = s && !s.none ? centerOf(spec, s) : undefined;
    const where = c ? " §fX: " + Math.round(c.x) + " Z: " + Math.round(c.z) + (s.y !== undefined ? " Y: " + s.y : "") + (s.edge && !s.placed ? " §7(biome border)" : "") + (s.biome !== undefined && !s.placed ? " §7(biome " + s.biome + "% of the probes)" : "") : "";
    const rejected = s?.rejects ? " §7(rejected " + s.rejects + "x; last: " + (s.lastReject ?? "?") + ")" : "";
    say(" §b" + spec.key + " §7(" + spec.dim + ")" + where + " " + state + rejected);
  }
}

/** Operator unlock of a spot that gave up. A new spot is drawn on the next scan if none was found. */
function retry(player, key) {
  if (player && !(player.commandPermissionLevel >= 1)) return;
  if (busy) return player?.sendMessage("§e[Landmarks] busy drawing or placing a landmark; try again in a few seconds.");
  const plan = loadPlan();
  const spot = plan.spots[key];
  if (!SPECS.some((s) => s.key === key) || !spot || spot.placed) return player?.sendMessage("§c[Landmarks] nothing to retry: " + key);
  if (spot.none) {
    delete plan.spots[key];
    delete plan.rejects?.[key]; // otherwise the next reject is already past MAX_REJECTS
  } else spot.tries = 0;
  drawAfter.delete(key);
  savePlan(plan);
  player?.sendMessage("§a[Landmarks] " + key + " unlocked.");
}

world.afterEvents.worldLoad.subscribe(() => {
  const site = loadPlan().spots.martial_arts_tournament;
  if (site?.placed && martialArtsMode() === "relative") applyMartialSite(site);

  // O3-8: relógio único (core/scheduler.js), fase 27 (não cai no mesmo tick que world_structures, também de 40)
  every(SCAN_TICKS, "landmarks.scan", () => {
    try {
      scan();
    } catch (e) {
      console.warn("[Landmarks] scan error: " + e);
    }
  }, { phase: 27 });

  // kills of garrison guards: only a death holds a guard back (garrisonOf)
  world.afterEvents.entityDie.subscribe(({ deadEntity }) => recordGarrisonDeath(deadEntity), { entityTypes: [...GARRISON_TYPES] });
  // guards saved before 1.7.22 (and guards out of place) are sorted when they load (settleGuard)
  world.afterEvents.entityLoad.subscribe(({ entity }) => {
    try {
      if (GARRISON_EVENT[entity.typeId]) settleGuard(entity);
    } catch (e) {
      console.warn("[Landmarks] guard on load: " + e);
    }
  });

  system.afterEvents.scriptEventReceive.subscribe((ev) => {
    const src = ev.sourceEntity;
    if (!src || src.typeId !== "minecraft:player") return;
    if (ev.id === "dbe:landmarks") report(src);
    else if (ev.id === "dbe:landmarks_retry") retry(src, ev.message.trim());
  });
});
