// Testa o progresso das viagens na actionbar (decisão do usuário, 05/12) sem o jogo: extrai do código real o
// waitForCity/cityPercent (future_terrain.js) e os helpers TRAVEL_PROGRESS_TICKS/travelPercent/showTravelProgress
// (travel_safety.js), roda com um relógio falso e conta o que vai para o chat (sendMessage) e para a actionbar.
// Também confere que namek/hell/space usam o helper e que as chaves de texto usadas existem nas 3 línguas.
// Uso: node tools/test-travel-progress.mjs
import fs from "node:fs";
import path from "node:path";
import url from "node:url";

const ROOT = path.resolve(path.dirname(url.fileURLToPath(import.meta.url)), "..");
const SCRIPTS = path.join(ROOT, "Dragon Universe_bp", "scripts");
const read = (f) => fs.readFileSync(path.join(SCRIPTS, f), "utf8").replace(/\r\n/g, "\n");

let failed = 0;
const check = (name, ok, detail = "") => {
  console.log((ok ? "ok    " : "FALHA ") + name + (ok || !detail ? "" : " — " + detail));
  if (!ok) failed++;
};

const safety = read("travel_safety.js");
const helpers = safety.match(/export const TRAVEL_PROGRESS_TICKS[\s\S]*?(?=export const travelOrigin)/)?.[0];
if (!helpers) throw new Error("helpers de progresso não encontrados em travel_safety.js");
const future = read("future_terrain.js");
const movedCode = safety.match(/export const TRAVEL_DRIFT_LIMIT[\s\S]*?\n(?=export class TravelError)/)?.[0];
if (!movedCode) throw new Error("movedFromOrigin não encontrado em travel_safety.js");
const realMoved = new Function(movedCode.replace(/export /g, "") + "\nreturn { movedFromOrigin, TRAVEL_DRIFT_LIMIT };")();
const waitCode = future.match(/const FUTURE_WAIT_DRIFT_LIMIT[\s\S]*?\nasync function waitForCity\(entity\) \{[\s\S]*?\n}\n/)?.[0];
if (!waitCode) throw new Error("waitForCity não encontrado em future_terrain.js");

function load(env) {
  const body = `
    let cityPromise, cityActivity, cityProgress;
    const { system, movedFromOrigin, FutureCityPreservationError, reportCityDeferral, activityDetails } = env;
    const waitForCityStep = (outcome) => env.step(outcome, { get: () => cityProgress, set: (v) => { cityProgress = v; } });
    ${helpers.replace(/export /g, "")}
    ${waitCode}
    return { waitForCity, cityPercent, travelPercent, showTravelProgress, isTravelProgressShown, TRAVEL_PROGRESS_TICKS,
      start(progress, activity) { cityPromise = Promise.resolve(); cityActivity = activity; cityProgress = progress; } };`;
  return new Function("env", body)(env);
}

class FutureCityPreservationError extends Error {}
function scenario({ stages, failWith, settledAtStart = false, moved = () => false, limits = [] }) {
  const clock = { tick: 0 };
  const chat = [], bar = [], deferrals = [];
  const entity = {
    id: "-1", isValid: true, dimension: { id: "minecraft:overworld" }, location: { x: 0, y: 64, z: 0 },
    sendMessage: (m) => chat.push(m.translate),
    onScreenDisplay: { setActionBar: (m) => bar.push(m.with[0]) },
  };
  // Cada passo da espera avança 20 ticks e 1 área; as etapas vêm na ordem do prepareFutureCity.
  const plan = stages.flatMap(([stage, total]) => (total ? Array.from({ length: total + 1 }, (_, done) => ({ stage, done, total })) : [{ stage, done: 0, total: 0 }]));
  const outcome = { settled: settledAtStart, failed: false, error: undefined, waiters: new Set() };
  const activity = { serial: 0, lastTick: 0, lastChunk: "—", outcome };
  let i = 0;
  const env = {
    system: { get currentTick() { return clock.tick; } },
    movedFromOrigin: (entity, origin, limit) => (limits.push(limit), typeof moved === "function" && moved.length >= 2 ? moved(entity, origin, limit) : moved()), activityDetails: () => "", FutureCityPreservationError,
    reportCityDeferral: (e, err) => deferrals.push(err?.message),
    step: async (o, progress) => {
      clock.tick += 20; activity.lastTick = clock.tick;
      if (i < plan.length) progress.set({ ...plan[i++] });
      if (i >= plan.length) { o.settled = true; if (failWith) { o.failed = true; o.error = failWith; } }
    },
  };
  const m = load(env);
  m.start({ stage: "loading", done: 0, total: 0 }, activity);
  return { m, entity, chat, bar, deferrals, clock };
}

const pct = (s) => Number(s);
const STAGES = [["loading", 0], ["preflight", 210], ["generation", 210], ["verify", 210], ["placement", 0]];

{
  const s = scenario({ stages: STAGES });
  await s.m.waitForCity(s.entity);
  check("Futuro: o chat recebe só 2 linhas (início e pronto)", JSON.stringify(s.chat) === JSON.stringify(["dbe.future.start", "dbe.future.ready"]), JSON.stringify(s.chat));
  check("Futuro: a actionbar recebe a porcentagem várias vezes", s.bar.length > 20, String(s.bar.length));
  check("Futuro: a porcentagem nunca desce", s.bar.every((v, k) => k === 0 || pct(v) >= pct(s.bar[k - 1])), s.bar.join(" "));
  check("Futuro: começa em 0% e termina em 100%", s.bar[0] === "0" && s.bar.at(-1) === "100", s.bar[0] + " … " + s.bar.at(-1));
  check("Futuro: o argumento é só o número (o \"%\" fica na .lang), nada de '0/0' nem coordenadas", s.bar.every((v) => /^\d{1,3}$/.test(v)), s.bar.find((v) => !/^\d{1,3}$/.test(v)));
  // Um refresh a cada TRAVEL_PROGRESS_TICKS (40) com passos de 20 ticks: cerca de metade dos passos, mais o 100% final.
  const steps = 1 + 3 * 211 + 1;
  check("Futuro: uma escrita a cada 40 ticks", Math.abs(s.bar.length - (Math.ceil(steps / 2) + 1)) <= 2, s.bar.length + " para " + steps + " passos");
}
{
  // P3c (1.7.22): cancelar andando e tentar de novo na mesma preparação não repete o "começou".
  let walking = false;
  const s = scenario({ stages: STAGES, moved: () => walking });
  const first = s.m.waitForCity(s.entity);
  await Promise.resolve(); await Promise.resolve();
  walking = true;
  let cancelled = false;
  try { await first; } catch (e) { cancelled = e.playerMessage?.translate === "dbe.future.wait_cancelled"; }
  walking = false;
  await s.m.waitForCity(s.entity);
  check("Futuro: cancelar andando e tentar de novo não repete o 'começou' (1 start, 1 pronto)", cancelled &&
    JSON.stringify(s.chat) === JSON.stringify(["dbe.future.start", "dbe.future.ready"]), JSON.stringify([cancelled, s.chat]));
  const other = { ...s.entity, id: "-2", sendMessage: (m) => s.chat.push("outro:" + m.translate) };
  s.m.start({ stage: "loading", done: 0, total: 0 }, { serial: 0, lastTick: s.clock.tick, lastChunk: "—", outcome: { settled: false, waiters: new Set() } });
  s.chat.length = 0;
  const run = s.m.waitForCity(other); walking = true; try { await run; } catch {} walking = false;
  check("Futuro: numa preparação nova, outro jogador recebe o 'começou'", s.chat[0] === "outro:dbe.future.start", JSON.stringify(s.chat));
}
{
  // Falha 9 (10/12, decisão do usuário): a espera do Futuro cancela a ~3 blocos da origem; as outras viagens, 32.
  // Cada checagem da origem anda o jogador: 5 vezes parado, 5 vezes a ~2,7 blocos, depois ~3,4 blocos.
  const limits = [];
  let calls = 0, firstMoved = 0;
  const s = scenario({ stages: STAGES, limits, moved: (entity, origin, limit) => {
    calls++;
    const pos = calls <= 5 ? { x: 0, z: 0 } : calls <= 10 ? { x: 2.5, z: 1 } : { x: 3, z: 1.5 };
    const out = realMoved.movedFromOrigin({ ...entity, location: { ...entity.location, ...pos } }, origin, limit);
    if (out && !firstMoved) firstMoved = calls;
    return out;
  } });
  let cancelled = false;
  try { await s.m.waitForCity(s.entity); } catch (e) { cancelled = e.playerMessage?.translate === "dbe.future.wait_cancelled"; }
  check("Futuro: a espera usa o limite próprio de 3 blocos (não o 32 das outras viagens)", limits.length > 0 && limits.every((l) => l === 3) && realMoved.TRAVEL_DRIFT_LIMIT === 32, JSON.stringify([...new Set(limits)]));
  check("Futuro: a ~2,7 blocos continua esperando; a ~3,4 blocos cancela, 1 vez e sem 'pronto'", firstMoved === 11 && cancelled &&
    JSON.stringify(s.chat) === JSON.stringify(["dbe.future.start"]), JSON.stringify([firstMoved, cancelled, s.chat]));
  check("travel_safety: movedFromOrigin sem limite continua em 32 (outras viagens)", !realMoved.movedFromOrigin({ dimension: { id: "o" }, location: { x: 31, z: 0 } }, { dimension: "o", x: 0, z: 0 }) &&
    realMoved.movedFromOrigin({ dimension: { id: "o" }, location: { x: 33, z: 0 } }, { dimension: "o", x: 0, z: 0 }));
}
{
  const s = scenario({ stages: STAGES, settledAtStart: true });
  await s.m.waitForCity(s.entity);
  check("Futuro já pronto (2ª viagem): nenhuma mensagem", s.chat.length === 0 && s.bar.length === 0, JSON.stringify([s.chat, s.bar]));
}
{
  const s = scenario({ stages: [["loading", 0], ["preflight", 4]], failWith: new FutureCityPreservationError("adiada") });
  await s.m.waitForCity(s.entity);
  check("Futuro adiado: o adiamento continua no chat e não aparece 'pronto'", s.deferrals.length === 1 && !s.chat.includes("dbe.future.ready") && s.chat[0] === "dbe.future.start", JSON.stringify([s.chat, s.deferrals]));
}
{
  const s = scenario({ stages: [["loading", 0], ["preflight", 4]], failWith: new Error("falhou") });
  let threw = false;
  try { await s.m.waitForCity(s.entity); } catch (e) { threw = e.message === "falhou"; }
  check("Futuro com erro: o erro sobe (mensagem de falha no chat pelo chamador) e não aparece 'pronto'", threw && !s.chat.includes("dbe.future.ready"));
}
{
  const s = scenario({ stages: STAGES });
  const { cityPercent: c, travelPercent: t } = s.m;
  check("cityPercent: faixas das etapas", c({ stage: "loading", done: 0, total: 0 }) === "0" && c({ stage: "preflight", done: 210, total: 210 }) === "10" &&
    c({ stage: "generation", done: 105, total: 210 }) === "47" && c({ stage: "verify", done: 210, total: 210 }) === "98" && c({ stage: "placement", done: 210, total: 210 }) === "99");
  const s2 = scenario({ stages: STAGES });
  await s2.m.waitForCity(s2.entity);
  check("100% só no fim (ready): antes dele o máximo é 99%", s2.bar.at(-1) === "100" && s2.bar.slice(0, -1).every((v) => pct(v) <= 99), s2.bar.slice(-3).join(" "));
  check("travelPercent: limites (0/0, acima do total)", t(0, 0) === "0" && t(3, 9) === "33" && t(12, 9) === "100" && t(-1, 9) === "0");
  let threw = false;
  try { s.m.showTravelProgress({ onScreenDisplay: { setActionBar() { throw new Error("saiu"); } } }, "k", "1"); s.m.showTravelProgress(undefined, "k", "1"); } catch { threw = true; }
  check("showTravelProgress: jogador que saiu não lança", !threw);
}

// k1 (core/21_menus.js), HUD de texto na actionbar a cada 20 ticks: com missão ativa ele escrevia por cima da %.
{
  const menus = fs.readFileSync(path.join(SCRIPTS, "core", "21_menus.js"), "utf8").replace(/\r\n/g, "\n");
  const k1Code = menus.match(/\nfunction k1\(sG\) \{[\s\S]*?\n}\n(?=var k2)/)?.[0];
  check("21_menus.js: k1 encontrado", !!k1Code);
  const clock = { tick: 1000 };
  const m = load({ system: { get currentTick() { return clock.tick; } } });
  const k1 = new Function("kG", "duIsTravelProgressShown", k1Code + "\nreturn k1;")({ TRAINING_HUD_ACTIONBAR: false }, m.isTravelProgressShown);
  const bar = [];
  const player = { id: "7", onScreenDisplay: { setActionBar: (v) => bar.push(v) } };
  const other = { id: "8", onScreenDisplay: { setActionBar: (v) => bar.push(["outro", v]) } };
  const dbe = (p) => ({ player: p, concentrationTraining: { isTraining: false }, kiSense: { canSenseKi: false }, title: { reloadTitles() {} },
    quests: { getActiveQuests: () => [{}], describeQuests: () => ({ rawtext: [{ text: "missão" }] }) } });
  k1(dbe(player));
  check("k1 com missão ativa e sem viagem: escreve a missão", bar.length === 1 && Array.isArray(bar[0]));
  bar.length = 0;
  m.showTravelProgress(player, "dbe.future.progress", "37");
  for (let t = 0; t < 3; t++) { clock.tick += 20; k1(dbe(player)); k1(dbe(other)); } // ticks +20, +40, +60
  check("k1 com missão ativa durante a %: não escreve para quem viaja (só a %)", bar.length === 4 && bar[0].with?.[0] === "37" && bar.slice(1).every((v) => v[0] === "outro"), JSON.stringify(bar));
  bar.length = 0;
  clock.tick += 20; k1(dbe(player));
  check("k1 volta a escrever 2 intervalos (80 ticks) depois da última %", bar.length === 1, String(bar.length));
}

// namek/hell/space: o aviso de progresso vai pelo helper, nunca pelo chat.
for (const f of ["namek_dimension.js", "hell_dimension.js", "space_planets.js"]) {
  const src = read(f);
  check(f + ": usa showTravelProgress com dbe.space.progress", /showTravelProgress\(player, "dbe\.space\.progress", travelPercent\(/.test(src));
  check(f + ": dbe.space.progress não vai mais para o chat", !/sendMessage\([^)]*dbe\.space\.progress/.test(src));
}

// Chaves: as usadas existem nas 3 línguas com 1 argumento; as antigas de progresso do Futuro sumiram.
for (const lang of ["pt_BR", "en_US", "es_ES"]) {
  const text = fs.readFileSync(path.join(ROOT, "Dragon Universe_rp", "texts", lang + ".lang"), "utf8");
  const get = (k) => text.match(new RegExp("^" + k.replace(/\./g, "\\.") + "=(.*)$", "m"))?.[1];
  // "%s%%": o número vem no argumento e o "%" é escrito escapado na própria .lang (com "%" no argumento, o jogo o descartava).
  for (const k of ["dbe.future.progress", "dbe.space.progress"]) check(lang + ": " + k + " com 1 \"%s%%\" e nenhum outro %", (get(k)?.match(/%s/g) ?? []).length === 1 && (get(k) ?? "").includes("%s%%") && !/%(?!s|%)/.test((get(k) ?? "").replace("%s%%", "")), get(k));
  for (const k of ["dbe.future.start", "dbe.future.ready"]) check(lang + ": " + k + " existe", !!get(k));
  check(lang + ": sem dbe.future.progress.<etapa>", !/^dbe\.future\.progress\./m.test(text));
}

console.log(failed ? "\n" + failed + " falha(s)." : "\nTudo certo.");
process.exit(failed ? 1 : 0);
