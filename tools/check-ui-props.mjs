// Verifica as propriedades de cada controle do JSON UI do RP contra a tabela por tipo de tools/ui/ui_props.json
// (o que o vanilla usa em cada tipo, mais os acréscimos provados no jogo). Propriedades aceitas só num contexto ficam em
// "conditional" (collection_index no stack_panel: só com collection_name no pai direto, Content Log da 1.7.20).
// Motivo: o jogo só avisa no Content Log ("Unknown property [collection_index]" num label, "[collection_name]" num
// panel) e segue sem a propriedade. Nos testes de 23/11 (1.7.18 e 1.7.19) isso deixou telas inteiras vazias.
// Também falha com "not" dentro do operando de outro "not" (teste da 1.7.20: o jogo leu "(not (not E))" como "(not E)", e
// textos sumiram ou duplicaram em todas as telas du2). E falha com expressão (source_property_name) que usa #form_button_text sem "'§r' + " na frente: texto que
// começa com dígito vira número na expressão, e a subtração ou a comparação dá vazio ou falso (teste da 1.7.19).
// E falha com tamanho circular: pai com o eixo medido pelos filhos ("100%c") e filho medido pelo pai no mesmo eixo
// ("100%" ou "fill"). O Minecraft 26.70 recusa ("unsolvable layout rule set for controls", teste de 10/12, du2_mental).
// E falha com subtração de texto ("(S - 'p') = S") numa expressão com and/or: no teste de 10/12 as únicas listas com
// esse formato (Habilidades, Treino, Treino físico e mental) mostraram as linhas que deviam sumir; cada subtração vai
// sozinha num controle (o gerador aninha).
// E falha com o mesmo $update_string em mais de um preserved_title_display (em qualquer arquivo): o template lê o
// valor pelo nome do painel filho (source_control_name = $update_string), e com nomes repetidos um rótulo lê o de
// outro (teste de 10/12: o HUD do treino mental mostrou os valores das flexões; "train_vals:" tinha 5 cópias).
// Uso: node tools/check-ui-props.mjs [pasta ui ...]   (sem argumentos: Dragon Universe_rp/ui)
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { RP, Report, isMain, readJson, rel, walk } from "./lib/common.mjs";

const TABLE = path.join(path.dirname(fileURLToPath(import.meta.url)), "ui", "ui_props.json");
const SKIP_FILES = new Set(["_ui_defs.json", "_global_variables.json"]);

export async function run(dirs = []) {
  const report = new Report("check-ui-props — propriedades por tipo de controle (JSON UI)");
  const table = JSON.parse(fs.readFileSync(TABLE, "utf8"));
  const allowed = Object.fromEntries(Object.entries(table.types).map(([t, props]) => [t, new Set(props)]));
  const roots = dirs.length ? dirs.map((d) => path.resolve(d)) : [path.join(RP, "ui")];

  // 1) todas as definições (namespace.nome -> { node, key, ns, file })
  const defs = new Map();
  const files = roots.flatMap((r) => walk(r, (f) => f.endsWith(".json") && !SKIP_FILES.has(path.basename(f))));
  for (const file of files) {
    const { data, error } = readJson(file);
    if (error || !data || typeof data !== "object") continue; // erro de sintaxe é do validate-json
    const ns = data.namespace;
    if (typeof ns !== "string") continue;
    for (const [key, node] of Object.entries(data)) {
      if (key === "namespace" || !node || typeof node !== "object" || Array.isArray(node)) continue;
      defs.set(`${ns}.${key.split("@")[0]}`, { node, key, ns, file });
    }
  }

  // 2) tipo de um controle: o próprio "type" ou o da definição herdada por @
  const typeOf = (ns, key, node, depth = 0) => {
    if (typeof node.type === "string") return node.type;
    const at = key.indexOf("@");
    if (at < 0 || depth > 40) return null;
    let ref = key.slice(at + 1);
    if (!ref.includes(".")) ref = `${ns}.${ref}`;
    const d = defs.get(ref);
    if (d) return typeOf(d.ns, d.key, d.node, depth + 1);
    return table.vanilla_refs[ref] ?? null;
  };

  // propriedade própria ou herdada por @ (só definições do RP)
  const propOf = (ns, key, node, prop, depth = 0) => {
    if (prop in node) return node[prop];
    const at = key.indexOf("@");
    if (at < 0 || depth > 40) return undefined;
    let ref = key.slice(at + 1);
    if (!ref.includes(".")) ref = `${ns}.${ref}`;
    const d = defs.get(ref);
    return d ? propOf(d.ns, d.key, d.node, prop, depth + 1) : undefined;
  };
  // propriedades aceitas só em certo contexto (table.conditional): hoje, collection_index no stack_panel só quando o
  // pai direto tem collection_name. Verificado no lugar de uso (pai x filho, com herança), não na definição solta.
  const conditional = table.conditional ?? {};
  const conditionalBad = new Map();
  const checkConditional = (ns, key, node, type, parent, file, where) => {
    const rules = conditional[type];
    if (!rules || !parent) return;
    for (const [prop, rule] of Object.entries(rules)) {
      if (propOf(ns, key, node, prop) === undefined) continue;
      if (rule === "parent_collection_name" && propOf(parent.ns, parent.key, parent.node, "collection_name") !== undefined) continue;
      const id = `${rel(file)}: ${type}.${prop} sem collection_name no pai direto`;
      const b = conditionalBad.get(id) ?? { count: 0, example: where };
      b.count++;
      conditionalBad.set(id, b);
    }
  };

  let checked = 0;
  let untyped = 0;
  const bad = new Map(); // "arquivo: tipo.prop" -> { count, example }
  const rawText = new Map(); // "arquivo: expressão" -> { count, example }
  const RAW = /#form_button_text(?![A-Za-z0-9_])/g;
  // "not" dentro do operando de outro "not": o jogo avalia errado (teste da 1.7.20: "(not (not E))" deu "(not E)").
  const nestedNot = new Map(); // "arquivo: expressão" -> { count, example }
  const NOT = /\bnot\b/g;
  const hasNestedNot = (expr) => {
    const e = expr.replace(/'[^']*'/g, "''"); // texto entre aspas não conta
    for (const m of e.matchAll(NOT)) {
      let i = m.index + 3;
      while (e[i] === " ") i++;
      let end = i;
      if (e[i] === "(") {
        for (let depth = 0; end < e.length; end++) {
          if (e[end] === "(") depth++;
          else if (e[end] === ")" && --depth === 0) break;
        }
      } else {
        while (end < e.length && /[#$A-Za-z0-9_.]/.test(e[end])) end++;
      }
      if (/\bnot\b/.test(e.slice(i, end + 1))) return true;
    }
    return false;
  };
  const subInLogic = new Map();
  const hasSubInLogic = (expr) => {
    const e = expr.replace(/'[^']*'/g, "''");
    return /\)\s*-\s*''/.test(e) && /\b(and|or)\b/.test(e);
  };
  // aviso (não erro): #visible por subtração sobre o texto do botão ou o título do HUD, fora do preserved_title_display.
  // Decisão de 10/12: telas novas só com igualdade. O que resta (rótulos ativo/inativo com "*", tokens do HUD) está
  // listado aqui até ser trocado; vira erro quando zerar.
  const subVisible = new Map(); // arquivo -> n
  // texto mostrado (target que não é #visible) com "('§r' + X) - '§r...'": a subtração leva o '§r' junto e um valor
  // que começa com dígito vira número e some (teste de 11/12: "Pontos de habilidade" sem o número, pts;0 -> 0). Só
  // códigos com ";" (pts;, mul;, day;...): o '§r*' dos rótulos ativos tira o '*' de textos que não começam com dígito.
  const lostSr = new Map();
  const checkBindings = (node, file, where) => {
    if (!Array.isArray(node.bindings)) return;
    for (const b of node.bindings) {
      const expr = b && typeof b.source_property_name === "string" ? b.source_property_name : null;
      if (!expr) continue;
      if (b.target_property_name !== "#visible" && /^\(\('§r' \+ #[A-Za-z_]+\) - '§r[^']*;'\)$/.test(expr)) {
        const id = `${rel(file)}: ${expr}`;
        lostSr.set(id, (lostSr.get(id) ?? 0) + 1);
      }
      if (b.target_property_name === "#visible" && /#(form_button_text|hud_title_text_string)\)?\s*-\s*'/.test(expr))
        subVisible.set(rel(file), (subVisible.get(rel(file)) ?? 0) + 1);
      if (hasSubInLogic(expr)) {
        const id = `${rel(file)}: ${expr}`;
        const r = subInLogic.get(id) ?? { count: 0, example: where };
        r.count++;
        subInLogic.set(id, r);
      }
      if (hasNestedNot(expr)) {
        const id = `${rel(file)}: ${expr}`;
        const r = nestedNot.get(id) ?? { count: 0, example: where };
        r.count++;
        nestedNot.set(id, r);
      }
      for (const m of expr.matchAll(RAW)) {
        if (expr.slice(Math.max(0, m.index - 7), m.index) === "'§r' + ") continue;
        const id = `${rel(file)}: ${expr}`;
        const r = rawText.get(id) ?? { count: 0, example: where };
        r.count++;
        rawText.set(id, r);
        break;
      }
    }
  };
  // tamanho circular: o eixo do pai depende dos filhos (%c) e o do filho depende do pai (% sem c, ou fill)
  const cycles = new Map(); // "arquivo: caminho" -> { count, example }
  const byChildren = (v) => typeof v === "string" && /%c\b/.test(v);
  const byParent = (v) => typeof v === "string" && (v === "fill" || /%(?![a-z])/.test(v));
  const checkCycle = (ns, key, node, parent, file, where) => {
    if (!parent) return;
    const ps = propOf(parent.ns, parent.key, parent.node, "size");
    const cs = propOf(ns, key, node, "size");
    if (!Array.isArray(ps) || !Array.isArray(cs)) return;
    for (const a of [0, 1]) {
      if (!byChildren(ps[a]) || !byParent(cs[a])) continue;
      const id = `${rel(file)}: ${where} (${a ? "altura" : "largura"} ${JSON.stringify(cs[a])} dentro de ${JSON.stringify(ps[a])})`;
      const r = cycles.get(id) ?? { count: 0, example: where };
      r.count++;
      cycles.set(id, r);
    }
  };
  const updateStrings = new Map(); // $update_string -> [onde]
  const visit = (ns, key, node, file, where, parent = null) => {
    if (!node || typeof node !== "object" || Array.isArray(node)) return;
    const name = key.split("@")[0];
    if (key.includes("@templates.preserved_title_display") && typeof node.$update_string === "string") {
      const list = updateStrings.get(node.$update_string) ?? [];
      list.push(`${rel(file)}: ${where}${name}`);
      updateStrings.set(node.$update_string, list);
    }
    const type = typeOf(ns, key, node);
    checkCycle(ns, key, node, parent, file, `${where}${name}`);
    checkBindings(node, file, `${where}${name}`);
    if (type) checkConditional(ns, key, node, type, parent, file, `${where}${name}`);
    if (type === null) untyped++;
    else if (!allowed[type]) {
      report.warn("Tipo de controle desconhecido", `${rel(file)}: ${where}${name} (type "${type}")`);
    } else {
      checked++;
      for (const prop of Object.keys(node)) {
        if (prop.startsWith("$") || allowed[type].has(prop) || conditional[type]?.[prop]) continue;
        const id = `${rel(file)}: ${type}.${prop}`;
        const b = bad.get(id) ?? { count: 0, example: `${where}${name}` };
        b.count++;
        bad.set(id, b);
      }
    }
    if (Array.isArray(node.controls)) {
      for (const entry of node.controls) {
        if (!entry || typeof entry !== "object") continue;
        for (const [k, v] of Object.entries(entry)) visit(ns, k, v, file, `${where}${name}/`, { ns, key, node });
      }
    }
  };
  for (const { node, key, ns, file } of defs.values()) visit(ns, key, node, file, `${ns}.`);

  for (const [id, { count, example }] of bad) {
    report.error("Propriedade que o tipo não aceita (o jogo ignora e avisa no Content Log)", `${id} — ${count}× (ex.: ${example})`);
  }
  for (const [id, { count, example }] of conditionalBad) {
    report.error("Propriedade fora do contexto em que o jogo aceita (avisa \"Unknown property\" no Content Log)", `${id} — ${count}× (ex.: ${example})`);
  }
  for (const [id, { count, example }] of nestedNot) {
    report.error("Expressão com \"not\" dentro de outro \"not\" (o jogo avalia errado; use De Morgan com and)", `${id} — ${count}× (ex.: ${example})`);
  }
  for (const [id, n] of lostSr) {
    report.error("Texto por subtração que tira o '§r' da frente (valor que começa com dígito vira número e some)", `${id} — ${n}×`);
  }
  for (const [f, n] of subVisible) {
    report.warn("#visible por subtração sobre #form_button_text/#hud_title_text_string (decisão de 10/12: prefira igualdade)", `${f} — ${n}×`);
  }
  for (const [u, list] of updateStrings) {
    if (list.length > 1) report.error("$update_string repetido em preserved_title_display (um rótulo lê o valor de outro)", `"${u}" — ${list.length}×: ${list.join("; ")}`);
  }
  for (const [id, { count, example }] of subInLogic) {
    report.error("Subtração de texto numa expressão com and/or (o jogo avalia errado; uma subtração por controle)", `${id} — ${count}× (ex.: ${example})`);
  }
  for (const [id, { count }] of cycles) {
    report.error("Tamanho circular: filho medido pelo pai num eixo que o pai mede pelos filhos (o jogo recusa: \"unsolvable layout rule set\")", `${id} — ${count}×`);
  }
  for (const [id, { count, example }] of rawText) {
    report.error("Expressão com #form_button_text sem \"'§r' + \" (texto com dígito no começo vira número)", `${id} — ${count}× (ex.: ${example})`);
  }
  report.summary = `${files.length} arquivos, ${checked} controles verificados, ${untyped} sem tipo conhecido (herdam de fora)`;
  return report;
}

if (isMain(import.meta.url)) (await run(process.argv.slice(2))).finish();
