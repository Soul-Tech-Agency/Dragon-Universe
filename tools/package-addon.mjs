// Gera dist/Dragon-Universe-<versão>.mcaddon com os dois packs, para instalar com dois cliques.
// A versão vem dos manifests. Suba a versão nos dois manifests antes de distribuir um pacote novo:
// com a mesma versão, o Minecraft mantém o pack antigo que já estiver instalado.
// Uso: node tools/package-addon.mjs   (sem dependências: o .mcaddon é um zip montado aqui com o zlib do Node)
//
// Flags de depuração (DU_TRAVEL_TIMING e DEBUG_*, nos scripts do BP): no código ficam false.
// - Pacote normal: o script FALHA se algum desses flags estiver true, e não gera nada.
// - Pacote de depuração, explícito: node tools/package-addon.mjs --debug  (liga todos)
//   ou --debug=DEBUG_PERF,DU_TRAVEL_TIMING (só esses). Os flags são ligados só na cópia que entra no zip; o código
//   não muda. Sai como dist/Dragon-Universe-<versão>-debug.mcaddon.
import fs from "node:fs";
import path from "node:path";
import url from "node:url";
import zlib from "node:zlib";

const root = path.resolve(path.dirname(url.fileURLToPath(import.meta.url)), "..");
const packs = ["Dragon Universe_bp", "Dragon Universe_rp"];
const versionOf = (p) => JSON.parse(fs.readFileSync(path.join(root, p, "manifest.json"), "utf8")).header.version.join(".");
const version = versionOf(packs[0]);
if (version !== versionOf(packs[1])) throw new Error(`versões diferentes nos manifests: BP ${version} × RP ${versionOf(packs[1])}`);

const args = process.argv.slice(2);
const unknown = args.filter((a) => a !== "--debug" && !a.startsWith("--debug="));
if (unknown.length) {
  console.error("Opção desconhecida: " + unknown.join(" ") + "\nUso: node tools/package-addon.mjs [--debug | --debug=FLAG,FLAG...]");
  process.exit(2);
}
const debugArg = args.find((a) => a === "--debug" || a.startsWith("--debug="));
const debugOnly = debugArg?.startsWith("--debug=") ? new Set(debugArg.slice(8).split(",").filter(Boolean)) : undefined;

// Uma linha de flag: "export const DU_TRAVEL_TIMING = false;" ou "DEBUG_PERF: false," (comentário no fim é permitido).
const FLAG_LINE = /^(\s*(?:export\s+)?(?:const\s+)?)(DU_TRAVEL_TIMING|DEBUG_[A-Z0-9_]+)(\s*[:=]\s*)(true|false)\b/;
const isFlagScript = (rel) => rel.startsWith("Dragon Universe_bp/scripts/") && rel.endsWith(".js");
function scanFlags(rel, text) {
  const found = [];
  text.split(/\r?\n/).forEach((line, i) => {
    const m = line.match(FLAG_LINE);
    if (m) found.push({ rel, line: i + 1, name: m[2], value: m[4] === "true" });
  });
  return found;
}
function enableFlags(text) {
  return text.replace(new RegExp(FLAG_LINE.source, "gm"), (all, pre, name, sep) => (!debugOnly || debugOnly.has(name) ? pre + name + sep + "true" : all));
}

const CRC = new Int32Array(256).map((_, n) => {
  let c = n;
  for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
  return c;
});
function crc32(buf) {
  let c = -1;
  for (const b of buf) c = CRC[(c ^ b) & 255] ^ (c >>> 8);
  return (c ^ -1) >>> 0;
}

function listFiles(dir, base = dir) {
  const out = [];
  for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
    const p = path.join(dir, e.name);
    if (e.isDirectory()) out.push(...listFiles(p, base));
    else out.push(p);
  }
  return out;
}

const files = packs.flatMap((pack) => listFiles(path.join(root, pack)));
const relOf = (file) => path.relative(root, file).split(path.sep).join("/");
const flags = files.filter((f) => isFlagScript(relOf(f))).flatMap((f) => scanFlags(relOf(f), fs.readFileSync(f, "utf8")));
const on = flags.filter((f) => f.value);
if (on.length) {
  console.error("Flag de depuração ligado no código (deixe false e use --debug para o pacote de depuração):");
  for (const f of on) console.error(`  ${f.rel}:${f.line} ${f.name} = true`);
  process.exit(1);
}
if (debugOnly) {
  const missing = [...debugOnly].filter((n) => !flags.some((f) => f.name === n));
  if (missing.length) {
    console.error("Flag pedido em --debug não existe nos scripts: " + missing.join(", "));
    process.exit(2);
  }
}
const enabled = debugArg ? [...new Set(flags.map((f) => f.name).filter((n) => !debugOnly || debugOnly.has(n)))] : [];

const local = [];
const central = [];
let offset = 0;
{
  for (const file of files) {
    const rel = relOf(file);
    const name = Buffer.from(rel, "utf8");
    let data = fs.readFileSync(file);
    if (debugArg && isFlagScript(rel)) {
      const text = data.toString("utf8"), changed = enableFlags(text);
      if (changed !== text) data = Buffer.from(changed, "utf8");
    }
    const packed = zlib.deflateRawSync(data, { level: 9 });
    const crc = crc32(data);
    const head = Buffer.alloc(30);
    head.writeUInt32LE(0x04034b50, 0);
    head.writeUInt16LE(20, 4); // versão necessária
    head.writeUInt16LE(0x0800, 6); // nomes em UTF-8
    head.writeUInt16LE(8, 8); // deflate
    head.writeUInt32LE(crc, 14);
    head.writeUInt32LE(packed.length, 18);
    head.writeUInt32LE(data.length, 22);
    head.writeUInt16LE(name.length, 26);
    local.push(head, name, packed);
    const cen = Buffer.alloc(46);
    cen.writeUInt32LE(0x02014b50, 0);
    cen.writeUInt16LE(20, 4);
    cen.writeUInt16LE(20, 6);
    cen.writeUInt16LE(0x0800, 8);
    cen.writeUInt16LE(8, 10);
    cen.writeUInt32LE(crc, 16);
    cen.writeUInt32LE(packed.length, 20);
    cen.writeUInt32LE(data.length, 24);
    cen.writeUInt16LE(name.length, 28);
    cen.writeUInt32LE(offset, 42);
    central.push(cen, name);
    offset += head.length + name.length + packed.length;
  }
}
const centralBuf = Buffer.concat(central);
const end = Buffer.alloc(22);
end.writeUInt32LE(0x06054b50, 0);
const count = central.length / 2;
end.writeUInt16LE(count, 8);
end.writeUInt16LE(count, 10);
end.writeUInt32LE(centralBuf.length, 12);
end.writeUInt32LE(offset, 16);

const dist = path.join(root, "dist");
fs.mkdirSync(dist, { recursive: true });
const out = path.join(dist, `Dragon-Universe-${version}${debugArg ? "-debug" : ""}.mcaddon`);
fs.writeFileSync(out, Buffer.concat([...local, centralBuf, end]));
console.log(`gerado: dist/${path.basename(out)} (${count} arquivos, ${(fs.statSync(out).size / 1048576).toFixed(1)} MB)`);
console.log(debugArg ? "PACOTE DE DEPURAÇÃO — flags ligados: " + enabled.join(", ") : `pacote normal: ${flags.length} flags de depuração conferidos, todos false`);
