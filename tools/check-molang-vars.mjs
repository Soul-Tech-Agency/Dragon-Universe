// Verifica, por client entity do RP, as variáveis Molang (v.* / variable.*) que são lidas e nunca atribuídas.
// Lidas: pre_animation, condições do animate, render controllers da entidade, animações e animation controllers
// que ela usa (seguindo os controllers aninhados pelo nome curto). Atribuídas: initialize, pre_animation e as
// expressões dos mesmos animations/controllers (on_entry, on_exit, timeline...).
// Motivo: variável nunca atribuída vale 0 em silêncio. Foi o caso do Battle Jacket (v.charging_attack sem
// atribuição apagava a bola de ki; v.is_dashing inexistente deixava o andar ligado no dash).
// Exceções: variáveis que o próprio motor preenche (ENGINE) e as que outra entidade/script escreve (ALLOW).
// Também: em client entities com format_version < 1.26.0, cada string de scripts tem { } e ( ) balanceados.
// Uso: node tools/check-molang-vars.mjs [--verbose]
import path from "node:path";
import { RP, Report, isMain, readJson, rel, walk } from "./lib/common.mjs";

// Preenchidas pelo motor (renderização), não pelo pack.
const ENGINE = new Set(["is_paperdoll", "is_first_person", "attack_time"]);
// Só do jogador: o player.entity.json e o player.animation_controllers.json são cópias do vanilla, que lê estas
// variáveis sem atribuí-las (o motor as preenche para o minecraft:player).
const PLAYER_ENGINE = [
  "bob_animation", "damage_nearby_mobs", "gliding_speed_value", "is_brandishing_spear", "is_holding_left",
  "is_holding_spyglass", "is_tooting_goat_horn", "is_using_brush", "map_face_icon", "player_x_rotation",
  "swim_amount", "use_item_interval_progress", "use_item_startup_progress",
];
// "entidade:variável" ou "*:variável" preenchidas fora do client entity.
const ALLOW = new Set(PLAYER_ENGINE.map((n) => `minecraft:player:${n}`));

const VAR = /\b(?:v|variable)\.([a-z_][a-z0-9_]*)/gi;
const ASSIGN = /\b(?:v|variable)\.([a-z_][a-z0-9_]*)(?:\.[a-z0-9_.]+)?\s*=(?!=)/gi;

function strings(node, out = []) {
  if (typeof node === "string") out.push(node);
  else if (Array.isArray(node)) for (const x of node) strings(x, out);
  else if (node && typeof node === "object") for (const [k, v] of Object.entries(node)) { out.push(k); strings(v, out); }
  return out;
}
const scan = (texts, reads, writes, where) => {
  for (const t of texts) {
    for (const m of t.matchAll(ASSIGN)) writes.add(m[1].toLowerCase());
    for (const m of t.matchAll(VAR)) {
      const name = m[1].toLowerCase();
      const after = t.slice(m.index + m[0].length).match(/^(?:\.[a-z0-9_.]+)?\s*(=?)(=?)/i);
      if (after && after[1] === "=" && after[2] !== "=") continue; // é atribuição, não leitura
      if (!reads.has(name)) reads.set(name, where);
    }
  }
};

// Antes do format_version 1.26.0, cada string de "scripts" (initialize, pre_animation, animate, scale) é uma
// expressão Molang separada: um bloco "{ ... }" quebrado em várias strings é rejeitado ("Unable to find matching
// closing section symbol") e o client entity inteiro cai (teste 26.70 de 10/12: o bloco da lança copiado do
// vanilla 1.26.0 derrubou o player). Conta { } e ( ) fora de aspas simples.
const FMT_JOINS_LINES = [1, 26, 0];
const olderThan = (v, ref) => {
  const a = String(v || "0").split(".").map((n) => parseInt(n, 10) || 0);
  for (let i = 0; i < ref.length; i++) if ((a[i] || 0) !== ref[i]) return (a[i] || 0) < ref[i];
  return false;
};
function unbalanced(expr) {
  let brace = 0, paren = 0, quoted = false;
  for (const ch of expr) {
    if (ch === "'") quoted = !quoted;
    if (quoted) continue;
    if (ch === "{") brace++;
    else if (ch === "}") brace--;
    else if (ch === "(") paren++;
    else if (ch === ")") paren--;
    if (brace < 0 || paren < 0) return "fecha antes de abrir";
  }
  if (brace) return `${brace > 0 ? "falta" : "sobra"} ${Math.abs(brace)} "}"`;
  if (paren) return `${paren > 0 ? "falta" : "sobra"} ${Math.abs(paren)} ")"`;
  return null;
}

function index(dir, key) {
  const map = new Map();
  for (const file of walk(path.join(RP, dir), (f) => f.endsWith(".json"))) {
    const { data } = readJson(file);
    const defs = data && data[key];
    if (!defs || typeof defs !== "object") continue;
    for (const [id, def] of Object.entries(defs)) map.set(id.toLowerCase(), { def, file });
  }
  return map;
}

export async function run(args = []) {
  const verbose = args.includes("--verbose");
  const report = new Report("check-molang-vars — variáveis Molang lidas e nunca atribuídas e expressões de scripts desbalanceadas (client entities)");
  const anims = index("animations", "animations");
  const ctrls = index("animation_controllers", "animation_controllers");
  const rcs = index("render_controllers", "render_controllers");

  let entities = 0;
  let found = 0;
  for (const file of walk(path.join(RP, "entity"), (f) => f.endsWith(".json"))) {
    const { data } = readJson(file);
    const d = data && data["minecraft:client_entity"] && data["minecraft:client_entity"].description;
    if (!d || !d.identifier) continue;
    entities++;
    const id = d.identifier;
    if (olderThan(data.format_version, FMT_JOINS_LINES)) {
      const sc = d.scripts || {};
      const exprs = [];
      for (const k of ["initialize", "pre_animation"]) for (const t of sc[k] || []) if (typeof t === "string") exprs.push([k, t]);
      for (const e of sc.animate || []) if (e && typeof e === "object") for (const c of Object.values(e)) exprs.push(["animate", String(c)]);
      if (sc.scale !== undefined) exprs.push(["scale", String(sc.scale)]);
      for (const [k, t] of exprs) {
        const why = unbalanced(t);
        if (why) {
          found++;
          report.error(`Expressão de scripts com { } ou ( ) desbalanceados (format_version ${data.format_version} < 1.26.0: cada string é separada)`, `${rel(file)} [${id}] ${k}: ${why} em "${t.trim().slice(0, 80)}"`);
        }
      }
    }
    const reads = new Map(); // nome -> onde foi lida pela primeira vez
    const writes = new Set();
    const s = d.scripts || {};
    scan(strings(s.initialize || []), new Map(), writes, "initialize");
    scan(strings(s.pre_animation || []), reads, writes, "pre_animation");
    scan(strings(s.animate || []).filter((t) => /[.(]/.test(t)), reads, writes, "animate");
    if (s.scale) scan([String(s.scale)], reads, writes, "scale");

    const short = Object.fromEntries(Object.entries(d.animations || {}).map(([k, v]) => [k, String(v).toLowerCase()]));
    const seen = new Set();
    const visit = (full) => {
      if (seen.has(full)) return;
      seen.add(full);
      const a = anims.get(full);
      if (a) return scan(strings(a.def), reads, writes, `${full} (${rel(a.file)})`);
      const c = ctrls.get(full);
      if (!c) return; // animação do vanilla (sem arquivo no pack)
      scan(strings(c.def), reads, writes, `${full} (${rel(c.file)})`);
      for (const st of Object.values(c.def.states || {})) {
        for (const e of st.animations || []) {
          const name = typeof e === "string" ? e : Object.keys(e)[0];
          if (short[name]) visit(short[name]);
        }
      }
    };
    for (const e of s.animate || []) {
      const name = typeof e === "string" ? e : Object.keys(e)[0];
      if (short[name]) visit(short[name]);
    }
    for (const e of d.render_controllers || []) {
      if (typeof e === "string") {
        const r = rcs.get(e.toLowerCase());
        if (r) scan(strings(r.def), reads, writes, `${e} (${rel(r.file)})`);
      } else {
        for (const [rid, cond] of Object.entries(e)) {
          scan([String(cond)], reads, writes, "render_controllers (condição)");
          const r = rcs.get(rid.toLowerCase());
          if (r) scan(strings(r.def), reads, writes, `${rid} (${rel(r.file)})`);
        }
      }
    }

    const missing = [...reads].filter(([n]) => !writes.has(n) && !ENGINE.has(n) && !ALLOW.has(`${id}:${n}`) && !ALLOW.has(`*:${n}`));
    for (const [n, where] of missing) {
      found++;
      report.error("Variável lida e nunca atribuída (vale 0 em silêncio)", `${rel(file)} [${id}]: v.${n} — lida em ${where}`);
    }
    if (verbose) console.log(`${id}: ${reads.size} lidas, ${writes.size} atribuídas, ${missing.length} sem atribuição`);
  }
  report.summary = `${entities} client entities, ${found} problema(s)`;
  return report;
}

if (isMain(import.meta.url)) (await run(process.argv.slice(2))).finish();
