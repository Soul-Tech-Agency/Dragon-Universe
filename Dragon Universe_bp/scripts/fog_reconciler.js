/**
 * Fog reconciler (1.7.22, decisão do usuário de 08/12): tira as névoas do addon que ficaram na pilha do /fog fora do lugar delas.
 *
 * Cada módulo põe a sua névoa com "fog @s push <fog> <id>" ao entrar e tira com "fog @s remove <id>" ao sair. A pilha do
 * /fog é salva com o jogador, mas quem lembra o que foi posto vive na memória do script (cache de regiões do Outro Mundo,
 * fogOf de space_planets, inKaioshin, inHell, inside de space_arena...). Quando a saída se perde (exceção na troca de
 * dimensão, respawn em outra dimensão, mundo reaberto ou /reload), a névoa fica presa: o céu magenta do Outro Mundo no
 * Overworld (teste de 07/12, nevoa.png) e a roxa do Universo 6 por cima da arena do Torneio.
 *
 * Este módulo só REMOVE. Os pushes continuam nos módulos de sempre. Uma névoa é removida quando o jogador não está no
 * contexto dela (FOGS: a dimensão, ou o treino mental ativo). "fog remove" tira todas as entradas daquele id e não faz
 * nada se não houver nenhuma, então repetir é inofensivo.
 *
 * Quando roda:
 *   - na 1ª vez que um jogador é visto na sessão (spawn inicial, mundo aberto, /reload): todas as névoas fora de contexto;
 *   - na troca de dimensão: as da dimensão de onde ele saiu (o Outro Mundo sai aqui, sem esperar o evento de região);
 *   - a cada SWEEP_TICKS: as que podem estar na pilha (o jogador esteve no contexto delas desde a última remoção);
 *   - a cada FULL_TICKS: todas de novo, para cobrir um push que entrou e saiu entre duas passadas.
 *
 * Toda névoa posta com "fog @s push" nos scripts tem de estar em FOGS (tools/test-fog-reconciler.mjs confere).
 */
import { system, world } from "@minecraft/server";
import { every } from "./core/scheduler.js";
import { late } from "./core/late.js";

const SWEEP_TICKS = 30;
const FULL_TICKS = 1200;

/** id de usuário do push -> onde a névoa vale. dims: dimensões exatas; prefix: dimensões que começam assim; mental: treino. */
export const FOGS = [
  { id: "other_world", dims: ["dbe:other_world"] }, // core/30_structures_regions.js (região other_world)
  { id: "future_trunks", dims: ["dbe:future_trunks"] }, // core/29_future_city.js (região future_trunks)
  { id: "hyperbolic_time_chamber", dims: ["dbe:hyperbolic_time_chamber"] }, // core/30_structures_regions.js
  { id: "angel_staff_dimension", prefix: "dbe:angel_staff_dimension" }, // core/25_terrain_generator.js
  { id: "dbe_space", dims: ["dbe:space"] }, // space_planets.js
  { id: "dbe_vegeta", dims: ["dbe:vegeta"] },
  { id: "dbe_frieza", dims: ["dbe:frieza_planet"] },
  { id: "dbe_yardrat", dims: ["dbe:yardrat"] },
  { id: "dbe_kai", dims: ["dbe:kai"] }, // kaioshin_dimension.js
  { id: "dbe_hell", dims: ["dbe:hell"] }, // hell_dimension.js
  { id: "dbe_namek", dims: ["dbe:namek"] }, // namek_dimension.js
  { id: "dbe_universe_6", dims: ["dbe:universe_6_arena"] }, // universe_6_dimension.js
  { id: "dbe_bills_planet", dims: ["dbe:bills_planet"] }, // bills_planet.js (space_arena.js)
  { id: "dbe_tournament_of_power", dims: ["dbe:tournament_of_power"] }, // tournament_of_power.js (space_arena.js)
  { id: "dbe_mental", mental: true }, // training/mental.js: só sai fora de um treino ativo
];

/** Treino mental: "active", "idle" ou "unknown" (sem o jogador do núcleo, ainda carregando). */
function mentalState(player) {
  try {
    const dbe = late.i0?.get(player.id);
    if (!dbe) return "unknown";
    return dbe.mentalTraining?.active ? "active" : "idle";
  } catch {
    return "unknown";
  }
}
/** Treino mental ativo. Sem o jogador do núcleo, conta como ativo: na dúvida, não tira. */
const mentalActive = (player) => mentalState(player) !== "idle";

/** A névoa vale para este jogador na dimensão dimId? */
export function fogWanted(fog, dimId, player) {
  if (fog.mental) return mentalActive(player);
  if (fog.prefix) return typeof dimId === "string" && dimId.startsWith(fog.prefix);
  return fog.dims.includes(dimId);
}

const ALL = FOGS.map((f) => f.id);
const BY_ID = new Map(FOGS.map((f) => [f.id, f]));
const mayHave = new Map(); // id do jogador -> Set dos ids de névoa que podem estar na pilha dele
// F6 de 11/12 (N sem dizer qual parte falhou): o log diz quando a passada vê um treino mental começar e acabar, e se a névoa
// dele ainda estava na pilha no fim (o treino tira em finish; "still on the stack" = a saída do treino não tirou).
const lastMental = new Map(); // id do jogador -> último mentalState visto
let removedCount = 0; // só para o teste e o log

function dimOf(player) {
  try {
    return player.dimension.id;
  } catch {
    return undefined;
  }
}

/** Tira de player as névoas de `ids` que não valem onde ele está agora. why vai no log quando algo saiu de verdade. */
function removeStale(player, ids, why) {
  const set = mayHave.get(player.id);
  const dimId = dimOf(player);
  if (dimId === undefined) return;
  const removed = [];
  for (const id of ids) {
    const fog = BY_ID.get(id);
    if (!fog || fogWanted(fog, dimId, player)) continue;
    set?.delete(id);
    let result;
    try {
      result = player.runCommand("fog @s remove " + id);
    } catch {
      continue; // nada com esse id na pilha (ou jogador saindo)
    }
    removedCount++;
    if ((result?.successCount ?? 0) > 0) removed.push(id);
  }
  if (removed.length && why !== "dimension") console.warn("[Fog] " + player.name + " in " + dimId + ": removed stale fog " + removed.join(", ") + " (" + why + ")");
  return removed;
}

/** Log das trocas de estado do treino mental vistas pela passada (só o log: nada aqui muda a pilha). */
function noteMental(player, state, removed) {
  const before = lastMental.get(player.id);
  if (state === before) return;
  lastMental.set(player.id, state);
  const name = "[Fog] " + player.name + ": ";
  if (state === "unknown") console.warn(name + "core player not loaded yet, dbe_mental kept for now");
  else if (state === "active") console.warn(name + "mental training running, dbe_mental kept until it ends");
  else if (before === "active") console.warn(name + "mental training ended, " + (removed.includes("dbe_mental") ? "dbe_mental was still on the stack: removed now" : "its fog was already gone"));
  else if (before === "unknown" && removed.includes("dbe_mental")) console.warn(name + "core player loaded, no training running: dbe_mental removed");
}

/** Marca as névoas que valem agora para o jogador (podem ter sido postas) e tira as que podem estar na pilha e não valem. */
export function sweep(player, full = false) {
  let set = mayHave.get(player.id);
  const first = !set;
  if (first) {
    set = new Set(ALL); // 1ª vez na sessão: a pilha salva pode ter qualquer uma
    mayHave.set(player.id, set);
  } else if (full) for (const id of ALL) set.add(id);
  const dimId = dimOf(player);
  if (dimId === undefined) return;
  for (const fog of FOGS) if (fogWanted(fog, dimId, player)) set.add(fog.id);
  const state = mentalState(player);
  const removed = removeStale(player, [...set], first ? "first look this session" : full ? "periodic full check" : "check") ?? [];
  noteMental(player, state, removed);
}

/** Troca de dimensão: as névoas da dimensão de onde ele saiu saem já (o Outro Mundo não espera o evento de região). */
export function onDimensionChange(player, fromId) {
  let set = mayHave.get(player.id);
  if (!set) {
    sweep(player);
    return;
  }
  for (const fog of FOGS) if (!fog.mental && fogWanted(fog, fromId, player)) set.add(fog.id);
  removeStale(player, [...set], "dimension");
}

export const _test = { mayHave, removed: () => removedCount, SWEEP_TICKS, FULL_TICKS };

world.afterEvents.playerSpawn.subscribe(({ player, initialSpawn }) => {
  if (!initialSpawn) return;
  mayHave.delete(player.id); // sessão nova deste jogador: tudo pode estar na pilha
  lastMental.delete(player.id);
  system.run(() => {
    try {
      if (player.isValid) sweep(player);
    } catch (e) {
      console.warn("[Fog] spawn: " + e);
    }
  });
});

world.afterEvents.playerDimensionChange.subscribe(({ player, fromDimension }) => {
  try {
    onDimensionChange(player, fromDimension.id);
  } catch (e) {
    console.warn("[Fog] dimension change: " + e);
  }
});

world.afterEvents.playerLeave.subscribe(({ playerId }) => {
  mayHave.delete(playerId);
  lastMental.delete(playerId);
});

let sweeps = 0;
every(SWEEP_TICKS, "fog.reconcile", () => {
  const full = ++sweeps % (FULL_TICKS / SWEEP_TICKS) === 0;
  for (const player of world.getPlayers()) {
    try {
      sweep(player, full);
    } catch (e) {
      console.warn("[Fog] check: " + e);
    }
  }
}, { phase: 13 });
