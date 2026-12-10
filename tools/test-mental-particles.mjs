// Testa o tamanho passado às partículas do treino mental (training/mental.js, falha 5e do teste de 10/12): BOSS_BOX
// bate com a caixa de colisão das entidades do BP para todos os chefes; particleSize dá 0,7/2,0 para um chefe do
// padrão (o valor que a partícula usa sem variável) e escala com a caixa e a escala da réplica; todo spawnParticle
// passa v.radius e v.height. Uso: node tools/test-mental-particles.mjs
import fs from "node:fs";
import path from "node:path";
import url from "node:url";

const ROOT = path.resolve(path.dirname(url.fileURLToPath(import.meta.url)), "..");
const BP = path.join(ROOT, "Dragon Universe_bp");
const src = fs.readFileSync(path.join(BP, "scripts", "training", "mental.js"), "utf8").replace(/\r\n/g, "\n");
let failed = 0;
const check = (name, ok, detail = "") => { console.log((ok ? "ok    " : "FALHA ") + name + (ok || !detail ? "" : " — " + detail)); if (!ok) failed++; };

const block = src.match(/const BOSS_BOX = \{[\s\S]*?\nexport function particleSize[\s\S]*?\n}\n/)?.[0];
if (!block) throw new Error("BOSS_BOX/particleSize não encontrados em mental.js");
const m = new Function(block.replace("export ", "") + "\nreturn { BOSS_BOX, DEFAULT_BOX, PLAYER_BOX, particleSize };")();

// caixas reais: uma por chefe da campanha (progression_data), lidas dos arquivos de entidade do BP
const ids = [...fs.readFileSync(path.join(BP, "scripts", "data", "progression_data.js"), "utf8").matchAll(/id: "(dbe:[a-z0-9_]+)", quest/g)].map((x) => x[1]);
const boxes = new Map();
const walk = (dir) => { for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
  const f = path.join(dir, e.name);
  if (e.isDirectory()) walk(f);
  else if (f.endsWith(".json")) {
    const text = fs.readFileSync(f, "utf8");
    const id = text.match(/"identifier"\s*:\s*"(dbe:[a-z0-9_]+)"/)?.[1];
    const cb = text.match(/"minecraft:collision_box"\s*:\s*\{\s*"width"\s*:\s*([\d.]+)\s*,\s*"height"\s*:\s*([\d.]+)/);
    if (id && cb) boxes.set(id, [Number(cb[1]), Number(cb[2])]);
  }
} };
walk(path.join(BP, "entities"));
check("chefes da campanha encontrados (" + ids.length + ")", ids.length >= 30);
const wrong = ids.filter((id) => JSON.stringify(m.BOSS_BOX[id] ?? m.DEFAULT_BOX) !== JSON.stringify(boxes.get(id)));
check("BOSS_BOX (ou o padrão 0,6 × 1,9) bate com a caixa de colisão de cada chefe", !wrong.length, wrong.map((id) => id + " BP=" + JSON.stringify(boxes.get(id))).join(" "));
const extra = Object.keys(m.BOSS_BOX).filter((id) => !ids.includes(id));
check("BOSS_BOX só tem chefes da campanha", !extra.length, extra.join(" "));

const near = (a, b) => Math.abs(a - b) < 1e-9;
const ent = (scale) => ({ getComponent: (n) => (n === "minecraft:scale" && scale !== undefined ? { value: scale } : undefined) });
const std = m.particleSize(ent(), m.DEFAULT_BOX);
check("chefe do padrão sem escala: 0,7 e 2,0 (o valor da partícula sem variável)", near(std.radius, 0.7) && near(std.height, 2.0), JSON.stringify(std));
const yakon = m.particleSize(ent(1), m.BOSS_BOX["dbe:yakon"]);
check("Yakon (1,8 × 3,5): aura maior, na proporção", near(yakon.radius, 2.1) && near(yakon.height, 3.5 * 2 / 1.9), JSON.stringify(yakon));
const scaled = m.particleSize(ent(2), m.DEFAULT_BOX);
check("escala 2: o dobro", near(scaled.radius, 1.4) && near(scaled.height, 4.0), JSON.stringify(scaled));
const bad = [m.particleSize(ent(0), m.DEFAULT_BOX), m.particleSize(ent(NaN), m.DEFAULT_BOX), m.particleSize(undefined, m.DEFAULT_BOX),
  m.particleSize({ getComponent() { throw new Error("x"); } }, m.DEFAULT_BOX)];
check("escala 0, NaN, sem entidade ou com erro: tamanho do padrão", bad.every((b) => near(b.radius, 0.7) && near(b.height, 2.0)), JSON.stringify(bad));
check("escala absurda fica entre 0,5 e 4", near(m.particleSize(ent(100), m.DEFAULT_BOX).radius, 2.8) && near(m.particleSize(ent(0.01), m.DEFAULT_BOX).radius, 0.35));

check("particle() grava variable.radius e variable.height no MolangVariableMap",
  /vars\.setFloat\("variable\.radius", size\.radius\);\s*vars\.setFloat\("variable\.height", size\.height\);\s*this\.dbePlayer\.player\.dimension\.spawnParticle\(id, location, vars\)/.test(src));
const calls = [...src.matchAll(/this\.particle\("(dbe:mental_[a-z_]+)", [^;]+\);/g)];
check("as 4 chamadas (enter ×2, aura, exit) passam um tamanho", calls.length === 4 && calls.every((c) => /, (particleSize\(|this\.replicaSize\(\))/.test(c[0])), calls.map((c) => c[0]).join(" | "));

console.log(failed ? "\n" + failed + " falha(s)." : "\nTudo certo.");
process.exit(failed ? 1 : 0);
