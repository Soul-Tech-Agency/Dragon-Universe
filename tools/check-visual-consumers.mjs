// Confere, por entidade do BP, se cada propriedade visual que o jogo grava tem quem a mostre no RP.
//
// Motivo: o Battle Jacket passou 3 rodadas de teste (1.7.20 a 1.7.22) sem a animação de carga do ki. O BP declarava
// dbe:charging_attack, as skills (ki_blast) gravavam a propriedade e o client entity a lia, mas nenhum animation
// controller nem animação usava o valor: só o render controller da bola de ki. Nenhuma verificação estática olhava
// esse caminho (check-molang-vars só pega variável lida e nunca atribuída).
//
// Propriedade visual: declarada no BP com client_sync: true e gravada por alguém:
//   - skill da entidade (scripts/data/entities_data.js, entityDefinitions.skills; o jogador pode aprender todas):
//       toggle com propertyId (ex.: aura_boost -> dbe:aura_boost) e ki_attack (-> dbe:charging_attack, valor propertyIndex);
//   - script: setProperty/trySetProperty com o nome literal (scripts/, sem vendor/), limitado às entidades de SETTER_SCOPE
//     quando o setter é de uma classe só (DBEPlayer, casulo da absorção, orbes da concentração);
//   - evento do próprio BP (set_property).
// Consumidor no client entity do RP (com a mesma identifier):
//   - animation controller ou animação alcançável pelo scripts.animate (seguindo os controllers aninhados);
//   - render controller da lista render_controllers (o arquivo ou a condição da lista);
//   - condição do scripts.animate e scripts.scale.
//   Conta a leitura direta (q.property('dbe:x')) e a de qualquer variável que dependa dela no initialize/pre_animation
//   (v.a = q.property('dbe:x'); v.b = v.a && ...; um controller que lê v.b consome dbe:x).
//   dbe:is_flying também conta pelos queries nativos de voo (q.is_on_ground, q.is_flying).
//
// Saída (erros = "propriedade sem visual"):
//   - sem consumidor nenhum no RP;
//   - skill ki_attack com dbe:charging_attack sem animação (sem pose de carga): só render controller ou nada;
//   - skill que grava uma propriedade que a entidade não declara (o trySetProperty falha e nada aparece);
//   - entidade com skill ou propriedade visual e sem client entity.
// Avisos: propriedade client_sync sem quem grave e sem consumidor (provável sobra; não entra nos erros).
// Só relatório: não corrige entidades. Não está no validate.
// Uso: node tools/check-visual-consumers.mjs [--verbose] [--json]
import fs from "node:fs";
import path from "node:path";
import { BP, RP, Report, isMain, loadDataModules, readJson, rel, walk } from "./lib/common.mjs";

const VAR_READ = /\b(?:v|variable)\.([a-z_][a-z0-9_]*(?:\.[a-z0-9_]+)*)/gi;
const PROP_READ = /\b(?:q|query)\.(?:property|has_property)\s*\(\s*'([^']+)'\s*\)/gi;
const ANIM_KINDS = new Set(["animation controller", "animação"]);
// dbe:is_flying também é mostrada pelos queries nativos de voo (o pirate_robot levita por q.is_on_ground): contam como
// leitura dela.
const NATIVE_FLY = /\b(?:q|query)\.(?:is_on_ground|is_flying)\b/i;
const FLY_MARK = "@native_fly";
const ALIASES = { "dbe:is_flying": [FLY_MARK] };

function strings(node, out = []) {
  if (typeof node === "string") out.push(node);
  else if (Array.isArray(node)) for (const x of node) strings(x, out);
  else if (node && typeof node === "object") for (const [k, v] of Object.entries(node)) { out.push(k); strings(v, out); }
  return out;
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

/** Leituras de uma expressão: variáveis (sem os alvos de atribuição) e propriedades. */
function reads(text) {
  const vars = new Set();
  for (const m of text.matchAll(VAR_READ)) {
    const after = text.slice(m.index + m[0].length);
    if (/^\s*=(?!=)/.test(after)) continue; // alvo de atribuição
    const full = m[1].toLowerCase();
    vars.add(full);
    vars.add(full.split(".")[0]); // v.aura_color.r também é leitura de v.aura_color
  }
  const props = new Set([...text.matchAll(PROP_READ)].map((m) => m[1]));
  if (NATIVE_FLY.test(text)) props.add(FLY_MARK); // voo mostrado pelo query nativo
  return { vars, props };
}

/** Dependências das atribuições do initialize/pre_animation: variável -> { vars, props } que entram no valor.
 *  Pega também a atribuição dentro de bloco ("v.isLive ? { v.race = q.property('dbe:race'); };"). */
function assignments(texts) {
  const deps = new Map();
  const ASSIGN = /\b(?:v|variable)\.([a-z_][a-z0-9_]*(?:\.[a-z0-9_]+)*)\s*=(?!=)/gi;
  for (const t of texts) {
    for (const m of t.matchAll(ASSIGN)) {
      const name = m[1].toLowerCase();
      const rest = t.slice(m.index + m[0].length);
      const end = rest.search(/[;}]/);
      const r = reads(end < 0 ? rest : rest.slice(0, end));
      const d = deps.get(name) ?? { vars: new Set(), props: new Set() };
      for (const v of r.vars) if (v !== name) d.vars.add(v);
      for (const p of r.props) d.props.add(p);
      deps.set(name, d);
      const root = name.split(".")[0]; // v.aura_color.r = ... faz v.aura_color depender do mesmo valor
      if (root !== name) {
        const dr = deps.get(root) ?? { vars: new Set(), props: new Set() };
        dr.vars.add(name);
        deps.set(root, dr);
      }
    }
  }
  return deps;
}

/** Variáveis que dependem (direta ou indiretamente) de cada propriedade. */
function varsByProp(deps) {
  const memo = new Map();
  const propsOf = (name, stack = new Set()) => {
    if (memo.has(name)) return memo.get(name);
    if (stack.has(name)) return new Set();
    stack.add(name);
    const out = new Set();
    const d = deps.get(name);
    if (d) {
      for (const p of d.props) out.add(p);
      for (const v of d.vars) for (const p of propsOf(v, stack)) out.add(p);
    }
    stack.delete(name);
    memo.set(name, out);
    return out;
  };
  const byProp = new Map();
  for (const name of deps.keys()) for (const p of propsOf(name)) {
    if (!byProp.has(p)) byProp.set(p, new Set());
    byProp.get(p).add(name);
  }
  return byProp;
}

/** Consumidores alcançáveis do client entity: [{ kind, id, file, texts }]. */
function consumers(d, anims, ctrls, rcs) {
  const out = [];
  const s = d.scripts || {};
  const short = Object.fromEntries(Object.entries(d.animations || {}).map(([k, v]) => [k, String(v).toLowerCase()]));
  const seen = new Set();
  const visit = (full) => {
    if (seen.has(full)) return;
    seen.add(full);
    const a = anims.get(full);
    if (a) return void out.push({ kind: "animação", id: full, file: a.file, texts: strings(a.def) });
    const c = ctrls.get(full);
    if (!c) return; // do vanilla, sem arquivo no pack
    out.push({ kind: "animation controller", id: full, file: c.file, texts: strings(c.def) });
    for (const st of Object.values(c.def.states || {}))
      for (const e of st.animations || []) {
        const name = typeof e === "string" ? e : Object.keys(e)[0];
        if (short[name]) visit(short[name]);
      }
  };
  for (const e of s.animate || []) {
    if (typeof e === "string") { if (short[e]) visit(short[e]); continue; }
    for (const [name, cond] of Object.entries(e)) {
      out.push({ kind: "condição do animate", id: name, file: null, texts: [String(cond)] });
      if (short[name]) visit(short[name]);
    }
  }
  if (s.scale !== undefined) out.push({ kind: "scale", id: "scripts.scale", file: null, texts: [String(s.scale)] });
  for (const e of d.render_controllers || []) {
    const pairs = typeof e === "string" ? [[e, null]] : Object.entries(e);
    for (const [rid, cond] of pairs) {
      if (cond !== null) out.push({ kind: "render controller", id: `${rid} (condição da lista)`, file: null, texts: [String(cond)] });
      const r = rcs.get(rid.toLowerCase());
      if (r) out.push({ kind: "render controller", id: rid, file: r.file, texts: strings(r.def) });
    }
  }
  return out;
}

// Setters com nome literal que valem só para algumas entidades (o mesmo nome é declarado por outras). Sem isto, a
// origem "script" caía em toda entidade que declara a propriedade (falsos positivos de 12/12: is_knocked_out nos
// inimigos, dbe:color na capsule_991). from/to: trecho do arquivo (a classe), pelo texto de início e de fim.
const SETTER_SCOPE = [
  // DBEPlayer (hN): is_armor_visible, race, is_death, is_knocked_out
  { file: "core/14_player.js", from: "hN = class extends", to: 'bindLate("hN"', entities: ["minecraft:player"] },
  // casulo da absorção (trySpawnCocoonEntity), não a capsule_991
  { file: "core/17_items_balls_fusion.js", prop: "dbe:color", entities: ["dbe:absorption_cocoon_entity"] },
  // orbes do treino de concentração (setOrbColor)
  { file: "training/concentration.js", prop: "dbe:color", entities: ["dbe:training_orb"] },
  // carga das skills de ki (classe das ki_attack): só roda em quem tem skill ki_attack (e no jogador)
  { file: "core/09_skills_combat.js", prop: "dbe:charging_attack", entities: "ki_attack" },
  { file: "core/13_ki_attack_hud_level.js", prop: "dbe:charging_attack", entities: "ki_attack" },
];
// Aceitos (não viram erro; aparecem como aviso com o motivo).
const ACCEPTED = new Map([
  ["dbe:capsule_991 dbe:movement_direction", "o modelo da cápsula não tem roda nem volante; fica como está (decisão de 12/12, sem relato novo)"],
  ["dbe:capsule_991 dbe:wheel_speed", "o modelo da cápsula não tem roda nem volante; fica como está (decisão de 12/12, sem relato novo)"],
]);

/** Nomes "dbe:*" gravados pelos scripts com o nome literal (setProperty / trySetProperty): nome -> [{ file, entities }]
 *  (entities null = vale para qualquer entidade que declare a propriedade). */
function scriptSetters(report) {
  const set = new Map();
  const dir = path.join(BP, "scripts");
  const used = new Set();
  for (const file of walk(dir, (f) => f.endsWith(".js") && !f.includes(`${path.sep}vendor${path.sep}`))) {
    const text = fs.readFileSync(file, "utf8");
    const short = path.relative(dir, file).split(path.sep).join("/");
    const ranges = SETTER_SCOPE.filter((sc) => sc.file === short).map((sc) => {
      if (!sc.from) return { sc, a: 0, b: text.length };
      const a = text.indexOf(sc.from), b = a < 0 ? -1 : text.indexOf(sc.to, a);
      if (a < 0 || b < 0) report.warn("SETTER_SCOPE desatualizado (trecho não encontrado; a regra não foi aplicada)", `${short}: "${sc.from}" … "${sc.to}"`);
      return { sc, a, b };
    });
    for (const m of text.matchAll(/\b(?:try)?[sS]etProperty\s*\(\s*["'](dbe:[a-z0-9_]+)["']/g)) {
      const hit = ranges.find(({ sc, a, b }) => a >= 0 && b >= 0 && m.index >= a && m.index < b && (!sc.prop || sc.prop === m[1]));
      if (hit) used.add(hit.sc);
      const list = set.get(m[1]) ?? set.set(m[1], []).get(m[1]);
      list.push({ file: rel(file), entities: hit ? hit.sc.entities : null });
    }
  }
  for (const sc of SETTER_SCOPE) if (!used.has(sc)) report.warn("SETTER_SCOPE sem efeito (nenhum setter no trecho; conferir a regra)", `${sc.file}${sc.prop ? " " + sc.prop : ""}`);
  return set;
}

function eventSetters(node, out = new Set()) {
  if (Array.isArray(node)) for (const x of node) eventSetters(x, out);
  else if (node && typeof node === "object")
    for (const [k, v] of Object.entries(node)) {
      if (k === "set_property" && v && typeof v === "object") for (const p of Object.keys(v)) out.add(p);
      else eventSetters(v, out);
    }
  return out;
}

export async function run(args = []) {
  const verbose = args.includes("--verbose");
  const asJson = args.includes("--json");
  const report = new Report("check-visual-consumers — propriedades visuais do BP sem consumidor no client entity do RP");

  const { modules, errors } = await loadDataModules();
  for (const e of errors) report.error("Módulo de dados não carregou", `${e.file}: ${e.message}`);
  const skills = new Map((modules.skills_data?.skills_data ?? []).map((s) => [s.id, s]));
  const entitySkills = new Map();
  for (const e of modules.entities_data?.entity_data ?? []) if (e.entityDefinitions?.skills?.length) entitySkills.set(e.id, e.entityDefinitions.skills);
  entitySkills.set("minecraft:player", [...skills.keys()]); // o jogador pode aprender qualquer skill

  const fromScripts = scriptSetters(report);
  const anims = index("animations", "animations");
  const ctrls = index("animation_controllers", "animation_controllers");
  const rcs = index("render_controllers", "render_controllers");
  const clients = new Map();
  for (const file of walk(path.join(RP, "entity"), (f) => f.endsWith(".json"))) {
    const { data } = readJson(file);
    const d = data?.["minecraft:client_entity"]?.description;
    if (d?.identifier) clients.set(d.identifier, { d, file });
  }

  // 1ª passada: o que cada entidade grava e quem consome
  const rows = [];
  for (const file of walk(path.join(BP, "entities"), (f) => f.endsWith(".json"))) {
    const { data } = readJson(file);
    const ent = data?.["minecraft:entity"];
    const id = ent?.description?.identifier;
    if (!id) continue;
    const declared = ent.description.properties || {};
    const synced = Object.keys(declared).filter((p) => declared[p]?.client_sync === true);
    const byEvent = eventSetters(ent);
    const sources = new Map(); // prop -> [fonte]
    const add = (p, src) => (sources.get(p) ?? sources.set(p, []).get(p)).push(src);
    const missingDecl = [];
    for (const sk of entitySkills.get(id) ?? []) {
      const def = skills.get(sk);
      if (!def) continue;
      const prop = def.type === "ki_attack" ? "dbe:charging_attack" : def.propertyId;
      if (!prop) continue;
      const src = def.type === "ki_attack" ? `skill ${sk} (ki_attack, valor ${def.propertyIndex})` : `skill ${sk}`;
      if (!(prop in declared)) { if (id !== "minecraft:player") missingDecl.push(`${prop} (${src})`); continue; }
      add(prop, src);
    }
    for (const p of synced) {
      const kiAttack = id === "minecraft:player" || (entitySkills.get(id) ?? []).some((sk) => skills.get(sk)?.type === "ki_attack");
      const applies = (x) => !x.entities || (x.entities === "ki_attack" ? kiAttack : x.entities.includes(id));
      const files = [...new Set((fromScripts.get(p) ?? []).filter(applies).map((x) => x.file))];
      if (files.length) add(p, `script (${files.join(", ")})`);
      if (byEvent.has(p)) add(p, "evento do BP");
    }
    const client = clients.get(id);
    rows.push({ id, file, synced, sources, missingDecl, client, kiAttack: (entitySkills.get(id) ?? []).some((s) => skills.get(s)?.type === "ki_attack") });
  }

  // o jogador também é mostrado pelos attachables (armaduras etc.), que leem as propriedades de quem os veste
  const attachables = [];
  for (const file of walk(path.join(RP, "attachables"), (f) => f.endsWith(".json"))) {
    const { data } = readJson(file);
    if (!data) continue;
    const texts = strings(data);
    for (const e of data["minecraft:attachable"]?.description?.render_controllers ?? []) // e os render controllers dele
      for (const rid of typeof e === "string" ? [e] : Object.keys(e)) {
        const r = rcs.get(rid.toLowerCase());
        if (r) texts.push(...strings(r.def));
      }
    attachables.push({ kind: "attachable", id: rel(file), file, texts });
  }

  const usage = new Map(); // prop -> { total, any, anim }: quantas entidades que declaram a propriedade a mostram
  for (const r of rows) {
    r.cons = new Map();
    if (!r.client) continue;
    const s = r.client.d.scripts || {};
    const deps = assignments(strings([s.initialize || [], s.pre_animation || []]));
    const byProp = varsByProp(deps);
    const list = consumers(r.client.d, anims, ctrls, rcs);
    if (r.id === "minecraft:player") list.push(...attachables);
    for (const p of r.synced) {
      const keys = [p, ...(ALIASES[p] ?? [])];
      const vars = new Set(keys.flatMap((k) => [...(byProp.get(k) ?? [])]));
      const found = [];
      for (const c of list) {
        const rd = reads(c.texts.join("\n"));
        const direct = keys.find((k) => rd.props.has(k));
        const via = direct ? (direct === FLY_MARK ? "q.is_on_ground/q.is_flying (nativo)" : `q.property('${p}')`) : c.kind === "attachable" ? null : [...vars].find((v) => rd.vars.has(v));
        if (via) found.push({ kind: c.kind, id: c.id, via: direct ? via : `v.${via}` });
      }
      r.cons.set(p, found);
      const u = usage.get(p) ?? { total: 0, any: 0, anim: 0 };
      u.total++;
      if (found.length) u.any++;
      if (found.some((f) => ANIM_KINDS.has(f.kind))) u.anim++;
      usage.set(p, u);
    }
  }

  // Gravada só por script ou evento: o mesmo nome serve a várias entidades e o caminho do script pode nem rodar para
  // todas. Só vira erro onde a maioria das entidades que declaram a propriedade a mostra (a entidade destoa); quando
  // quase ninguém mostra, sai um aviso por propriedade.
  const MAJORITY = 0.5;
  const SEM = "Propriedade sem visual";
  const json = [];
  const fmt = (found) => found.map((f) => `${f.kind} ${f.id} (${f.via})`).join(", ");
  const lowUse = new Map(); // prop -> [entidade] (gravada, quase ninguém mostra)
  const unused = new Map(); // prop -> [entidade] (sem quem grave e sem consumidor)
  const push = (map, p, id) => (map.get(p) ?? map.set(p, []).get(p)).push(id);
  for (const r of rows) {
    const where = `${r.id} (${rel(r.file)})`;
    for (const m of r.missingDecl) {
      report.error(`${SEM}: a skill grava uma propriedade que a entidade não declara`, `${where}: ${m}`);
      json.push({ entity: r.id, property: m.split(" ")[0], problem: "não declarada" });
    }
    const visual = [...r.sources.keys()];
    if (!r.client) {
      if (visual.length || r.missingDecl.length) {
        report.error(`${SEM}: entidade sem client entity no RP`, `${where}: ${visual.join(", ") || r.missingDecl.join(", ")}`);
        json.push({ entity: r.id, property: visual.join(","), problem: "sem client entity" });
      }
      continue;
    }
    for (const p of r.synced) {
      const found = r.cons.get(p) ?? [];
      const src = r.sources.get(p);
      const u = usage.get(p);
      const peers = ` [${u.any} de ${u.total} entidades com ${p} a mostram; ${u.anim} a animam]`;
      const bySkill = src?.some((x) => x.startsWith("skill "));
      const hasAnim = found.some((f) => ANIM_KINDS.has(f.kind));
      if (verbose && found.length) console.log(`${r.id} ${p}: ${fmt(found)}`);
      if (src && p === "dbe:charging_attack" && r.kiAttack && found.length && !hasAnim) {
        report.error(`${SEM}: skill de ki com dbe:charging_attack sem animação de carga (nenhum animation controller nem animação usa o valor)`,
          `${where}: ${p} — gravada por ${src.join("; ")}; só em ${fmt(found)} (${rel(r.client.file)})${peers}`);
        json.push({ entity: r.id, property: p, problem: "sem animação", sources: src, consumers: found });
      } else if (src && !found.length && ACCEPTED.has(`${r.id} ${p}`)) {
        report.warn("Aceito (sem visual de propósito)", `${r.id}: ${p} — ${ACCEPTED.get(`${r.id} ${p}`)}`);
      } else if (src && !found.length && (bySkill || u.any / u.total >= MAJORITY)) {
        const note = "";
        report.error(`${SEM}: gravada e sem consumidor no client entity`, `${where}: ${p} — gravada por ${src.join("; ")}; lida por ninguém em ${rel(r.client.file)}${peers}${note}`);
        json.push({ entity: r.id, property: p, problem: "sem consumidor", sources: src });
      } else if (src && !found.length) push(lowUse, p, r.id);
      else if (!src && !found.length) push(unused, p, r.id);
    }
  }
  const short = (ids) => (ids.length > 6 ? `${ids.slice(0, 6).join(", ")} e mais ${ids.length - 6}` : ids.join(", "));
  for (const [p, ids] of lowUse) {
    const u = usage.get(p);
    report.warn("Gravada por script ou evento, mas quase nenhuma entidade mostra (verificar se é visual)", `${p}: sem consumidor em ${ids.length} (${u.any} de ${u.total} mostram): ${short(ids)}`);
  }
  for (const [p, ids] of unused) report.warn("client_sync sem quem grave (pelo nome literal) e sem consumidor (provável sobra ou nome montado no script)", `${p}: ${ids.length} entidade(s): ${short(ids)}`);
  const scope = rows.filter((r) => r.sources.size || r.missingDecl.length);
  report.summary = `${rows.length} entidades do BP, ${scope.length} com skill ou propriedade visual gravada, ${clients.size} client entities`;
  if (asJson) console.log(JSON.stringify(json, null, 2));
  return report;
}

if (isMain(import.meta.url)) (await run(process.argv.slice(2))).finish();
