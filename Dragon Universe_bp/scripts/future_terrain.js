import { world, system, BlockVolume, CommandPermissionLevel, CustomCommandParamType, CustomCommandStatus } from "@minecraft/server";
import { acquireLoadedArea, releaseLoadedArea, registerTravelPreparation, movedFromOrigin, isSafeStanding, TRAVEL_PROGRESS_TICKS, travelPercent, showTravelProgress } from "./travel_safety.js";
import { fillAirColumn, runTerrainJob, emptyChunk, findUnexpectedBlock, registerTerrainRepair, registerTerrainOwnership } from "./terrain_repair.js";
import { every } from "./core/scheduler.js";

const DIMENSION = "dbe:future_trunks";
const BOUNDS = { x1: -256, z1: -256, x2: 256, z2: 256 };
const MIN_Y = -64;
const MAX_Y = 319;
const AIR = "minecraft:air";
const STONE = "minecraft:stone";
const SURFACE = "dbe:dirtstone";
const natural = new Set([AIR, STONE, SURFACE, "dbe:dirtstone_grass", "minecraft:bedrock"]);
// Explicit jigsaw distance 80 + maximum reachable NBT piece width/depth 30, aligned to full chunks.
export const FUTURE_CITY_PLAN = { x1: -144, z1: -144, x2: 79, z2: 95 };
let noise, initialized = false, busy = false, repairing = false, cityPreparing = false, cityPromise;
let cityProgress, cityPlacement, cityDeferred, cityActivity, busyActivity;
const retries = new Map();
const wait = (ticks = 1) => new Promise((resolve) => system.runTimeout(resolve, ticks));
const key = (cx, cz) => "dbe:future_terrain_v2:" + cx + "," + cz;
const inBounds = (x, z) => x >= BOUNDS.x1 && x <= BOUNDS.x2 && z >= BOUNDS.z1 && z <= BOUNDS.z2;

// Transient envelope loading failures are retried after this many ticks; a hard capacity limit waits for the next session.
const CITY_RETRY_TICKS = 6000;
const cityPreviews = new Map();
let cityPreviewSerial = 0;

class FutureCityPreservationError extends Error {
  constructor(message) { super(message); this.name = "FutureCityPreservationError"; }
}
// A deferral lets travel continue to the terrain without the city. retryAfter: tick after which a new city attempt may start.
function deferCity(message, messageKey = "dbe.future.deferred", retryAfter = Infinity, cause) {
  const error = new FutureCityPreservationError(message);
  error.deferralKey = messageKey;
  error.retryAfter = retryAfter;
  if (cause !== undefined) error.cause = cause;
  return error;
}
const cityRetryDue = () => !!cityDeferred && system.currentTick >= (cityDeferred.retryAfter ?? Infinity);
const cityLocked = () => !world.getDynamicProperty("futureTrunksCityLoaded") && !!world.getDynamicProperty("futureTrunksCityStarted");
function reportCityDeferral(entity, error = cityDeferred) {
  try { entity?.sendMessage({ translate: error?.deferralKey ?? "dbe.future.deferred" }); } catch {}
}
function cityChunks() {
  const chunks = [];
  for (let cx = Math.floor(FUTURE_CITY_PLAN.x1 / 16); cx <= Math.floor(FUTURE_CITY_PLAN.x2 / 16); cx++) for (let cz = Math.floor(FUTURE_CITY_PLAN.z1 / 16); cz <= Math.floor(FUTURE_CITY_PLAN.z2 / 16); cz++) chunks.push([cx, cz]);
  return chunks;
}
function recordWork(activity, operation, coordinates, completeChunk = false) {
  if (!activity) return;
  activity.serial++;
  activity.lastTick = system.currentTick;
  activity.operation = operation;
  activity.coordinates = coordinates;
  activity.pendingOperation = undefined;
  activity.pendingCoordinates = undefined;
  if (completeChunk) activity.lastChunk = coordinates.cx + "," + coordinates.cz;
}
function pendingWork(activity, operation, coordinates) {
  if (!activity) return;
  activity.pendingOperation = operation;
  activity.pendingCoordinates = coordinates;
}
function activityDetails(activity) {
  return "verified=" + activity.serial + ", lastChunk=" + activity.lastChunk + ", operation=" + activity.operation + ", coordinates=" + JSON.stringify(activity.coordinates) + ", lastTick=" + activity.lastTick + ", pending=" + activity.pendingOperation + ", pendingCoordinates=" + JSON.stringify(activity.pendingCoordinates);
}
function reportCityFailure(error) {
  try { if (error && typeof error === "object" && !(error instanceof FutureCityPreservationError)) error.playerMessage ??= { translate: "dbe.future.failed" }; } catch {}
  try { console.warn("[Future city] " + (error?.futureTerrainDetails ? error.futureTerrainDetails + "\n" : "") + (error?.stack ?? error)); } catch {}
}
function rejectedCity(error) {
  const rejected = Promise.reject(error);
  rejected.catch(reportCityFailure);
  return rejected;
}
function checkWritable(cx, cz) {
  if (world.getDynamicProperty(key(cx, cz)) === "protected") throw new Error("Future generation stopped after a player edit; use reviewed terrain repair");
}
function waitForCityStep(outcome) {
  return new Promise(resolve => {
    let timer, finished = false;
    const wake = () => {
      if (finished) return;
      finished = true;
      try { if (timer !== undefined) system.clearRun(timer); } catch {}
      outcome.waiters.delete(wake);
      resolve();
    };
    outcome.waiters.add(wake);
    try { timer = system.runTimeout(wake, 20); }
    catch (error) { outcome.waiters.delete(wake); throw error; }
    if (outcome.settled) wake();
  });
}

function topAt(x, z) { return Math.floor(noise(x / 35, 0, z / 35) * 4) + 65; }
function column(x, z) {
  const top = topAt(x, z);
  return [{ from: MIN_Y, to: top - 3, type: STONE }, { from: top - 2, to: top, type: SURFACE }];
}

async function lockRepair() {
  if (cityPreparing) throw new Error("Future city preparation is active; retry repair later");
  if (repairing) throw new Error("Future terrain repair is already running");
  const deadline = system.currentTick + 600;
  repairing = true;
  try {
    while (busy) { if (system.currentTick >= deadline) throw new Error("Future generation is busy; retry repair later"); await wait(); }
    return () => { repairing = false; };
  } catch (error) { repairing = false; throw error; }
}

function* terrainJob(dimension, cx, cz, activity) {
  for (let dx = 0; dx < 16; dx++) {
    for (let dz = 0; dz < 16; dz++) {
      checkWritable(cx, cz);
      const x = cx * 16 + dx, z = cz * 16 + dz;
      if (!inBounds(x, z)) continue;
      const top = topAt(x, z);
      // City pieces contain usable interiors above their foundations; never fill those interiors.
      let lowestExisting = top + 1, foreign = false;
      if (typeof dimension.getBlocks === "function") {
        const from = { x, y: MIN_Y, z }, to = { x, y: MAX_Y, z };
        pendingWork(activity, "column_inspection", { cx, cz, x, from: MIN_Y, to: MAX_Y, z });
        foreign = !!findUnexpectedBlock(dimension, from, to, [...natural]);
        if (foreign) for (const point of dimension.getBlocks(new BlockVolume(from, to), { excludeTypes: [AIR] }, false).getBlockLocationIterator()) lowestExisting = Math.min(lowestExisting, point.y);
        recordWork(activity, "column_inspected", { cx, cz, x, y: MAX_Y, z });
      } else {
        for (let y = MIN_Y; y <= MAX_Y; y++) {
          if ((y - MIN_Y) % 64 === 0) { checkWritable(cx, cz); pendingWork(activity, "column_inspection", { cx, cz, x, from: y, to: Math.min(y + 63, MAX_Y), z }); }
          const block = dimension.getBlock({ x, y, z });
          if (!block) throw new Error("Future terrain chunk unloaded at " + x + "," + y + "," + z);
          if (block.typeId !== AIR) {
            lowestExisting = Math.min(lowestExisting, y);
            if (!natural.has(block.typeId)) foreign = true;
          }
          if ((y - MIN_Y + 1) % 64 === 0 || y === MAX_Y) {
            recordWork(activity, "column_inspected", { cx, cz, x, y, z });
            yield;
          }
        }
      }
      const limit = foreign ? Math.min(top, lowestExisting - 1) : top;
      const writes = [];
      for (const span of column(x, z)) for (let from = span.from; from <= Math.min(span.to, limit); from += 64) {
        checkWritable(cx, cz);
        const to = Math.min(from + 63, span.to, limit);
        pendingWork(activity, "air_span_inspection_and_fill", { cx, cz, x, from, to, z, type: span.type });
        writes.push(...fillAirColumn(dimension, x, z, from, to, span.type));
        recordWork(activity, "air_span_inspected_and_filled", { cx, cz, x, y: to, z });
        yield;
      }
      // Every new natural column must have a continuous solid core, not just a completion property.
      for (let y = MIN_Y; y <= limit; y++) {
        if ((y - MIN_Y) % 64 === 0) { checkWritable(cx, cz); pendingWork(activity, "solid_core_verification", { cx, cz, x, from: y, to: Math.min(y + 63, limit), z }); }
        const block = dimension.getBlock({ x, y, z });
        if (!block || !block.isSolid || block.isLiquid) {
          const write = writes.find((span) => y >= span.from && y <= span.to);
          let placed = "unavailable";
          if (write?.result?.getBlockLocationIterator) {
            try { placed = 0; for (const _ of write.result.getBlockLocationIterator()) placed++; }
            catch (error) { placed = "inspection failed: " + error; }
          }
          const expected = y > top - 3 ? SURFACE : STONE;
          const height = dimension.heightRange;
          throw new Error("Future terrain verification failed at " + x + "," + y + "," + z + " in " + dimension.id + " chunk " + cx + "," + cz + "; expected solid " + expected + " profile, observed " + (block?.typeId ?? "unavailable") + " (solid=" + block?.isSolid + ", liquid=" + block?.isLiquid + "); core=" + MIN_Y + ".." + limit + "; fill=" + (write ? write.typeId + " " + write.from + ".." + write.to + ", requested=" + (write.to - write.from + 1) + ", reported=" + placed : "no air-run write at this block") + "; heightRange=" + (height ? height.min + ".." + height.max : "unavailable"));
        }
        if ((y - MIN_Y + 1) % 64 === 0 || y === limit) {
          recordWork(activity, "solid_core_verified", { cx, cz, x, y, z });
          yield;
        }
      }
      yield;
    }
  }
  if (world.getDynamicProperty(key(cx, cz)) === "protected") throw new Error("Future generation stopped after a player edit");
  world.setDynamicProperty(key(cx, cz), "complete");
  recordWork(activity, "chunk_generated_and_verified", { cx, cz }, true);
}

async function ensureChunk(dimension, cx, cz, entity, waitForPreparation = false) {
  if (cityPreparing) {
    if (!waitForPreparation) throw new Error("Future city preparation is active; retry travel later");
    await waitForCity(entity);
  }
  if (repairing) throw new Error("Future terrain repair is active; retry travel when it finishes");
  const deadline = system.currentTick + 600;
  while (busy) { if (system.currentTick >= deadline) throw new Error("Future terrain queue timed out"); await wait(); }
  if (repairing) throw new Error("Future terrain repair is active; retry travel when it finishes");
  if (cityPreparing) {
    if (!waitForPreparation) throw new Error("Future city preparation is active; retry travel later");
    await waitForCity(entity);
    return ensureChunk(dimension, cx, cz, entity, waitForPreparation);
  }
  busy = true;
  try {
    const state = world.getDynamicProperty(key(cx, cz));
    if (["complete", "legacy", "protected"].includes(state)) return;
    // Legacy completed chunks may contain player excavations. Only an explicit reviewed repair may fill them.
    if (state !== "building" && world.getDynamicProperty("generated:" + DIMENSION + "|" + cx + "|" + cz)) return;
    const from = { x: cx * 16, y: MIN_Y, z: cz * 16 }, to = { x: from.x + 15, y: MIN_Y, z: from.z + 15 };
    const area = await acquireLoadedArea(dimension, from, to, "Future terrain generation");
    const activity = { serial: 0, lastTick: system.currentTick, lastChunk: "—", operation: "starting", coordinates: { cx, cz } };
    busyActivity = activity;
    recordWork(activity, "loaded_chunk_verified", { cx, cz });
    try {
      await runTerrainJob((function* () {
        if (state !== "building") {
          world.setDynamicProperty(key(cx, cz), "inspecting");
          pendingWork(activity, "empty_chunk_inspection", { cx, cz });
          if (!(yield* emptyChunk(dimension, cx, cz, MIN_Y, MAX_Y, BOUNDS))) {
            if (world.getDynamicProperty(key(cx, cz)) !== "protected") world.setDynamicProperty(key(cx, cz), "legacy");
            console.warn("[Future terrain] Unowned nonempty chunk " + cx + "," + cz + " preserved; use a reviewed dbe:future_repair preview on a world copy");
            return;
          }
          recordWork(activity, "empty_chunk_verified", { cx, cz }, true);
          if (world.getDynamicProperty(key(cx, cz)) === "protected") throw new Error("Future ownership inspection interrupted by a player edit");
          world.setDynamicProperty(key(cx, cz), "building");
        }
      yield* terrainJob(dimension, cx, cz, activity);
      })(), { inactivityTicks: 2400, activity: () => activity.serial, label: "Future chunk " + cx + "," + cz });
    } finally { releaseLoadedArea(area); }
    retries.delete(cx + "," + cz);
  } catch (error) {
    const name = cx + "," + cz, attempts = Math.min((retries.get(name)?.attempts ?? 0) + 1, 5);
    retries.set(name, { attempts, after: system.currentTick + Math.min(100 * 2 ** (attempts - 1), 1200) });
    throw error;
  } finally { busy = false; busyActivity = undefined; }
}

function safeStanding(dimension, x, y, z) {
  const floor = dimension.getBlock({ x, y: y - 1, z }), feet = dimension.getBlock({ x, y, z }), head = dimension.getBlock({ x, y: y + 1, z });
  return floor?.isSolid && !floor.isLiquid && feet && head && !feet.isSolid && !feet.isLiquid && !head.isSolid && !head.isLiquid;
}

// Faixa de cada etapa na porcentagem única da espera: a geração é a parte longa. "loading" fica em 0%.
// Espera da preparação do Futuro (decisão do usuário, 10/12, falha 9): "fique parado" vale de verdade, com cancelamento
// ao se afastar mais de ~3 blocos na horizontal da origem. As outras viagens seguem com TRAVEL_DRIFT_LIMIT (32).
const FUTURE_WAIT_DRIFT_LIMIT = 3;
const CITY_STAGE_SPAN = { loading: [0, 0], preflight: [0, 10], generation: [10, 85], verify: [85, 98], placement: [98, 99] }; // 100% só no fim (ready)
function cityPercent(progress) {
  const [from, to] = CITY_STAGE_SPAN[progress?.stage] ?? [0, 0];
  const share = progress?.total > 0 ? Math.min(1, progress.done / progress.total) : 0;
  return travelPercent(from + (to - from) * share, 100);
}

async function waitForCity(entity) {
  const shared = cityPromise;
  if (!shared) return;
  const activity = cityActivity, startedAt = system.currentTick;
  const outcome = activity.outcome;
  const origin = entity ? { dimension: entity.dimension.id, ...entity.location } : undefined;
  const checkOrigin = () => {
    if (entity && (!entity.isValid || movedFromOrigin(entity, origin, FUTURE_WAIT_DRIFT_LIMIT))) {
      const error = new Error("Future travel interrupted while waiting; the shared city preparation continues");
      error.playerMessage = { translate: "dbe.future.wait_cancelled" };
      throw error;
    }
  };
  // Só quem chega a esperar vê as mensagens: 1 linha no chat ao começar, a porcentagem na actionbar e 1 linha no fim.
  // O "começou" sai uma vez por jogador em cada preparação: quem cancelou andando e tenta de novo vê só a porcentagem.
  const waited = !outcome.settled;
  const told = (activity.startNotified ??= new Set());
  if (entity && waited && !told.has(entity.id)) {
    told.add(entity.id);
    try { entity.sendMessage({ translate: "dbe.future.start" }); } catch {}
  }
  let noticeAt = system.currentTick;
  while (!outcome.settled) {
    checkOrigin();
    const idleTicks = system.currentTick - Math.max(startedAt, activity.lastTick);
    if (idleTicks >= 1200) {
      const elapsed = system.currentTick - startedAt;
      const error = new Error("Future city preparation timed out after " + idleTicks + " ticks without verified progress (" + elapsed + " total ticks); you remain at the origin. Preparation continues; retry to wait for the same job; " + activityDetails(activity));
      error.playerMessage = { translate: "dbe.future.wait_inactive", with: [String(idleTicks), String(elapsed)] };
      throw error;
    }
    if (entity && cityProgress && system.currentTick >= noticeAt) {
      showTravelProgress(entity, "dbe.future.progress", cityPercent(cityProgress));
      noticeAt = system.currentTick + TRAVEL_PROGRESS_TICKS;
    }
    await waitForCityStep(outcome);
  }
  checkOrigin();
  if (outcome.failed) {
    if (!(outcome.error instanceof FutureCityPreservationError)) throw outcome.error;
    reportCityDeferral(entity, outcome.error);
  } else if (entity && waited) {
    showTravelProgress(entity, "dbe.future.progress", "100");
    try { entity.sendMessage({ translate: "dbe.future.ready" }); } catch {}
  }
}

async function prepareDestination(dimension, location, entity) {
  const x = Math.floor(location.x), z = Math.floor(location.z), cx = Math.floor(x / 16), cz = Math.floor(z / 16);
  if (!inBounds(x, z)) throw new Error("Future destination is outside the configured terrain region (-256..256)");
  // An interrupted city must not lock the dimension: travel continues to the terrain without the city.
  if (!cityPromise && cityLocked() && !(cityDeferred?.deferralKey === "dbe.future.deferred_locked")) {
    cityDeferred = deferCity("Future city placement was interrupted; travel continues without the city. Operators: /dbe:future_city preview", "dbe.future.deferred_locked");
    console.warn("[Future city] " + cityDeferred.message);
  }
  if (!cityPromise && cityDeferred && !cityRetryDue()) reportCityDeferral(entity);
  if (!cityPromise && cityPlacement && (!cityDeferred || cityRetryDue()) && !world.getDynamicProperty("futureTrunksCityLoaded")) {
    const restarted = prepareFutureCity(dimension, cityPlacement);
    restarted.catch(() => {}); // The shared city promise below retains the original failure for this traveler.
    if (!cityPromise) await restarted.catch((error) => {
      if (!(error instanceof FutureCityPreservationError)) throw error;
      reportCityDeferral(entity, error);
    });
  }
  await waitForCity(entity);
  if (repairing) throw new Error("Future terrain repair is active; retry travel after it finishes");
  for (let dx = -1; dx <= 1; dx++) for (let dz = -1; dz <= 1; dz++) {
    const nx = cx + dx, nz = cz + dz;
    if (nx * 16 > BOUNDS.x2 || nx * 16 + 15 < BOUNDS.x1 || nz * 16 > BOUNDS.z2 || nz * 16 + 15 < BOUNDS.z1) continue;
    await ensureChunk(dimension, nx, nz, entity, true);
  }
  // Same predicate as the arrival check in travel_safety.js. Centring keeps the player's footprint inside this
  // column (integer region spawns otherwise straddle four columns) without changing the requested column.
  const center = { x: x + 0.5, z: z + 0.5 };
  if (isSafeStanding(dimension, { ...center, y: Math.floor(location.y) })) return { ...center, y: Math.floor(location.y) };
  const start = topAt(x, z) + 1;
  for (let distance = 0; distance <= 32; distance++) {
    for (const y of distance ? [start + distance, start - distance] : [start]) {
      if (y <= MIN_Y || y >= MAX_Y || !isSafeStanding(dimension, { ...center, y })) continue;
      return { ...center, y };
    }
  }
  throw new Error("Future arrival has no solid floor and clear headroom. The player was not moved; preview the affected terrain with dbe:future_repair on a world copy");
}

function* verifyCityChunk(dimension, cx, cz, state, activity) {
  if (["legacy", "protected"].includes(state) || (!state && world.getDynamicProperty("generated:" + DIMENSION + "|" + cx + "|" + cz))) {
    throw new FutureCityPreservationError("Future city deferred: legacy or player-protected terrain at " + cx + "," + cz);
  }
  if (typeof dimension.getBlocks === "function" && !["complete", "building"].includes(state)) {
    pendingWork(activity, "empty_chunk_inspection", { cx, cz });
    if (!(yield* emptyChunk(dimension, cx, cz, MIN_Y, MAX_Y))) throw new FutureCityPreservationError("Future city deferred: unowned or changed block in " + cx + "," + cz + "; no city was placed");
    if (world.getDynamicProperty(key(cx, cz)) === "protected") throw new Error("Future city preparation interrupted by a player edit");
    recordWork(activity, "empty_chunk_verified", { cx, cz }, true);
    return;
  }
  for (let dx = 0; dx < 16; dx++) for (let dz = 0; dz < 16; dz++) {
    if (world.getDynamicProperty(key(cx, cz)) === "protected") throw new Error("Future city preparation interrupted by a player edit");
    const x = cx * 16 + dx, z = cz * 16 + dz, top = topAt(x, z);
    if (typeof dimension.getBlocks === "function") {
      for (const span of [...column(x, z), { from: top + 1, to: MAX_Y, type: AIR }]) {
        const allowed = state === "building" ? [AIR, span.type] : [span.type];
        pendingWork(activity, "profile_query", { cx, cz, x, from: span.from, to: span.to, z, expected: span.type });
        const point = findUnexpectedBlock(dimension, { x, y: span.from, z }, { x, y: span.to, z }, allowed);
        if (point) throw new FutureCityPreservationError("Future city deferred: unowned or changed block at " + point.x + "," + point.y + "," + point.z + "; no city was placed");
      }
      recordWork(activity, "profile_column_verified", { cx, cz, x, y: MAX_Y, z });
    } else {
      for (let y = MIN_Y; y <= MAX_Y; y++) {
        if ((y - MIN_Y) % 64 === 0) {
          if (world.getDynamicProperty(key(cx, cz)) === "protected") throw new Error("Future city preparation interrupted by a player edit");
          pendingWork(activity, "profile_span_verification", { cx, cz, x, from: y, to: Math.min(y + 63, MAX_Y), z });
        }
        const block = dimension.getBlock({ x, y, z });
        if (!block) throw new Error("Future city preflight chunk is unavailable");
        const expected = y > top ? AIR : y > top - 3 ? SURFACE : STONE;
        const allowed = state === "complete" ? block.typeId === expected : state === "building" ? block.typeId === AIR || block.typeId === expected : block.typeId === AIR;
        if (!allowed) throw new FutureCityPreservationError("Future city deferred: unowned or changed block at " + x + "," + y + "," + z + "; no city was placed");
        if ((y - MIN_Y + 1) % 64 === 0 || y === MAX_Y) {
          recordWork(activity, "profile_span_verified", { cx, cz, x, y, z });
          yield;
        }
      }
    }
    yield;
  }
  recordWork(activity, "profile_chunk_verified", { cx, cz }, true);
}

// Every city chunk must still be owned "complete" terrain with the exact generated profile (no city block anywhere).
function* verifyCityEnvelope(dimension, chunks, activity) {
  for (const [cx, cz] of chunks) {
    if (world.getDynamicProperty(key(cx, cz)) !== "complete") throw new FutureCityPreservationError("Future city chunk " + cx + "," + cz + " is not owned complete terrain");
    yield* verifyCityChunk(dimension, cx, cz, "complete", activity);
  }
}

// Insufficient ticking capacity defers the city instead of failing travel.
async function loadCityEnvelope(dimension, needed) {
  const manager = world.tickingAreaManager;
  if (manager && Number.isFinite(manager.maxChunkCount) && manager.maxChunkCount < needed) {
    throw deferCity("Future city deferred: ticking area capacity " + manager.maxChunkCount + " < " + needed + " chunks; retried in a later session", "dbe.future.deferred_capacity");
  }
  try {
    return await acquireLoadedArea(dimension,
      { x: FUTURE_CITY_PLAN.x1, y: MIN_Y, z: FUTURE_CITY_PLAN.z1 },
      { x: FUTURE_CITY_PLAN.x2, y: MIN_Y, z: FUTURE_CITY_PLAN.z2 }, "Future city full terrain envelope");
  } catch (error) {
    if (error?.stage !== "loading") throw error;
    throw deferCity("Future city deferred: envelope could not be loaded now (" + (error?.message ?? error) + "); retry after " + CITY_RETRY_TICKS + " ticks",
      "dbe.future.deferred_capacity", system.currentTick + CITY_RETRY_TICKS, error);
  }
}

// Operator verification of the city envelope. Holds the generation queue like the city itself.
async function operatorVerifyCity(dimension) {
  if (busy || repairing || cityPreparing || cityPromise) {
    const error = new Error("Future generation, city preparation or repair is active");
    error.busy = true;
    throw error;
  }
  busy = true;
  const activity = busyActivity = { serial: 0, lastTick: system.currentTick, lastChunk: "—", operation: "operator_city_verification", coordinates: {} };
  let area;
  try {
    const chunks = cityChunks();
    area = await loadCityEnvelope(dimension, chunks.length);
    await runTerrainJob(verifyCityEnvelope(dimension, chunks, activity), { inactivityTicks: 2400, activity: () => activity.serial, label: "Future city operator verification" });
  } finally {
    if (area) releaseLoadedArea(area);
    busy = false;
    busyActivity = undefined;
  }
}

async function futureCityCommand(player, action, token) {
  const say = (translate, ...values) => { try { player?.sendMessage(values.length ? { translate, with: values.map(String) } : { translate }); } catch {} };
  if (player && !(player.commandPermissionLevel >= 1)) return say("dbe.world.operator_only");
  const owner = player?.id ?? "server";
  if (action === "status") {
    if (world.getDynamicProperty("futureTrunksCityLoaded")) return say("dbe.future_city.status.loaded");
    if (cityLocked()) return say("dbe.future_city.status.locked");
    if (cityDeferred) return say("dbe.future_city.status.deferred", cityDeferred.message);
    return say("dbe.future_city.status.pending");
  }
  if (action !== "preview" && action !== "apply") return say("dbe.future_city.usage");
  if (action === "apply") {
    const expected = cityPreviews.get(owner);
    cityPreviews.delete(owner);
    if (!token || expected !== token) return say("dbe.future_city.no_preview");
  }
  if (!cityLocked()) return say("dbe.future_city.not_locked");
  say("dbe.future_city.checking", cityChunks().length);
  try {
    await operatorVerifyCity(world.getDimension(DIMENSION));
  } catch (error) {
    if (error?.busy) return say("dbe.future_city.busy");
    console.warn("[Future city] operator " + action + " kept the lock: " + (error?.message ?? error));
    return say(error instanceof FutureCityPreservationError && !error.deferralKey ? "dbe.future_city.changed" : "dbe.future_city.failed", error?.message ?? error);
  }
  if (!cityLocked()) return say("dbe.future_city.not_locked");
  if (action === "preview") {
    const issued = (++cityPreviewSerial).toString(36) + "-" + system.currentTick;
    cityPreviews.set(owner, issued);
    return say("dbe.future_city.intact", issued);
  }
  // apply: the envelope was verified again just now; only then is the lock removed.
  world.setDynamicProperty("futureTrunksCityStarted", undefined);
  cityDeferred = undefined;
  console.warn("[Future city] lock cleared by operator " + (player?.name ?? "server") + " after envelope re-verification; the city is prepared on the next Future visit");
  say("dbe.future_city.unlocked");
}

try {
  system.beforeEvents.startup.subscribe(({ customCommandRegistry }) => {
    customCommandRegistry.registerEnum("dbe:future_city_action", ["status", "preview", "apply"]);
    customCommandRegistry.registerCommand({
      name: "dbe:future_city",
      description: "Future city lock: status, preview or apply <token> (operators)",
      permissionLevel: CommandPermissionLevel.GameDirectors,
      mandatoryParameters: [{ name: "dbe:future_city_action", type: CustomCommandParamType.Enum }],
      optionalParameters: [{ name: "token", type: CustomCommandParamType.String }],
    }, (origin, action, token) => {
      // Command callbacks run in restricted execution; world changes happen on the next tick.
      system.run(() => futureCityCommand(origin?.sourceEntity, action, token).catch((error) => console.warn("[Future city] command failed: " + (error?.stack ?? error))));
      return { status: CustomCommandStatus.Success };
    });
  });
} catch (error) {
  console.warn("[Future city] operator command registration failed: " + (error?.stack ?? error));
}

function clearCityRun() { cityPromise = undefined; cityPreparing = false; cityProgress = undefined; cityActivity = undefined; }

// Cidade adiada para a 1ª viagem (opção do perf de 23/11): só guarda como colocar a cidade, sem abrir a área de
// 210 chunks. A preparação começa em prepareDestination, na primeira viagem ao Futuro, que espera por ela
// (waitForCity, com as mensagens de progresso). Mundos com futureTrunksCityLoaded nunca chegam aqui.
export function registerFutureCityPlacement(placeCity) {
  if (typeof placeCity === "function") cityPlacement ??= placeCity;
}

export function prepareFutureCity(dimension, placeCity) {
  try { return startCity(dimension, placeCity); }
  catch (error) { return rejectedCity(error); }
}
function startCity(dimension, placeCity) {
  if (!initialized) return rejectedCity(new Error("Future terrain must initialize before city preparation"));
  if (dimension.id !== DIMENSION) return rejectedCity(new Error("Future city has the wrong dimension"));
  if (typeof placeCity !== "function") return rejectedCity(new Error("Future city placement callback is unavailable"));
  cityPlacement ??= placeCity;
  if (cityPromise) return cityPromise;
  if (world.getDynamicProperty("futureTrunksCityLoaded")) { cityDeferred = undefined; return Promise.resolve(); }
  if (world.getDynamicProperty("futureTrunksCityStarted")) {
    cityDeferred = deferCity("Future city placement was interrupted; travel continues without the city. Operators: /dbe:future_city preview", "dbe.future.deferred_locked");
    return rejectedCity(cityDeferred);
  }
  if (repairing) return rejectedCity(new Error("Future terrain repair is active; retry city preparation later"));
  cityDeferred = undefined;
  cityPreparing = true;
  cityProgress = { stage: "loading", done: 0, total: 0 };
  const activity = cityActivity = { serial: 0, lastTick: system.currentTick, lastChunk: "—", operation: "starting", coordinates: {} };
  const outcome = activity.outcome = { settled: false, failed: false, error: undefined, waiters: new Set() };
  const job = (generator, label) => runTerrainJob(generator, { inactivityTicks: 2400, activity: () => activity.serial, label });
  cityPromise = (async () => {
    let area, ownsBusy = false;
    try {
      pendingWork(activity, "waiting_generation_queue", {});
      let queuedProgressTick = system.currentTick, dependency, dependencySerial = 0;
      while (busy) {
        if (busyActivity !== dependency) { dependency = busyActivity; dependencySerial = 0; }
        if (dependency && dependency.serial > dependencySerial) {
          dependencySerial = dependency.serial;
          queuedProgressTick = system.currentTick;
          recordWork(activity, "queued_dependency_verified", { ...dependency.coordinates, dependencySerial, dependencyOperation: dependency.operation });
        }
        if (system.currentTick - queuedProgressTick >= 600) throw new Error("Future city generation queue timed out after 600 ticks without verified dependency progress");
        pendingWork(activity, "waiting_generation_queue", { dependencySerial });
        await wait();
      }
      if (repairing) throw new Error("Future terrain repair is active; retry city preparation later");
      busy = true;
      busyActivity = activity;
      ownsBusy = true;
      pendingWork(activity, "loading_city_envelope", FUTURE_CITY_PLAN);
      const chunks = cityChunks();
      area = await loadCityEnvelope(dimension, chunks.length);
      recordWork(activity, "loaded_envelope_verified", { x1: FUTURE_CITY_PLAN.x1, z1: FUTURE_CITY_PLAN.z1, x2: FUTURE_CITY_PLAN.x2, z2: FUTURE_CITY_PLAN.z2 });
      // Capacity and every chunk's provenance are checked before the first terrain write.
      await job((function* () {
        cityProgress = { stage: "preflight", done: 0, total: chunks.length };
        for (const [cx, cz] of chunks) { yield* verifyCityChunk(dimension, cx, cz, world.getDynamicProperty(key(cx, cz)), activity); cityProgress.done++; }
      })(), "Future city preflight");
      for (const [cx, cz] of chunks) if (!world.getDynamicProperty(key(cx, cz))) world.setDynamicProperty(key(cx, cz), "inspecting");
      await job((function* () {
        cityProgress = { stage: "generation", done: 0, total: chunks.length };
        for (const [cx, cz] of chunks) {
          const state = world.getDynamicProperty(key(cx, cz));
          yield* verifyCityChunk(dimension, cx, cz, state, activity);
          if (state !== "complete") {
            if (world.getDynamicProperty(key(cx, cz)) === "protected") throw new Error("Future city preparation interrupted by a player edit");
            world.setDynamicProperty(key(cx, cz), "building");
            yield* terrainJob(dimension, cx, cz, activity);
          }
          cityProgress.done++;
        }
        cityProgress = { stage: "verify", done: 0, total: chunks.length };
        for (const [cx, cz] of chunks) { yield* verifyCityChunk(dimension, cx, cz, "complete", activity); cityProgress.done++; }
      })(), "Future city terrain preparation");
      // No await between the last provenance check and the native placement call.
      for (const [cx, cz] of chunks) if (world.getDynamicProperty(key(cx, cz)) !== "complete") throw new Error("Future city terrain changed before placement");
      world.setDynamicProperty("futureTrunksCityStarted", true);
      cityProgress = { stage: "placement", done: chunks.length, total: chunks.length };
      pendingWork(activity, "native_city_placement", FUTURE_CITY_PLAN);
      let placed;
      try { placed = await placeCity(); }
      catch (nativeError) {
        // The native call returned control with an error. Clear the lock only if the whole envelope is provably untouched.
        let intact = false;
        try {
          await job(verifyCityEnvelope(dimension, chunks, activity), "Future city post-failure verification");
          intact = true;
        } catch (verifyError) {
          console.warn("[Future city] envelope changed or could not be verified after the native failure; lock kept: " + (verifyError?.message ?? verifyError));
        }
        if (intact) world.setDynamicProperty("futureTrunksCityStarted", undefined);
        throw deferCity("Future city native placement failed (" + (nativeError?.name ?? "Error") + ": " + (nativeError?.message ?? nativeError) + "); " +
          (intact ? "envelope verified intact and lock cleared; the city is retried in a later session" : "lock kept for operator review (/dbe:future_city preview)"),
          intact ? "dbe.future.deferred" : "dbe.future.deferred_locked", Infinity, nativeError);
      }
      if (!placed?.min || !placed?.max || ![placed.min.x, placed.min.y, placed.min.z, placed.max.x, placed.max.y, placed.max.z].every(Number.isFinite) || placed.min.x < FUTURE_CITY_PLAN.x1 || placed.min.z < FUTURE_CITY_PLAN.z1 || placed.max.x > FUTURE_CITY_PLAN.x2 || placed.max.z > FUTURE_CITY_PLAN.z2) {
        // Blocks may exist outside the reviewed envelope: keep the lock, but do not block travel.
        throw deferCity("Future city returned invalid or out-of-envelope bounds; lock kept, inspect this world copy before retrying", "dbe.future.deferred_locked");
      }
      world.setDynamicProperty("futureTrunksCityLoaded", true);
    } catch (error) {
      if (error instanceof FutureCityPreservationError) cityDeferred = error;
      try { if (error && typeof error === "object") error.futureTerrainDetails = "phase=" + cityProgress.stage + "; " + activityDetails(activity); } catch {}
      throw error;
    } finally {
      if (area) releaseLoadedArea(area);
      if (ownsBusy) { busy = false; busyActivity = undefined; }
    }
  })().then(
    // Not .finally(): on rejection it creates an internal promise that is rejected before its handler is attached,
    // which the game reports as an unhandled rejection even though every caller handles cityPromise.
    (value) => { clearCityRun(); return value; },
    (error) => { clearCityRun(); throw error; });
  cityPromise.then(() => {
    outcome.settled = true;
    for (const wake of [...outcome.waiters]) wake();
  }, error => {
    outcome.error = error;
    outcome.failed = true;
    outcome.settled = true;
    reportCityFailure(error);
    for (const wake of [...outcome.waiters]) wake();
  });
  return cityPromise;
}

export function initializeFutureTerrain(noiseFunction) {
  if (initialized) return;
  if (typeof noiseFunction !== "function") throw new Error("Future terrain noise function is unavailable");
  noise = noiseFunction;
  initialized = true;
  registerTravelPreparation(DIMENSION, prepareDestination);
  registerTerrainOwnership(DIMENSION, key);
  registerTerrainRepair({ eventId: "dbe:future_repair", dimensionId: DIMENSION, bounds: BOUNDS, minY: MIN_Y, maxY: MAX_Y, natural, column, lock: lockRepair });
  // O3-9: relógio único (core/scheduler.js), fase 10; registrado no mesmo lugar de antes (worldLoad)
  world.afterEvents.worldLoad.subscribe(() => every(20, "future.terrain", () => {
    if (busy || repairing || cityPreparing) return;
    try {
      const dimension = world.getDimension(DIMENSION);
      for (const player of dimension.getPlayers()) {
        const cx = Math.floor(player.location.x / 16), cz = Math.floor(player.location.z / 16);
        for (let radius = 0; radius <= 2; radius++) for (let dx = -radius; dx <= radius; dx++) for (let dz = -radius; dz <= radius; dz++) {
          if (Math.max(Math.abs(dx), Math.abs(dz)) !== radius) continue;
          const nx = cx + dx, nz = cz + dz;
          if (nx * 16 > BOUNDS.x2 || nx * 16 + 15 < BOUNDS.x1 || nz * 16 > BOUNDS.z2 || nz * 16 + 15 < BOUNDS.z1) continue;
          if ((retries.get(nx + "," + nz)?.after ?? 0) > system.currentTick) continue;
          if (["complete", "legacy", "protected"].includes(world.getDynamicProperty(key(nx, nz))) || world.getDynamicProperty("generated:" + DIMENSION + "|" + nx + "|" + nz)) continue;
          ensureChunk(dimension, nx, nz).catch((error) => console.warn("[Future terrain] " + (error?.stack ?? error)));
          return;
        }
      }
    } catch (error) { console.warn("[Future terrain] scan failed: " + (error?.stack ?? error)); }
  }, { phase: 10 }));
}

export const __futureTerrain = { topAt, column, terrainJob, ensureChunk, prepareDestination, safeStanding, inBounds };
