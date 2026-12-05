// Testa tools/lib/debug-flags.mjs (a trava de flags de depuração do package-addon): uma forma por caso, mais a
// varredura dos scripts reais do BP. Uso: node tools/test-debug-flags.mjs
import fs from "node:fs";
import path from "node:path";
import url from "node:url";
import { scanFlags, enableFlags, maskComments } from "./lib/debug-flags.mjs";

const ROOT = path.resolve(path.dirname(url.fileURLToPath(import.meta.url)), "..");
let failed = 0;
const check = (name, ok, detail = "") => {
  console.log((ok ? "ok    " : "FALHA ") + name + (ok || detail === "" ? "" : " — " + detail));
  if (!ok) failed++;
};
const flagsOf = (text) => scanFlags(text).map((f) => f.name + "=" + f.value + (f.on ? "(ligado)" : ""));
const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);

// Cada forma: [descrição, texto, flags esperados, texto depois do --debug]
const CASES = [
  ["export const = false", "export const DU_TRAVEL_TIMING = false;", ["DU_TRAVEL_TIMING=false"], "export const DU_TRAVEL_TIMING = true;"],
  ["export const = true (ligado)", "export const DU_TRAVEL_TIMING = true;", ["DU_TRAVEL_TIMING=true(ligado)"], "export const DU_TRAVEL_TIMING = true;"],
  ["const", "const DEBUG_A = false;", ["DEBUG_A=false"], "const DEBUG_A = true;"],
  ["let", "let DEBUG_A = 0;", ["DEBUG_A=0"], "let DEBUG_A = 1;"],
  ["var", "var DEBUG_A = !1;", ["DEBUG_A=!1"], "var DEBUG_A = !0;"],
  ["export let", "export let DEBUG_A=false", ["DEBUG_A=false"], "export let DEBUG_A=true"],
  ["chave sem aspas", "  DEBUG_PERF: false,", ["DEBUG_PERF=false"], "  DEBUG_PERF: true,"],
  ["chave com aspas duplas", '{ "DEBUG_PERF": false }', ["DEBUG_PERF=false"], '{ "DEBUG_PERF": true }'],
  ["chave com aspas simples", "{ 'DEBUG_PERF' : 0 }", ["DEBUG_PERF=0"], "{ 'DEBUG_PERF' : 1 }"],
  ["valor !0 (ligado)", "DEBUG_A: !0,", ["DEBUG_A=!0(ligado)"], "DEBUG_A: !0,"],
  ["valor 1 (ligado)", "DEBUG_A: 1,", ["DEBUG_A=1(ligado)"], "DEBUG_A: 1,"],
  ["valor !1", "DEBUG_A: !1,", ["DEBUG_A=!1"], "DEBUG_A: !0,"],
  ["valor 0", "DEBUG_A: 0,", ["DEBUG_A=0"], "DEBUG_A: 1,"],
  ["vários na mesma linha", "var CFG = { DEBUG_A: !1, \"DEBUG_B\": 0, DEBUG_C: true }, DU_TRAVEL_TIMING = false;",
    ["DEBUG_A=!1", "DEBUG_B=0", "DEBUG_C=true(ligado)", "DU_TRAVEL_TIMING=false"],
    "var CFG = { DEBUG_A: !0, \"DEBUG_B\": 1, DEBUG_C: true }, DU_TRAVEL_TIMING = true;"],
  ["comentário de linha não conta", "// DEBUG_A = true\nDEBUG_B: false // DEBUG_C: true", ["DEBUG_B=false"], "// DEBUG_A = true\nDEBUG_B: true // DEBUG_C: true"],
  ["comentário de bloco não conta", "/* DEBUG_A: true,\n DEBUG_B = 1 */ DEBUG_C: 0", ["DEBUG_C=0"], "/* DEBUG_A: true,\n DEBUG_B = 1 */ DEBUG_C: 1"],
  ["acesso por membro não conta", "CONFIG.DEBUG_PERF = true; x.DEBUG_A: 1", [], "CONFIG.DEBUG_PERF = true; x.DEBUG_A: 1"],
  ["comparação não conta", "if (DEBUG_A == true || DEBUG_B === 1) {}", [], "if (DEBUG_A == true || DEBUG_B === 1) {}"],
  ["nome maior ou valor maior não conta", "DEBUG_A: 10, DEBUG_B: trueish, MY_DEBUG_C: true", [], "DEBUG_A: 10, DEBUG_B: trueish, MY_DEBUG_C: true"],
  ["\"//\" dentro de string não abre comentário", 'const u = "http://x"; DEBUG_A: false', ["DEBUG_A=false"], 'const u = "http://x"; DEBUG_A: true'],
  ["CRLF", "DEBUG_A: false,\r\nDEBUG_B: 0,\r\n", ["DEBUG_A=false", "DEBUG_B=0"], "DEBUG_A: true,\r\nDEBUG_B: 1,\r\n"],
];
for (const [name, text, expected, debug] of CASES) {
  const got = flagsOf(text);
  check(name, same(got, expected), JSON.stringify(got));
  const after = enableFlags(text);
  check(name + " — --debug", after === debug, JSON.stringify(after));
}
{
  const text = "DEBUG_A: false, DEBUG_B: 0, DU_TRAVEL_TIMING = false";
  check("--debug=DEBUG_B só liga esse", enableFlags(text, new Set(["DEBUG_B"])) === "DEBUG_A: false, DEBUG_B: 1, DU_TRAVEL_TIMING = false");
  check("linha informada", scanFlags("a\nb\n  DEBUG_X: true")[0]?.line === 3);
  const src = "a // b\nc /* d\ne */ f", masked = maskComments(src);
  check("maskComments mantém o tamanho e as quebras", masked.length === src.length && masked === "a     \nc     \n     f", JSON.stringify(masked));
}

// Scripts reais: os 4 flags conhecidos, todos desligados; o --debug liga os 4 e não mexe em mais nada.
const SCRIPTS = path.join(ROOT, "Dragon Universe_bp", "scripts");
const files = fs.readdirSync(SCRIPTS, { recursive: true }).filter((f) => f.endsWith(".js")).map((f) => path.join(SCRIPTS, f));
const real = files.flatMap((f) => scanFlags(fs.readFileSync(f, "utf8")).map((x) => path.relative(SCRIPTS, f).split(path.sep).join("/") + ":" + x.name + "=" + x.value));
check("scripts reais: os 4 flags, todos desligados", same(real.sort(), ["config/config.js:DEBUG_DAMAGE=false", "config/config.js:DEBUG_PERF=false", "training/mental.js:DEBUG_DAMAGE=false", "travel_timing.js:DU_TRAVEL_TIMING=false"]), JSON.stringify(real));
let changedFiles = 0, changedChars = 0;
for (const f of files) {
  const text = fs.readFileSync(f, "utf8"), after = enableFlags(text);
  if (after !== text) { changedFiles++; changedChars += [...after].filter((c, i) => c !== text[i]).length; }
}
check("scripts reais: --debug muda só 3 arquivos", changedFiles === 3, String(changedFiles));

console.log(failed ? "\n" + failed + " falha(s)." : "\nTudo certo.");
process.exit(failed ? 1 : 0);
