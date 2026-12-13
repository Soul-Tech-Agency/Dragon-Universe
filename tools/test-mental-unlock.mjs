// Testa a opção (b) do item 8 do teste de 11/12 (training/mental.js): depois de vencer uma dificuldade de um chefe, a
// recarga mental:<chefe> não bloqueia a 1ª vitória da OUTRA dificuldade; repetir uma dificuldade já vencida continua
// bloqueado pela recarga (boss_today) e pelo limite do dia (daily_limit). A recarga conta da 1ª vitória do dia: uma 1ª
// vitória na outra dificuldade não a empurra para frente. Save sem mudança (mesmas chaves).
// Roda o blockedReason de verdade, extraído do arquivo, com o jogador simulado. Uso: node tools/test-mental-unlock.mjs
import fs from "node:fs";
import path from "node:path";
import url from "node:url";

const ROOT = path.resolve(path.dirname(url.fileURLToPath(import.meta.url)), "..");
const src = fs.readFileSync(path.join(ROOT, "Dragon Universe_bp", "scripts", "training", "mental.js"), "utf8").replace(/\r\n/g, "\n");
let failed = 0;
const check = (name, ok, detail = "") => { console.log((ok ? "ok    " : "FALHA ") + name + (ok || !detail ? "" : " — " + detail)); if (!ok) failed++; };

const body = src.match(/\n  blockedReason\(bossId, difficulty\) \{\n([\s\S]*?)\n  \}\n/)?.[1];
if (!body) throw new Error("blockedReason não encontrado em mental.js");
const BOSS = "dbe:raditz";
const blockedReason = new Function("BOSS_IDS", "bossCooldown", "cT", "bossId", "difficulty", body);

// jogador simulado: cooldowns por nome, clears do chefe, vitórias repetidas de hoje
function scene({ clears = {}, bossCdActive = false, daily = 0 }) {
  const cds = new Map();
  if (bossCdActive) cds.set("mental:" + BOSS, { isExpired: () => false });
  const self = {
    dbePlayer: {
      player: {},
      cooldowns: { getCooldown: (k) => cds.get(k) },
      isKnockedOut: false,
      getCurrentFusion: () => undefined,
      tasks: { getActiveTasksByType: () => [] },
    },
    config: { DAILY_REPEATS: 3 },
    active: false,
    dailyDone: daily,
    isUnlocked: () => true,
    clearsOf: () => ({ memory: 0, challenge: 0, best: 0, ...clears }),
  };
  return (difficulty) => blockedReason.call(self, [BOSS], (id) => "mental:" + id, { inTournament: () => false }, BOSS, difficulty);
}

// venceu Memória hoje (1ª vez); Desafio nunca vencido
let r = scene({ clears: { memory: 1 }, bossCdActive: true });
check("Memória vencida hoje: Desafio (1ª vitória) liberado", r("challenge") === undefined, String(r("challenge")));
check("Memória vencida hoje: repetir Memória bloqueado (boss_today)", r("memory") === "boss_today", String(r("memory")));
// o inverso
r = scene({ clears: { challenge: 1 }, bossCdActive: true });
check("Desafio vencido hoje: Memória (1ª vitória) liberada", r("memory") === undefined, String(r("memory")));
check("Desafio vencido hoje: repetir Desafio bloqueado (boss_today)", r("challenge") === "boss_today", String(r("challenge")));
// as duas vencidas, recarga ativa: nada liberado (a tela mostra o aviso, como antes)
r = scene({ clears: { memory: 1, challenge: 1 }, bossCdActive: true });
check("as duas vencidas e recarga ativa: as duas bloqueadas", r("memory") === "boss_today" && r("challenge") === "boss_today", r("memory") + " " + r("challenge"));
// recarga vencida: repetir volta, mas o limite do dia continua valendo; a 1ª vitória não conta no limite
r = scene({ clears: { memory: 1 }, bossCdActive: false, daily: 3 });
check("sem recarga e limite do dia cheio: repetir Memória = daily_limit", r("memory") === "daily_limit", String(r("memory")));
check("sem recarga e limite do dia cheio: 1ª vitória do Desafio liberada", r("challenge") === undefined, String(r("challenge")));
r = scene({ clears: { memory: 1 }, bossCdActive: false, daily: 0 });
check("sem recarga e sem limite: repetir Memória liberado", r("memory") === undefined, String(r("memory")));
// os outros bloqueios continuam na frente
r = scene({ clears: { memory: 1 }, bossCdActive: true });
check("busy continua antes da recarga", blockedReason.call({ ...{ dbePlayer: { cooldowns: { getCooldown: () => undefined } }, active: true, isUnlocked: () => true, clearsOf: () => ({}) } },
  [BOSS], (id) => "mental:" + id, { inTournament: () => false }, BOSS, "challenge") === "busy");

// fim por vitória: a recarga só é marcada se não houver uma ativa (conta da 1ª vitória do dia)
const win = src.match(/\n    const bossCd = p\.cooldowns\.getCooldown\(bossCooldown\(s\.bossId\)\);\n    if \(!bossCd \|\| bossCd\.isExpired\(\)\) p\.cooldowns\.setCooldown\(bossCooldown\(s\.bossId\), c\.BOSS_COOLDOWN_TICKS, "absolute_time"\);\n/);
check("vitória: setCooldown do chefe só sem recarga ativa", !!win);
check("vitória: nenhum outro setCooldown do chefe", (src.match(/setCooldown\(bossCooldown\(/g) ?? []).length === 1);
// save: as mesmas chaves (v, clears, daily) e a mesma SAVE_KEY
check("save sem mudança: { v: 1, clears, daily }", /this\.data = \{ v: 1, clears: \{\}, daily: 0, \.\.\.saved \};/.test(src));

// tela de confirmação (core/21_menus.js, botão 6): com só uma bloqueada, o aviso diz qual e por quê (nit do Arquiteto)
const menus = fs.readFileSync(path.join(ROOT, "Dragon Universe_bp", "scripts", "core", "21_menus.js"), "utf8").replace(/\r\n/g, "\n");
const six = menus.match(/this\.addButton\(\n\s+sM && sN \? (.+)\n\s+: sR \? (.+)\n\s+: "",\n\s+noop,\n\s+\); \/\/ 6\n/);
check("confirmação: botão 6 com as duas bloqueadas = só o motivo", !!six && six[1].includes('"ui.dbe.training.mental.blocked." + sR'));
check("confirmação: botão 6 com uma bloqueada = nome da dificuldade + motivo",
  !!six && six[2].includes('"ui.dbe.training.mental." + (sM ? "memory" : "challenge")') && six[2].includes('"ui.dbe.training.mental.blocked." + sR'));
const langs = ["pt_BR", "en_US", "es_ES"].map((l) => fs.readFileSync(path.join(ROOT, "Dragon Universe_rp", "texts", l + ".lang"), "utf8"));
check("chaves memory/challenge/blocked.boss_today/daily_limit nas 3 línguas",
  langs.every((t) => ["memory", "challenge", "blocked.boss_today", "blocked.daily_limit"].every((k) => t.includes("ui.dbe.training.mental." + k + "="))));

console.log(failed ? "\n" + failed + " falha(s)." : "\nTudo certo.");
process.exit(failed ? 1 : 0);
