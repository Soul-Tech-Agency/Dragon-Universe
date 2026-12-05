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
const helpers = safety.match(/export const TRAVEL_PROGRESS_TICKS[\s\S]*?\n}\n/)?.[0];
if (!helpers) throw new Error("helpers de progresso não encontrados em travel_safety.js");
const future = read("future_terrain.js");
const waitCode = future.match(/const CITY_STAGE_SPAN[\s\S]*?\nasync function waitForCity\(entity\) \{[\s\S]*?\n}\n/)?.[0];
if (!waitCode) throw new Error("waitForCity não encontrado em future_terrain.js");

function load(env) {
  const body = `
    let cityPromise, cityActivity, cityProgress;
    const { system, movedFromOrigin, FutureCityPreservationError, reportCityDeferral, activityDetails } = env;
    const waitForCityStep = (outcome) => env.step(outcome, { get: () => cityProgress, set: (v) => { cityProgress = v; } });
    ${helpers.replace(/export /g, "")}
    ${waitCode}
    return { waitForCity, cityPercent, travelPercent, showTravelProgress, TRAVEL_PROGRESS_TICKS,
      start(progress, activity) { cityPromise = Promise.resolve(); cityActivity = activity; cityProgress = progress; } };`;
  return new Function("env", body)(env);
}

class FutureCityPreservationError extends Error {}
function scenario({ stages, failWith, settledAtStart = false }) {
  const clock = { tick: 0 };
  const chat = [], bar = [], deferrals = [];
  const entity = {
    isValid: true, dimension: { id: "minecraft:overworld" }, location: { x: 0, y: 64, z: 0 },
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
    movedFromOrigin: () => false, activityDetails: () => "", FutureCityPreservationError,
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

const pct = (s) => Number(s.replace("%", ""));
const STAGES = [["loading", 0], ["preflight", 210], ["generation", 210], ["verify", 210], ["placement", 0]];

{
  const s = scenario({ stages: STAGES });
  await s.m.waitForCity(s.entity);
  check("Futuro: o chat recebe só 2 linhas (início e pronto)", JSON.stringify(s.chat) === JSON.stringify(["dbe.future.start", "dbe.future.ready"]), JSON.stringify(s.chat));
  check("Futuro: a actionbar recebe a porcentagem várias vezes", s.bar.length > 20, String(s.bar.length));
  check("Futuro: a porcentagem nunca desce", s.bar.every((v, k) => k === 0 || pct(v) >= pct(s.bar[k - 1])), s.bar.join(" "));
  check("Futuro: começa em 0% e termina em 100%", s.bar[0] === "0%" && s.bar.at(-1) === "100%", s.bar[0] + " … " + s.bar.at(-1));
  check("Futuro: nada de '0/0' nem coordenadas", s.bar.every((v) => /^\d{1,3}%$/.test(v)), s.bar.find((v) => !/^\d{1,3}%$/.test(v)));
  // Um refresh a cada TRAVEL_PROGRESS_TICKS (40) com passos de 20 ticks: cerca de metade dos passos, mais o 100% final.
  const steps = 1 + 3 * 211 + 1;
  check("Futuro: uma escrita a cada 40 ticks", Math.abs(s.bar.length - (Math.ceil(steps / 2) + 1)) <= 2, s.bar.length + " para " + steps + " passos");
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
  check("cityPercent: faixas das etapas", c({ stage: "loading", done: 0, total: 0 }) === "0%" && c({ stage: "preflight", done: 210, total: 210 }) === "10%" &&
    c({ stage: "generation", done: 105, total: 210 }) === "47%" && c({ stage: "verify", done: 210, total: 210 }) === "98%" && c({ stage: "placement", done: 210, total: 210 }) === "100%");
  check("travelPercent: limites (0/0, acima do total)", t(0, 0) === "0%" && t(3, 9) === "33%" && t(12, 9) === "100%" && t(-1, 9) === "0%");
  let threw = false;
  try { s.m.showTravelProgress({ onScreenDisplay: { setActionBar() { throw new Error("saiu"); } } }, "k", "1%"); s.m.showTravelProgress(undefined, "k", "1%"); } catch { threw = true; }
  check("showTravelProgress: jogador que saiu não lança", !threw);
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
  for (const k of ["dbe.future.progress", "dbe.space.progress"]) check(lang + ": " + k + " com 1 %s", (get(k)?.match(/%s/g) ?? []).length === 1, get(k));
  for (const k of ["dbe.future.start", "dbe.future.ready"]) check(lang + ": " + k + " existe", !!get(k));
  check(lang + ": sem dbe.future.progress.<etapa>", !/^dbe\.future\.progress\./m.test(text));
}

console.log(failed ? "\n" + failed + " falha(s)." : "\nTudo certo.");
process.exit(failed ? 1 : 0);
