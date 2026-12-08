/**
 * Fixed builds in their own void dimension with the look of the Orbital Station (biome dbe:space).
 * Travel follows the Universe 6 arena: use the item to go, use it again inside to return to the exact spot you left from.
 * Whoever is inside without the item leaves by holding sneak for 5 seconds, so losing it never traps anyone.
 *
 * A build is a list of .mcstructure pieces at fixed coordinates. The pieces around the arrival point are placed before the
 * player travels; the rest are placed as a player comes near. A piece that fails is tried again with a growing delay and
 * never given up on, so a failure does not become a permanent hole. Placed pieces are saved in stateProp.
 */
import { acquireLoadedArea, releaseLoadedArea, safeTeleport, travelOrigin, safeReturnToEarth, reportTravelFailure, physicalDestinationId } from "./travel_safety.js";
import * as mc from "@minecraft/server";
import { isSpaceDimension } from "./space_planets.js";
import { every } from "./core/scheduler.js";

const { world, system } = mc;

const NAMEK_ORIGIN_PROP = "dbe:namek_origin"; // "where you left Earth from", kept by the space system
const LOAD_TICKS = 10;
const MAX_RETRY_TICKS = 2400;
const EXIT_HOLD_TICKS = 100; // hold sneak this long, without the item, to leave
const HINT_TICKS = 200;
// O3-10: fase de cada arena no relógio único (core/scheduler.js), para as duas não caírem no mesmo tick
const CLOCK_PHASE = { "dbe:bills_planet": 6, "dbe:tournament_of_power": 8 };

const distXZ = (x, z, p) => Math.hypot(Math.max(p.x - x, 0, x - (p.x + p.sx)), Math.max(p.z - z, 0, z - (p.z + p.sz)));

/**
 * label (logs; the player sees nameKey, a .lang key), nameKey, dimId, item, events { go, back, rebuild? }, spawn, rotation?, fogTag, fogId? (default dbe:fog_space), originProp, stateProp, fallY,
 * pieces [{ id, x, y, z, sx, sy, sz, afterMigration?, retired? }] (afterMigration: placed only once the migration is done and every
 *   other piece is placed, so a build added on top never goes down before what it covers; retired: never placed again and
 *   left out of the migration, but kept in the list, because the index of a piece is what dbe:<stateProp> saves),
 *   arrivalRadius, loadRadius, arrivalClear? { height }, arrivalFloor?, protectBlocks?, removeMobs?
 * rebuildWarning?: what the rebuild command says before asking for confirmation.
 * migration? { prop, version, piece: function* (dim, piece) }: pieces already placed when the files changed are updated in
 *   the world, one per turn, while a player is in the dimension; prop = version once all are done (a world with nothing
 *   placed yet gets it at once). A closed world starts the remaining ones again on the next load (the step must be idempotent).
 */
export function createSpaceArena(cfg) {
  const FOG_PUSH = "fog @s push " + (cfg.fogId || "dbe:fog_space") + " " + cfg.fogTag;
  const FOG_POP = "fog @s remove " + cfg.fogTag;
  const travelling = new Set();
  const inside = new Map();
  const lastUse = new Map();
  const lastFall = new Map();
  const retry = new Map(); // piece index -> { fails, at }
  const holdStart = new Map();
  const lastHint = new Map();
  let placed = null;
  let placing = false;

  function loadPlaced() {
    if (placed) return placed;
    try {
      const raw = world.getDynamicProperty(cfg.stateProp);
      placed = new Set(typeof raw === "string" ? JSON.parse(raw) : []);
    } catch (e) {
      console.warn("[" + cfg.label + "] saved pieces unreadable, placing them again: " + e);
      placed = new Set();
    }
    return placed;
  }

  const savePlaced = () => world.setDynamicProperty(cfg.stateProp, JSON.stringify([...placed]));

  /** Every piece in use is placed (a retired one does not count, placed or not). */
  const allPlaced = () => cfg.pieces.every((p, i) => p.retired || loadPlaced().has(i));

  /** A retired piece waits for ever; one marked afterMigration waits for the migration and for all the pieces without the mark. */
  function waiting(index) {
    if (cfg.pieces[index].retired) return true;
    if (!cfg.pieces[index].afterMigration) return false;
    if (cfg.migration && (migrating || world.getDynamicProperty(cfg.migration.prop) !== cfg.migration.version)) return true;
    return cfg.pieces.some((p, i) => !p.afterMigration && !p.retired && !loadPlaced().has(i));
  }

  async function placePiece(dim, index) {
    const p = cfg.pieces[index];
    const area = await acquireLoadedArea(dim, { x: p.x, y: p.y, z: p.z }, { x: p.x + p.sx - 1, y: p.y, z: p.z + p.sz - 1 }, cfg.label + " " + p.id);
    try {
      world.structureManager.place(p.id, dim, { x: p.x, y: p.y, z: p.z });
      loadPlaced().add(index);
      savePlaced();
      retry.delete(index);
    } finally {
      releaseLoadedArea(area);
    }
  }

  /** Pieces around the arrival point, before the player travels. A failure cancels the trip and the player stays. */
  async function ensureArrival(dim) {
    const pending = cfg.pieces.map((p, i) => i).filter((i) => !loadPlaced().has(i) && distXZ(cfg.spawn.x, cfg.spawn.z, cfg.pieces[i]) <= cfg.arrivalRadius);
    while (placing) await new Promise((resolve) => system.runTimeout(resolve, 5));
    placing = true;
    try {
      for (const i of pending) {
        if (!loadPlaced().has(i) && !waiting(i)) await placePiece(dim, i);
        await new Promise((resolve) => system.runTimeout(resolve, 2));
      }
    } finally {
      placing = false;
    }
  }

  /**
   * Keeps the arrival usable: the column the player arrives in is emptied, whatever stands there (a block a player
   * placed, or one the game may count as solid), and the floor under it is put back if it is gone.
   */
  async function clearArrival(dim) {
    if (!cfg.arrivalClear && !cfg.arrivalFloor) return;
    const x = Math.floor(cfg.spawn.x), y = Math.floor(cfg.spawn.y), z = Math.floor(cfg.spawn.z);
    const area = await acquireLoadedArea(dim, { x, y, z }, { x, y, z }, cfg.label + " arrival");
    try {
      for (let dy = 0; dy < (cfg.arrivalClear?.height ?? 0); dy++) {
        const block = dim.getBlock({ x, y: y + dy, z });
        if (block && !block.isAir) block.setType("minecraft:air");
      }
      if (cfg.arrivalFloor) {
        const floor = dim.getBlock({ x, y: y - 1, z });
        if (floor && floor.typeId !== cfg.arrivalFloor) floor.setType(cfg.arrivalFloor);
      }
    } finally {
      releaseLoadedArea(area);
    }
  }

  function rememberOrigin(player) {
    if (player.dimension.id === cfg.dimId) return;
    if (isSpaceDimension(player.dimension.id) || player.dimension.id === "dbe:namek" || player.dimension.id === "dbe:kai") {
      // arriving from space or another planet: the way home is the space system's saved Earth spot
      player.setDynamicProperty(cfg.originProp, undefined);
      return;
    }
    const { x, y, z } = player.location;
    const r = player.getRotation();
    player.setDynamicProperty(cfg.originProp, JSON.stringify({ d: player.dimension.id, x, y, z, rx: r.x, ry: r.y }));
  }

  async function sendToArena(player) {
    if (travelling.has(player.id)) return;
    travelling.add(player.id);
    let phase = "lookup";
    try {
      const dim = world.getDimension(cfg.dimId);
      phase = "generation";
      const origin = travelOrigin(player);
      rememberOrigin(player);
      player.sendMessage({ translate: "dbe.arena.travel", with: { rawtext: [cfg.nameKey ? { translate: cfg.nameKey } : { text: cfg.label }] } });
      await ensureArrival(dim);
      await clearArrival(dim);
      phase = "teleport";
      await safeTeleport(player, cfg.spawn, { origin, requireGround: true, dimension: dim, rotation: cfg.rotation ?? { x: 0, y: 0 }, maxDrift: Infinity, label: cfg.label });
    } catch (e) {
      reportTravelFailure(player, cfg.label, e, cfg.dimId, phase);
    } finally {
      travelling.delete(player.id);
    }
  }

  async function sendHome(player) {
    if (travelling.has(player.id)) return;
    travelling.add(player.id);
    let destinationId = "minecraft:overworld", phase = "origin";
    try {
      const raw = player.getDynamicProperty(cfg.originProp);
      let saved;
      try { saved = typeof raw === "string" ? JSON.parse(raw) : undefined; } catch {}
      let home = false;
      if (saved && [saved.x, saved.y, saved.z].every(Number.isFinite) && typeof saved.d === "string" && saved.d !== "minecraft:overworld") {
        destinationId = physicalDestinationId(saved.d);
        try {
          phase = "lookup";
          const dimension = world.getDimension(destinationId);
          phase = "teleport";
          await safeTeleport(player, { x: saved.x, y: saved.y, z: saved.z }, {
            dimension, requireGround: true,
            rotation: Number.isFinite(saved.rx) && Number.isFinite(saved.ry) ? { x: saved.rx, y: saved.ry } : undefined,
            label: cfg.label + " saved return",
          });
          home = true;
        } catch (error) {
          // The player has not moved: the saved spot is unusable, so go to Earth instead of staying stuck here.
          if (error?.afterTeleport || ["interrupted", "transaction", "teleport"].includes(error?.stage)) throw error;
          console.warn("[" + cfg.label + "] saved return failed, going to Earth: " + error);
          destinationId = "minecraft:overworld";
          saved = undefined;
        }
      }
      if (!home) {
        if (!saved || saved.d !== "minecraft:overworld") {
          try { saved = JSON.parse(player.getDynamicProperty(NAMEK_ORIGIN_PROP)); } catch {}
        }
        phase = "teleport";
        await safeReturnToEarth(player, { savedOrigin: saved, label: cfg.label + " return to Earth" });
      }
      if (raw !== undefined) player.setDynamicProperty(cfg.originProp, undefined);
      player.sendMessage({ translate: "dbe.arena.left", with: { rawtext: [cfg.nameKey ? { translate: cfg.nameKey } : { text: cfg.label }] } });
    } catch (error) {
      reportTravelFailure(player, cfg.label + " return", error, destinationId, phase);
    } finally {
      travelling.delete(player.id);
    }
  }

  function hasKey(player) {
    try {
      const container = player.getComponent("minecraft:inventory")?.container;
      for (let slot = 0; slot < (container?.size ?? 0); slot++) if (container.getItem(slot)?.typeId === cfg.item) return true;
    } catch (e) {
      /* unreadable inventory: treated as no item, so the way out stays open */
    }
    return false;
  }

  /** The way out without the item: hold sneak. A player who carries the item is never sent away by sneaking. */
  function exitWithoutKey(player) {
    if (!player.isSneaking) {
      holdStart.delete(player.id);
      if (system.currentTick - (lastHint.get(player.id) ?? -HINT_TICKS) >= HINT_TICKS && !hasKey(player)) {
        lastHint.set(player.id, system.currentTick);
        try { player.onScreenDisplay.setActionBar({ translate: "dbe.arena.no_invitation" }); } catch (e) { /* ignore */ }
      }
      return;
    }
    if (hasKey(player)) {
      holdStart.delete(player.id);
      return;
    }
    if (!holdStart.has(player.id)) holdStart.set(player.id, system.currentTick);
    if (system.currentTick - holdStart.get(player.id) >= EXIT_HOLD_TICKS) {
      holdStart.delete(player.id);
      sendHome(player);
    }
  }

  function scanPlayers() {
    for (const p of world.getPlayers()) {
      const now = p.dimension.id === cfg.dimId;
      if (now !== (inside.get(p.id) || false)) {
        inside.set(p.id, now);
        try { p.runCommand(now ? FOG_PUSH : FOG_POP); } catch (e) { /* ignore */ }
      }
      if (now && !travelling.has(p.id)) exitWithoutKey(p);
      if (now && p.location.y < cfg.fallY && !travelling.has(p.id) && system.currentTick - (lastFall.get(p.id) ?? -1000) > 40) {
        lastFall.set(p.id, system.currentTick);
        try {
          p.teleport(cfg.spawn, { rotation: cfg.rotation ?? { x: 0, y: 0 } });
          p.sendMessage({ translate: "dbe.arena.fell" });
        } catch (e) { /* ignore */ }
      }
    }
  }

  // ---- migration of pieces placed before the files changed
  let migrating = null; // Set of piece indices still to update, or null
  let migrateTurn = false;

  function startMigration() {
    if (!cfg.migration) return;
    if (world.getDynamicProperty(cfg.migration.prop) === cfg.migration.version) return;
    const todo = [...loadPlaced()].filter((i) => cfg.pieces[i] && !cfg.pieces[i].retired);
    if (!todo.length) {
      world.setDynamicProperty(cfg.migration.prop, cfg.migration.version);
      return;
    }
    migrating = new Set(todo);
    console.warn("[" + cfg.label + "] updating " + migrating.size + " placed piece(s) to version " + cfg.migration.version);
  }

  const runJobAsync = (gen) => new Promise((resolve, reject) => {
    system.runJob((function* () {
      try {
        yield* gen;
        resolve();
      } catch (e) {
        reject(e);
      }
    })());
  });

  async function migratePiece(dim, index) {
    const p = cfg.pieces[index];
    const area = await acquireLoadedArea(dim, { x: p.x, y: p.y, z: p.z }, { x: p.x + p.sx - 1, y: p.y, z: p.z + p.sz - 1 }, cfg.label + " update " + p.id);
    try {
      await runJobAsync(cfg.migration.piece(dim, p));
    } finally {
      releaseLoadedArea(area);
    }
    migrating.delete(index);
    retry.delete("m" + index);
    if (!migrating.size) {
      migrating = null;
      world.setDynamicProperty(cfg.migration.prop, cfg.migration.version);
      console.warn("[" + cfg.label + "] placed pieces updated to version " + cfg.migration.version);
    }
  }

  /** One piece per turn, the closest to a player; failures wait like placements. */
  function migrateNearby(dim, players) {
    let best = -1, bestDistance = Infinity;
    for (const i of migrating) {
      if ((retry.get("m" + i)?.at ?? 0) > system.currentTick) continue;
      for (const p of players) {
        const d = distXZ(p.location.x, p.location.z, cfg.pieces[i]);
        if (d < bestDistance) { best = i; bestDistance = d; }
      }
    }
    if (best < 0) return false;
    placing = true;
    migratePiece(dim, best).catch((e) => {
      const fails = (retry.get("m" + best)?.fails ?? 0) + 1;
      retry.set("m" + best, { fails, at: system.currentTick + Math.min(MAX_RETRY_TICKS, 20 * 2 ** fails) });
      if (fails === 1 || fails % 10 === 0) console.warn("[" + cfg.label + "] update of " + cfg.pieces[best].id + " failed " + fails + " time(s): " + e);
    }).finally(() => { placing = false; });
    return true;
  }

  /** At most one piece per cycle: the unplaced one closest to a player (taking turns with the migration, if any). */
  function loadNearby() {
    if (placing) return;
    if (migrating) {
      const dim = world.getDimension(cfg.dimId);
      const players = dim.getPlayers();
      if (!players.length) return;
      migrateTurn = !migrateTurn;
      if ((migrateTurn || allPlaced()) && migrateNearby(dim, players)) return;
    }
    if (allPlaced()) return;
    const dim = world.getDimension(cfg.dimId);
    const players = dim.getPlayers();
    if (!players.length) return;
    let best = -1, bestDistance = Infinity;
    cfg.pieces.forEach((piece, i) => {
      if (placed.has(i) || (retry.get(i)?.at ?? 0) > system.currentTick || waiting(i)) return;
      for (const p of players) {
        const d = distXZ(p.location.x, p.location.z, piece);
        if (d <= cfg.loadRadius && d < bestDistance) { best = i; bestDistance = d; }
      }
    });
    if (best < 0) return;
    placing = true;
    placePiece(dim, best).catch((e) => {
      const fails = (retry.get(best)?.fails ?? 0) + 1;
      retry.set(best, { fails, at: system.currentTick + Math.min(MAX_RETRY_TICKS, 20 * 2 ** fails) });
      if (fails === 1 || fails % 10 === 0) console.warn("[" + cfg.label + "] piece " + cfg.pieces[best].id + " failed " + fails + " time(s): " + e);
    }).finally(() => { placing = false; });
  }

  const REBUILD_CONFIRM_TICKS = 200;
  const rebuildAsked = new Map(); // player id -> tick of the first call

  /** Operators only, and only when the command is repeated within 10 s: the first call just says what will happen. */
  async function rebuild(player) {
    if (!(player.commandPermissionLevel >= 1)) return;
    if (placing) return player.sendMessage("§e[" + cfg.label + "] busy placing a piece; try again in a few seconds.");
    const asked = rebuildAsked.get(player.id);
    if (asked === undefined || system.currentTick - asked > REBUILD_CONFIRM_TICKS) {
      rebuildAsked.set(player.id, system.currentTick);
      const warning = (cfg.rebuildWarning ?? "the build's blocks are placed again: whatever players broke or changed in it goes back to the original.") +
        " Everyone in this dimension is first moved to the arrival point.";
      return player.sendMessage("§e[" + cfg.label + "] " + warning + " §fRun the same command again within 10 s to confirm.");
    }
    rebuildAsked.delete(player.id);
    // the migration queue, if any, stays: the pieces are placed again and the queue still clears what the new files skip
    player.sendMessage("§a[" + cfg.label + "] placing the build again.");
    // nobody inside a piece while it is placed again (suffocating) or over a gap (falling): all to the arrival point first,
    // after the arrival column is emptied and its floor put back (a player may have built or dug there)
    const dim = world.getDimension(cfg.dimId);
    try {
      await clearArrival(dim);
    } catch (e) {
      console.warn("[" + cfg.label + "] rebuild: arrival not cleared: " + e);
    }
    for (const p of dim.getPlayers()) {
      try {
        p.teleport(cfg.spawn, { rotation: cfg.rotation ?? { x: 0, y: 0 } });
        if (p.id !== player.id) p.sendMessage({ translate: "dbe.arena.rebuild_moved", with: { rawtext: [cfg.nameKey ? { translate: cfg.nameKey } : { text: cfg.label }] } });
      } catch (e) {
        console.warn("[" + cfg.label + "] rebuild: could not move " + p.name + ": " + e);
      }
    }
    loadPlaced().clear();
    savePlaced();
    retry.clear();
    sendToArena(player);
  }

  try {
    world.afterEvents.worldLoad.subscribe(() => {
      try {
        startMigration();
      } catch (e) {
        console.warn("[" + cfg.label + "] update check failed: " + e);
      }
      every(LOAD_TICKS, "arena " + cfg.dimId, () => {
        try {
          scanPlayers();
          loadNearby();
        } catch (e) {
          console.warn("[" + cfg.label + "] scan error: " + e);
        }
      }, { phase: CLOCK_PHASE[cfg.dimId] ?? 6 });

      world.afterEvents.itemUse.subscribe(({ source, itemStack }) => {
        if (!itemStack || itemStack.typeId !== cfg.item) return;
        if (system.currentTick - (lastUse.get(source.id) ?? -1000) < 100) return;
        lastUse.set(source.id, system.currentTick);
        if (source.dimension.id === cfg.dimId) sendHome(source);
        else sendToArena(source);
      });

      system.afterEvents.scriptEventReceive.subscribe((ev) => {
        const src = ev.sourceEntity;
        if (!src || src.typeId !== "minecraft:player") return;
        if (ev.id === cfg.events.go) sendToArena(src);
        else if (ev.id === cfg.events.back) sendHome(src);
        else if (cfg.events.rebuild && ev.id === cfg.events.rebuild) rebuild(src).catch((e) => console.warn("[" + cfg.label + "] rebuild: " + e));
      });

      if (cfg.removeMobs) {
        const isMob = (e) => {
          try { return e.typeId !== "minecraft:player" && e.matches({ families: ["mob"] }); } catch (err) { return false; }
        };
        world.afterEvents.entitySpawn.subscribe(({ entity }) => {
          try { if (entity.dimension.id === cfg.dimId && isMob(entity)) entity.remove(); } catch (e) { /* ignore */ }
        });
      }
      if (cfg.protectBlocks) {
        world.beforeEvents.explosion.subscribe((e) => {
          if (e.dimension.id === cfg.dimId) e.cancel = true;
        });
        world.beforeEvents.playerBreakBlock.subscribe((e) => {
          if (e.player.dimension.id === cfg.dimId) e.cancel = true;
        });
      }
    });
  } catch (e) {
    console.warn("[" + cfg.label + "] setup failed: " + e);
  }
}
