// Testa as mensagens de viagem traduzidas (1.7.22, P4a e P4c): toda chave "dbe.…" citada nos scripts das viagens
// existe nas 3 línguas, com o mesmo número de "%s" em todas; e as frases que o jogador vê não estão mais fixas em inglês.
// Uso: node tools/test-travel-messages.mjs
import fs from "node:fs";
import path from "node:path";
import url from "node:url";

const ROOT = path.resolve(path.dirname(url.fileURLToPath(import.meta.url)), "..");
const SCRIPTS = path.join(ROOT, "Dragon Universe_bp", "scripts");
const FILES = ["space_arena.js", "universe_6_dimension.js", "bills_planet.js", "tournament_of_power.js", "hell_dimension.js",
  "kaioshin_dimension.js", "namek_dimension.js", "other_world_kai.js"];
let failed = 0;
const check = (name, ok, detail = "") => {
  console.log((ok ? "ok    " : "FALHA ") + name + (ok || !detail ? "" : " — " + detail));
  if (!ok) failed++;
};

const langs = Object.fromEntries(["pt_BR", "en_US", "es_ES"].map((l) => {
  const map = new Map();
  for (const line of fs.readFileSync(path.join(ROOT, "Dragon Universe_rp", "texts", l + ".lang"), "utf8").split(/\r?\n/)) {
    const i = line.indexOf("=");
    if (i > 0 && !line.startsWith("#")) map.set(line.slice(0, i), line.slice(i + 1));
  }
  return [l, map];
}));
const args = (v) => (v.replace(/%%/g, "").match(/%s/g) ?? []).length;

const used = new Set();
for (const f of FILES) {
  const src = fs.readFileSync(path.join(SCRIPTS, f), "utf8");
  for (const m of src.matchAll(/"(dbe\.(?:arena|travel)\.[a-z0-9_.]+)"/g)) used.add(m[1]);
  check(f + ": sem 'one moment' nem 'Travelling to' fixos", !/one moment|"§dTravelling to/.test(src));
}
used.add("dbe.space.dest.universe6");
check("as chaves das arenas são usadas", used.has("dbe.arena.travel") && used.has("dbe.arena.preparing") &&
  used.has("dbe.arena.name.bills_planet") && used.has("dbe.arena.name.tournament_of_power"), [...used].join(" "));
for (const key of [...used].sort()) {
  const values = Object.entries(langs).map(([l, map]) => [l, map.get(key)]);
  const missing = values.filter(([, v]) => v === undefined).map(([l]) => l);
  check(key + ": existe nas 3 línguas", !missing.length, "falta em " + missing.join(", "));
  if (!missing.length) check(key + ": mesmo número de %s nas 3 línguas", new Set(values.map(([, v]) => args(v))).size === 1, values.map(([l, v]) => l + "=" + args(v)).join(" "));
}
for (const [l, map] of Object.entries(langs)) {
  check(l + ": dbe.arena.travel e dbe.arena.preparing com 1 %s", args(map.get("dbe.arena.travel") ?? "") === 1 && args(map.get("dbe.arena.preparing") ?? "") === 1);
}

console.log(failed ? "\n" + failed + " falha(s)." : "\nTudo certo.");
process.exit(failed ? 1 : 0);
