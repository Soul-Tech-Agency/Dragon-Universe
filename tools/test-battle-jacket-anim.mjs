// Simula os animation controllers do Battle Jacket (RP) com as variáveis do pre_animation do client entity.
// Cenário 1 (dash): aura ligada e andando o tempo todo, com um golpe por segundo (v.attack_time > 0 por 0,3 s).
//   Conta quantas vezes o move_controller sai do dash. Esperado: 0 (antes do fix, 1 por golpe).
// Cenário 2 (carga): dbe:charging_attack = 3 por 1 s, -1 por 5 ticks (disparo) e depois 0.
//   Esperado: default -> charge -> release -> default, segurando a pose ~0,5 s depois do disparo.
// Cenário 3 (bola): o bone kiBall de geometry.battle_jacket_ki_ball fica a menos de 1 bloco (16 px) da leftHand.
// Uso: node tools/test-battle-jacket-anim.mjs [--ref <commit>]   (sem --ref, lê a árvore de trabalho)
import { execFileSync } from "node:child_process";
import fs from "node:fs";
import path from "node:path";
import { RP, stripJsonComments } from "./lib/common.mjs";

const refIdx = process.argv.indexOf("--ref");
const ref = refIdx > 0 ? process.argv[refIdx + 1] : null;
const ENTITY = "entity/opponents/advanced_enemies/battle_jacket.entity.json";
const CTRLS = "animation_controllers/opponents/battle_jacket.animation_controllers.json";
const read = (rel) => {
  if (!ref) return fs.readFileSync(path.join(RP, rel), "utf8");
  return execFileSync("git", ["show", `${ref}:${path.basename(RP)}/${rel}`], { cwd: path.dirname(RP) }).toString();
};
const json = (rel) => JSON.parse(stripJsonComments(read(rel)));

const desc = json(ENTITY)["minecraft:client_entity"].description;
const ctrls = json(CTRLS).animation_controllers;

// Molang mínimo (só o que estes arquivos usam) traduzido para JS.
const toJs = (e) =>
  e
    .replace(/;\s*$/, "")
    .replace(/q(?:uery)?\.property\('([^']+)'\)/g, (_, p) => `P[${JSON.stringify(p)}]`)
    .replace(/q(?:uery)?\.([a-z_]+)/g, "Q.$1")
    .replace(/v(?:ariable)?\.([a-z_][a-z0-9_]*)/g, "V.$1");
const num = (x) => (typeof x === "boolean" ? (x ? 1 : 0) : Number(x) || 0);
const evalM = (e, ctx) => num(new Function("P", "Q", "V", `return (${toJs(e)});`)(ctx.P, ctx.Q, ctx.V));
const pre = (desc.scripts.pre_animation || []).filter((l) => /^v\.(is_attacking|is_idle|is_sprinting|is_walking|charging_attack)\s*=/.test(l));
const runPre = (ctx) => {
  for (const l of pre) {
    const [, name, expr] = l.match(/^v\.([a-z_]+)\s*=\s*(.*)$/);
    ctx.V[name] = evalM(expr, ctx);
  }
};

function sim(ctrlId, frames) {
  const c = ctrls[ctrlId];
  if (!c) return null;
  let state = c.initial_state || "default", since = 0;
  const log = [];
  frames.forEach((ctx, i) => {
    runPre(ctx);
    ctx.Q.state_time = (i - since) / 20;
    for (const t of c.states[state].transitions || []) {
      const [to, cond] = Object.entries(t)[0];
      if (evalM(cond, ctx)) { log.push({ t: i / 20, from: state, to }); state = to; since = i; break; }
    }
  });
  return log;
}

let fail = 0;
// Cenário 1
const dashFrames = [];
for (let i = 0; i < 200; i++) {
  const t = i / 20, phase = t % 1;
  dashFrames.push({ P: { "dbe:aura_boost": 1, "dbe:charging_attack": 0 }, Q: { ground_speed: 0.3 }, V: { attack_time: phase < 0.3 && t >= 1 ? phase / 0.3 : 0 } });
}
const moveLog = sim("controller.animation.battle_jacket.move", dashFrames);
const leftDash = moveLog.filter((x) => x.from === "dash").length;
const golpes = 9;
console.log(`move_controller: ${moveLog.length} troca(s) em 10 s com ${golpes} golpes; saídas do dash: ${leftDash}`);
for (const x of moveLog.slice(0, 6)) console.log(`  ${x.t.toFixed(2)} s: ${x.from} -> ${x.to}`);
if (leftDash !== 0) { console.log("  FALHOU: o dash pisca a cada golpe"); fail++; } else console.log("  ok: o dash não sai durante os golpes");

// Cenário 2
const chargeFrames = [];
for (let i = 0; i < 60; i++) {
  const ca = i < 5 ? 0 : i < 25 ? 3 : i < 30 ? -1 : 0;
  chargeFrames.push({ P: { "dbe:aura_boost": 0, "dbe:charging_attack": ca }, Q: { ground_speed: 0 }, V: { attack_time: 0 } });
}
const chargeLog = sim("controller.animation.battle_jacket.charge", chargeFrames);
if (!chargeLog) { console.log("charge_controller: não existe"); fail++; }
else {
  const seq = chargeLog.map((x) => x.to).join(" -> ");
  console.log(`charge_controller: default -> ${seq}`);
  for (const x of chargeLog) console.log(`  ${x.t.toFixed(2)} s: ${x.from} -> ${x.to}`);
  const back = chargeLog.find((x) => x.from === "release" && x.to === "default");
  if (seq !== "charge -> release -> default" || !back || back.t < 1.7) { console.log("  FALHOU: sequência ou tempo de pose inesperados"); fail++; }
  else console.log(`  ok: pose segura ${(back.t - 1.25).toFixed(2)} s depois do disparo`);
}
// Cenário 3
try {
  const g = json("models/entity/opponents/battle_jacket_ki_ball.geo.json")["minecraft:geometry"].find((x) => x.description.identifier === "geometry.battle_jacket_ki_ball");
  const B = Object.fromEntries(g.bones.map((b) => [b.name, b]));
  const main = json("models/entity/opponents/battle_jacket.geo.json")["minecraft:geometry"][0];
  const M = Object.fromEntries(main.bones.map((b) => [b.name, b]));
  const ball = B.kiBall, cubes = ball.cubes;
  const center = [0, 1, 2].map((k) => (Math.min(...cubes.map((c) => c.origin[k])) + Math.max(...cubes.map((c) => c.origin[k] + c.size[k]))) / 2);
  const d = Math.hypot(...center.map((v, k) => v - M.leftHand.pivot[k]));
  const same = ["root", "waist", "body", "leftShoulder", "leftArm", "leftForearm", "leftHand"].every((n) => B[n] && JSON.stringify([B[n].parent, B[n].pivot, B[n].rotation]) === JSON.stringify([M[n].parent, M[n].pivot, M[n].rotation]));
  console.log(`kiBall: pai ${ball.parent}, centro [${center}], ${d.toFixed(1)} px do pivô da leftHand; cadeia de bones igual à do battle_jacket: ${same}`);
  if (ball.parent !== "leftHand" || d >= 16 || !same) { console.log("  FALHOU"); fail++; } else console.log("  ok");
} catch (e) { console.log("kiBall: geometria ausente (" + e.message.split("\n")[0] + ")"); fail++; }
process.exit(fail ? 1 : 0);
