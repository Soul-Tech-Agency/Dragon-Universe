// Testa o envio do HUD de treino (CONTRATO §11.3, contrato da Engrenagem c494a31): um subtítulo de 1 linha por valor
// (conc_v0..v4, phys_v0..v2, ment_v0), "§r" + valor, só o que mudou, o tempo antes dos outros, e "§r" em todos no fim.
// Roda o updateHud real de cada treino com um título falso e, no fim, a fila real do hv (core/13) com o ritmo do k1
// (reloadTitles a cada 20 ticks) para medir quanto o tempo da Concentração atrasa, ver que nenhum valor fica preso e que
// só 1 reloadTitles fica vivo por vez (antes eles se acumulavam sem fim).
// Uso: node tools/test-training-hud.mjs
import fs from "node:fs";
import path from "node:path";
import url from "node:url";

const ROOT = path.resolve(path.dirname(url.fileURLToPath(import.meta.url)), "..");
const SCRIPTS = path.join(ROOT, "Dragon Universe_bp", "scripts");
const read = (f) => fs.readFileSync(path.join(SCRIPTS, f), "utf8").replace(/\r\n/g, "\n");
let failed = 0;
const check = (name, ok, detail = "") => { console.log((ok ? "ok    " : "FALHA ") + name + (ok || !detail ? "" : " — " + detail)); if (!ok) failed++; };
const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);

const NAMES = { conc: ["conc_v0", "conc_v1", "conc_v2", "conc_v3", "conc_v4"], phys: ["phys_v0", "phys_v1", "phys_v2"], ment: ["ment_v0"] };
const FILES = { conc: "training/concentration.js", phys: "training/physical.js", ment: "training/mental.js" };
const SRC = Object.fromEntries(Object.entries(FILES).map(([k, f]) => [k, read(f)]));

// --- estático: train_vals saiu; os nomes batem com o RP quando o RP já tem o formato novo
for (const [k, src] of Object.entries(SRC)) check(FILES[k] + ": sem train_vals", !src.includes("train_vals"));
const rp = fs.readFileSync(path.join(ROOT, "Dragon Universe_rp", "ui", "du2", "du2_training_hud.json"), "utf8");
if (rp.includes('"conc_v0:"')) {
  const inRp = [...new Set(rp.match(/"(?:conc|phys|ment)_v\d:"/g))].map((s) => s.slice(1, -2)).sort();
  check("RP: os 9 nomes, cada um uma vez como $update_string", same(inRp, Object.values(NAMES).flat().sort()) && !rp.includes('"train_vals:"'), inRp.join(" "));
} else console.log("--    RP ainda com train_vals (o JSON novo está em agent/menus c494a31): checagem dos nomes no RP pulada");

// --- o código real: helpers + updateHud de cada arquivo
const between = (src, start) => {
  const a = src.indexOf(start);
  if (a < 0) throw new Error("não achei " + start);
  let i = src.indexOf("{", a), depth = 0;
  for (; i < src.length; i++) { if (src[i] === "{") depth++; else if (src[i] === "}" && --depth === 0) break; }
  return src.slice(src.indexOf("{", a) + 1, i);
};
const helpers = (src) => src.match(/function sendHudValues[\s\S]*?\n}\n[\s\S]*?function clearHudValues[\s\S]*?\n}\n/)?.[0] ?? fail("sendHudValues/clearHudValues não encontrados");
const fail = (msg) => { console.log("FALHA " + msg); process.exit(1); };
for (const [k, src] of Object.entries(SRC)) check(FILES[k] + ": helpers iguais aos da Concentração", helpers(src) === helpers(SRC.conc));
const formatTicks = new Function(SRC.ment.match(/export const formatTicks = [\s\S]*?\n};\n/)[0].replace("export ", "") + "return formatTicks;")();
const method = (k, name) => new Function("formatTicks", "system", helpers(SRC[k]) + "return function () {" + between(SRC[k], name + "() {") + "};")(formatTicks, { currentTick: 0 });
const recorder = () => { const calls = [], fast = []; return { calls, fast, setTitle() {}, setSubtitle: (n, v, f) => (calls.push([n, v]), f && fast.push(n)) }; };
const noBreaks = (calls) => calls.every(([, v]) => typeof v === "string" && v.startsWith("§r") && !/[\r\n]/.test(v));

{ // Concentração
  const t = recorder(), session = { ticksLeft: 1800, hudSent: {} };
  const self = { session, config: { MAX_REWARD: 10, MAX_ATTEMPTS: 5 }, pace: 0, rewardAmount: 0, remainingAttempts: 3, score: 0, combo: 0, dbePlayer: { title: t } };
  const hud = method("conc", "updateHud").bind(self);
  hud();
  check("conc: o início manda os 5, o tempo primeiro", same(t.calls, [["conc_v4", "§r90s"], ["conc_v0", "§r0"], ["conc_v1", "§r0/10"], ["conc_v2", "§r3/5"], ["conc_v3", "§rx0"]]), JSON.stringify(t.calls));
  check("conc: só o tempo vai marcado como rápido", same(t.fast, ["conc_v4"]), JSON.stringify(t.fast));
  t.calls.length = 0; hud();
  check("conc: sem mudança, nada", t.calls.length === 0, JSON.stringify(t.calls));
  session.ticksLeft = 1780; hud();
  check("conc: passou 1 s, só o tempo (segundos inteiros)", same(t.calls, [["conc_v4", "§r89s"]]), JSON.stringify(t.calls));
  t.calls.length = 0; session.ticksLeft = 1779; hud();
  check("conc: dentro do mesmo segundo, nada", t.calls.length === 0, JSON.stringify(t.calls));
  t.calls.length = 0; self.score = 5; self.rewardAmount = 1; self.combo = 5; hud();
  check("conc: acerto manda só pontos, prêmio e combo", same(t.calls, [["conc_v0", "§r5"], ["conc_v1", "§r1/10"], ["conc_v3", "§rx5"]]), JSON.stringify(t.calls));
  check("conc: 1 linha, com §r", noBreaks(t.calls));
  const fin = between(SRC.conc, "finish(sG) {");
  check("conc: o fim limpa conc_v0..v4 com §r", /clearHudValues\(sK, "conc_v", 5\)/.test(fin));
}
{ // Flexões
  const t = recorder(), s = { reps: 0, goal: 30, state: "up", lastInput: 0, hudSent: {}, lastStamina: 10 };
  const self = { session: s, config: { DAILY_SERIES: 3, AFK_TICKS: 200 }, seriesDone: 1, dbePlayer: { title: t, stamina: { currentValue: 1, maxValue: 1 } } };
  const src = between(SRC.phys, "updateHud() {");
  let now = 0;
  const hud = () => new Function("system", helpers(SRC.phys) + src).call(self, { currentTick: now });
  hud();
  check("phys: o início manda os 3, o AFK primeiro, \"–\" longe do limite", same(t.calls, [["phys_v2", "§r–"], ["phys_v0", "§r0/30"], ["phys_v1", "§r1/3"]]), JSON.stringify(t.calls));
  t.calls.length = 0; now = 120; hud();
  check("phys: perto do AFK, só o phys_v2 em segundos", same(t.calls, [["phys_v2", "§r4s"]]), JSON.stringify(t.calls));
  t.calls.length = 0; now = 0; s.reps = 1; hud();
  check("phys: repetição manda a contagem e o AFK volta a \"–\"", same(t.calls, [["phys_v2", "§r–"], ["phys_v0", "§r1/30"]]), JSON.stringify(t.calls));
  check("phys: 1 linha, com §r", noBreaks(t.calls));
  check("phys: o fim limpa phys_v0..v2 com §r", /clearHudValues\(p\.title, "phys_v", 3\)/.test(between(SRC.phys, "finish(outcome) {")));
}
{ // Mental
  const t = recorder(), titles = [], s = { ticks: 0, hudSent: {}, lastHp: undefined, replica: undefined };
  t.setTitle = (k, v) => titles.push(k + ":" + v);
  const self = { session: s, config: { TIME_LIMIT_TICKS: 3600 }, dbePlayer: { title: t } };
  const hud = method("ment", "updateHud").bind(self);
  hud();
  check("ment: o início manda ment_v0 com o tempo cheio", same(t.calls, [["ment_v0", "§r" + formatTicks(3600)]]), JSON.stringify(t.calls));
  check("ment: na contagem (sem réplica) a barra do chefe não vai", !titles.some((x) => x.startsWith("ment_boss_hp")), JSON.stringify(titles));
  s.replica = {}; hud();
  check("ment: a réplica nasceu, a barra vai cheia", same(titles, ["ment_boss_hp:10;"]), JSON.stringify(titles));
  t.calls.length = 0; s.ticks = 5; hud(); s.ticks = 10; hud(); s.ticks = 20; hud();
  check("ment: o tempo muda 1 vez por segundo", t.calls.length === 1 && t.calls[0][0] === "ment_v0", JSON.stringify(t.calls));
  check("ment: o start chama o updateHud (o valor da sessão anterior não fica na contagem)", /setTitle\("train_hud", "ment;"\);\n\s*this\.updateHud\(\)/.test(SRC.ment));
  check("ment: o fim limpa ment_v0 com §r", /clearHudValues\(p\.title, "ment_v", 1\)/.test(between(SRC.ment, "finish(outcome) {")));
}

// --- fila real do hv com o ritmo do k1: atraso do tempo da Concentração e nenhum valor preso
async function queueRun(extraNames) {
  const core = fs.readFileSync(path.join(SCRIPTS, "core", "13_ki_attack_hud_level.js"), "utf8").replace(/\r\n/g, "\n");
  let tick = 0, nextId = 1;
  const intervals = new Map(), waiters = [];
  const hq = {
    runInterval(fn, n) { const id = nextId++; intervals.set(id, { fn, n, next: tick + n }); return id; },
    clearRun(id) { intervals.delete(id); },
    waitTicks(n) { return new Promise((r) => waiters.push({ at: tick + n, r })); },
  };
  const Hv = new Function("hq", core.match(/var hv = class \{[\s\S]*?\n\};\n/)[0].replace("var hv =", "return"))(hq);
  const display = {}, shownAt = [];
  const title = new Hv({ isValid: true, setTitle() {}, updateSubtitle(s) { const i = s.indexOf(":"); if (i > 0) display[s.slice(0, i)] = s.slice(i + 1); shownAt.push(tick); } });
  const self = { session: { ticksLeft: 1800, hudSent: {} }, config: { MAX_REWARD: 10, MAX_ATTEMPTS: 5 }, pace: 0, rewardAmount: 0, remainingAttempts: 3, score: 0, combo: 0, dbePlayer: { title } };
  const hud = method("conc", "updateHud").bind(self);
  const flush = () => new Promise((r) => setImmediate(r));
  for (const k of ["health_bar_value", "ki_bar_value", "zeni_value", ...extraNames]) title.setSubtitle(k, "§r1");
  // treinos anteriores na mesma sessão: o fim deles (clearHudValues real) tira os nomes do mapa do hv
  for (const k of ["phys", "ment"]) if (extraNames.some((n) => n.startsWith(k + "_v")))
    new Function(helpers(SRC[k]) + "return clearHudValues;")()(title, k + "_v", NAMES[k].length);
  const history = [], history0 = []; // [tick, texto] do tempo (conc_v4) e dos pontos (conc_v0)
  let maxLag = 0, maxLag0 = 0, live = 0, maxLive = 0, maxMap = 0;
  const START = 100, END = START + 1800;
  for (tick = 1; tick <= END + 400; tick++) {
    for (const w of waiters.splice(0)) if (w.at <= tick) w.r(); else waiters.push(w);
    await flush();
    if (tick % 20 === 0) (live++, title.reloadTitles().finally(() => live--)); // k1
    if (tick % 7 === 0 && tick <= END) title.setSubtitle("ki_bar_value", "§r" + tick); // ki subindo
    if (tick >= START && tick < END) {
      self.session.ticksLeft = END - tick;
      if (tick % 37 === 0) self.score++, (self.combo = self.score % 4), (self.rewardAmount = Math.floor(self.score / 5));
      if (tick === START || tick % 20 === 0 || tick % 37 === 0) hud();
      const v = self.session.hudSent[4];
      if (history.at(-1)?.[1] !== v) history.push([tick, v]);
      const v0 = self.session.hudSent[0];
      if (history0.at(-1)?.[1] !== v0) history0.push([tick, v0]);
      maxMap = Math.max(maxMap, title.currentSubtitlesMap.size);
    }
    if (tick === END) {
      const fn = new Function(helpers(SRC.conc) + "return clearHudValues;")();
      fn(title, "conc_v", 5); history.push([tick, "§r"]);
    }
    await flush();
    for (const [id, iv] of [...intervals]) if (iv.next <= tick && intervals.has(id)) (iv.next = tick + iv.n), iv.fn();
    await flush();
    maxLive = Math.max(maxLive, live); // depois dos microtasks: o reload que só retorna já saiu da conta
    if (tick > START + 40 && tick <= END) { // quanto tempo faz que o valor na tela já foi trocado no script
      const i = history.findIndex(([, v]) => v === display.conc_v4);
      if (i >= 0 && i < history.length - 1) maxLag = Math.max(maxLag, tick - history[i + 1][0]);
      const j = history0.findIndex(([, v]) => v === display.conc_v0);
      if (j >= 0 && j < history0.length - 1) maxLag0 = Math.max(maxLag0, tick - history0[j + 1][0]);
    }
  }
  const stuck = Object.keys(title.currentSubtitlesMap ? Object.fromEntries(title.currentSubtitlesMap) : {}).filter((k) => title.currentSubtitlesMap.get(k) !== k + ":" + display[k]);
  const leftover = [...title.currentSubtitlesMap.keys()].filter((k) => /^(conc|phys|ment)_v\d$/.test(k));
  return { maxLag, maxLag0, maxMap, leftover, maxLive, stuck, pendingReloads: waiters.length, cleared: NAMES.conc.every((n) => display[n] === "§r") };
}
for (const [label, extra] of [["jogador novo (vida, ki, zeni + 5)", []], ["já fez flexões e mental (+ phys_v0..2, ment_v0)", [...NAMES.phys, ...NAMES.ment]]]) {
  const r = await queueRun(extra);
  console.log("--    fila do hv, " + label + ": o tempo da Concentração atrasa até " + r.maxLag + " ticks (" + (r.maxLag / 20).toFixed(2) + " s); reloadTitles vivos ao mesmo tempo: no máximo " + r.maxLive + ", esperando no fim: " + r.pendingReloads + "; pontos (não rápido) até " + r.maxLag0 + " ticks; nomes no mapa do hv: até " + r.maxMap);
  check("fila do hv (" + label + "): durante o treino o mapa do hv tem só vida, ki, zeni e os 5 da Concentração", r.maxMap === 8, String(r.maxMap));
  check("fila do hv (" + label + "): depois do fim nenhum nome de treino fica no mapa do hv", r.leftover.length === 0, r.leftover.join(" "));
  check("fila do hv (" + label + "): no máximo 1 reloadTitles vivo em 2000 ticks", r.maxLive <= 1 && r.pendingReloads <= 1, r.maxLive + " / " + r.pendingReloads);
  check("fila do hv (" + label + "): nenhum valor preso no fim", r.stuck.length === 0, r.stuck.join(" "));
  check("fila do hv (" + label + "): o fim deixa conc_v0..v4 em §r", r.cleared);
  check("fila do hv (" + label + "): o tempo (rápido) atrasa no máximo 1 passo da fila (5 ticks)", r.maxLag <= 5, String(r.maxLag));
}

console.log(failed ? "\n" + failed + " falha(s)." : "\nTudo certo.");
process.exit(failed ? 1 : 0);
