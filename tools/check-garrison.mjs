// Confere os pontos das guarnições dos marcos (SPECS de world_landmarks.js) contra as estruturas .mcstructure.
// Para cada ponto: a caixa de colisão inteira do guarda (GARRISON_BOX) cabe sem bloco sólido e com chão embaixo,
// tentando as mesmas alturas que garrisonPoint (dy 0, 1, -1, 2, -2, 3, -3). Também confere GARRISON_BOX contra o
// minecraft:collision_box dos JSON das entidades.
// Motivo: no teste da 1.7.20 os Battle Jacket (2,5 x 5,5) da Torre Red Ribbon nasciam dentro da parede, porque o
// ponto era testado com a caixa de um jogador.
// Limites: o que é sólido sai do nome do bloco (lista de passáveis abaixo), não do jogo; a parte da caixa que fica fora
// da estrutura é terreno do mundo e não dá para checar aqui (vira aviso, com quantas colunas ficaram fora).
// Uso: node tools/check-garrison.mjs
import fs from "node:fs";
import path from "node:path";
import { BP, Report, isMain, readJson, rel, walk } from "./lib/common.mjs";
import { readMcstructure, structureParts } from "./mcstructure.mjs";

const SCRIPT = path.join(BP, "scripts", "world_landmarks.js");
const DY = [0, 1, -1, 2, -2, 3, -3]; // a mesma ordem de garrisonPoint

// blocos que o jogo não trata como sólidos (a lista cobre o que aparece nas estruturas dos marcos)
const PASSABLE = [/^minecraft:air$/, /structure_void$/, /light_block/, /torch/, /_sign$/, /^minecraft:standing_sign$/, /^minecraft:wall_sign$/, /button$/, /^minecraft:lever$/, /carpet$/,
  /flower|tulip|poppy|dandelion|orchid|allium|azure_bluet|oxeye|cornflower|lily_of_the_valley/, /sapling/, /^minecraft:(short_grass|tallgrass|tall_grass|fern|large_fern|deadbush|vine)$/,
  /rail$/, /banner$/, /pressure_plate$/, /^minecraft:redstone_wire$/, /^minecraft:snow_layer$/, /^minecraft:ladder$/];
const passable = (name) => PASSABLE.some((r) => r.test(name));

function balanced(text, from) {
  let depth = 0;
  for (let i = from; i < text.length; i++) {
    if (text[i] === "{" || text[i] === "[") depth++;
    else if (text[i] === "}" || text[i] === "]") if (--depth === 0) return text.slice(from, i + 1);
  }
  throw new Error("chaves sem fechar a partir de " + from);
}

/** Lê do script a tabela de caixas e as specs com guarnição (só as de peça única, single(...)). */
function readSpecs(source) {
  const boxAt = source.indexOf("const GARRISON_BOX = ");
  if (boxAt < 0) throw new Error("GARRISON_BOX não achado em " + rel(SCRIPT));
  const boxes = new Function("return " + balanced(source, source.indexOf("{", boxAt)))();
  const specs = [];
  const re = /\{ key: "([a-z_]+)", dim: "[a-z_]+", size: \{ x: (\d+), y: (\d+), z: (\d+) \}, pieces: (single|grid)\("([^"]+)"/g;
  for (let m; (m = re.exec(source)); ) {
    const end = source.indexOf("\n  { key: ", m.index + 1);
    const body = source.slice(m.index, end < 0 ? undefined : end);
    const g = body.indexOf("garrison: {");
    if (g < 0) continue;
    const garrison = new Function("GARRISON_EVERY", "return " + balanced(body, body.indexOf("{", g)))(0);
    specs.push({ key: m[1], size: [+m[2], +m[3], +m[4]], kind: m[5], structure: m[6], garrison });
  }
  return { boxes, specs };
}

function loadStructure(id) {
  const [ns, name] = id.split(":");
  const file = path.join(BP, "structures", ns, name + ".mcstructure");
  const { size, layers, palette } = structureParts(readMcstructure(file));
  const names = palette.v.items.map((e) => e.find(([k]) => k.v === "name")[1].v.v);
  const [sx, sy, sz] = size;
  // índice ZYX do Bedrock: ((x * sy) + y) * sz + z
  const solid = (x, y, z) => {
    if (x < 0 || z < 0 || x >= sx || z >= sz) return undefined; // fora da área: terreno do mundo
    if (y < 0) return true; // embaixo da estrutura: a fundação (spec.foundation) enche até o chão
    if (y >= sy) return false; // acima: ar
    const i = layers[0][(x * sy + y) * sz + z];
    return i >= 0 && !passable(names[i]);
  };
  const nameAt = (x, y, z) => { const i = layers[0][(x * sy + y) * sz + z]; return i >= 0 ? names[i] : "vazio"; };
  return { file, size, solid, nameAt };
}

/** Mesmo teste de isSafeStanding (travel_safety.js), em coordenadas locais da estrutura. */
function fits(st, p, box) {
  const half = box.width / 2 - 0.0001;
  const fy = Math.floor(p.y), headY = Math.floor(p.y + box.height - 0.0001);
  const cells = (c) => { const out = []; for (let v = Math.floor(c - half); v <= Math.floor(c + half); v++) out.push(v); return out; };
  let outside = 0;
  const blocked = [];
  for (const x of cells(p.x)) for (const z of cells(p.z)) {
    const floor = st.solid(x, fy - 1, z);
    if (floor === undefined) { outside++; continue; }
    if (!floor) blocked.push(`sem chão em ${x},${fy - 1},${z} (${st.nameAt(x, fy - 1, z)})`);
    for (let y = fy; y <= headY; y++) if (st.solid(x, y, z)) blocked.push(`${st.nameAt(x, y, z)} em ${x},${y},${z}`);
  }
  return { ok: !blocked.length, outside, blocked };
}

export async function run() {
  const report = new Report("check-garrison — pontos das guarnições contra as estruturas");
  const { boxes, specs } = readSpecs(fs.readFileSync(SCRIPT, "utf8"));

  // GARRISON_BOX contra os JSON
  const jsonBox = {};
  for (const file of walk(path.join(BP, "entities"), (f) => f.endsWith(".json"))) {
    const ent = readJson(file).data?.["minecraft:entity"];
    const id = ent?.description?.identifier;
    if (!(id in boxes)) continue;
    const found = [ent.components?.["minecraft:collision_box"], ...Object.values(ent.component_groups ?? {}).map((g) => g["minecraft:collision_box"])].filter(Boolean);
    jsonBox[id] = found;
    for (const b of found) if (b.width !== boxes[id].width || b.height !== boxes[id].height)
      report.error("caixa diferente do JSON", `${id}: GARRISON_BOX ${boxes[id].width}x${boxes[id].height}, ${rel(file)} tem ${b.width}x${b.height}`);
  }
  for (const id of Object.keys(boxes)) if (!jsonBox[id]?.length) report.error("caixa sem JSON", `${id}: nenhum minecraft:collision_box achado em entities/`);

  const lines = [];
  for (const spec of specs) {
    if (spec.kind !== "single") { report.warn("não checado", `${spec.key}: estrutura em várias peças`); continue; }
    const st = loadStructure(spec.structure);
    if (st.size.join() !== spec.size.join()) report.error("tamanho", `${spec.key}: spec ${spec.size.join("x")}, ${rel(st.file)} ${st.size.join("x")}`);
    spec.garrison.mobs.forEach((mob, i) => {
      const box = boxes[mob.type];
      if (!box) { report.error("caixa", `${spec.key}[${i}]: ${mob.type} sem GARRISON_BOX`); return; }
      if (!mob.n) { lines.push(`${spec.key}[${i}] ${mob.type} n: 0 (desligado, a entrada fica pela ordem das tags)`); return; }
      const spread = mob.spread ?? 0;
      let good = 0, total = 0, outsideMax = 0, firstFail;
      const dys = new Set();
      for (let ox = -spread; ox <= spread; ox++) for (let oz = -spread; oz <= spread; oz++) {
        total++;
        let hit;
        for (const dy of DY) {
          const r = fits(st, { x: mob.at[0] + ox + 0.5, y: mob.at[1] + dy, z: mob.at[2] + oz + 0.5 }, box);
          if (r.ok) { hit = { dy, r }; break; }
          if (dy === 0 && !firstFail) firstFail = { ox, oz, r };
        }
        if (hit) { good++; dys.add(hit.dy); outsideMax = Math.max(outsideMax, hit.r.outside); }
      }
      const where = `${spec.key}[${i}] ${mob.type} n:${mob.n} em [${mob.at}]${spread ? " spread " + spread : ""}, caixa ${box.width}x${box.height}`;
      // garrisonPoint testa primeiro o ponto exato e depois até 5 sorteios no quadrado do spread
      const exact = DY.some((dy) => fits(st, { x: mob.at[0] + 0.5, y: mob.at[1] + dy, z: mob.at[2] + 0.5 }, box).ok);
      if (!good) report.error("sem lugar", `${where}: nenhuma posição cabe; no ponto exato: ${firstFail.r.blocked.slice(0, 4).join("; ")}`);
      else if (!exact && good < total) report.warn("ponto exato não cabe", `${where}: só ${good}/${total} posições do spread cabem`);
      if (outsideMax) report.warn("fora da estrutura", `${where}: ${outsideMax} coluna(s) da caixa ficam fora da estrutura (terreno do mundo, conferir no jogo)`);
      const cols = Math.pow(Math.floor(box.width / 2 - 0.0001) * 2 + 1, 2); // colunas de uma caixa centrada no bloco
      lines.push(`${where}: ` + (outsideMax >= cols ? "caixa toda fora da estrutura, sem tocar nela (só o terreno, no jogo)" : `${good}/${total} posição(ões) cabem (dy ${[...dys].join(", ") || "-"})`));
    });
  }
  report.summary = lines.join("\n     ");
  return report;
}

if (isMain(import.meta.url)) (await run()).finish();
