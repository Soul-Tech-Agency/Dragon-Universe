// Flags de depuração nos scripts do BP (DU_TRAVEL_TIMING e DEBUG_*), usados por tools/package-addon.mjs:
// o pacote normal falha se algum estiver ligado; o --debug liga os pedidos só na cópia que entra no zip.
//
// Formas reconhecidas (busca global, várias na mesma linha):
//   export const DU_TRAVEL_TIMING = false;   const|let|var|export, com ou sem "export"
//   DEBUG_PERF: false,  "DEBUG_PERF": 0,  'DEBUG_X': !1   chave de objeto com aspas opcionais
//   valores: true | false | !0 | !1 | 1 | 0   (ligado = true, !0, 1)
// Fora da conta: comentários (// e /* */), acesso por membro (CONFIG.DEBUG_PERF = true) e comparações (==, ===).

const NAME = String.raw`DU_TRAVEL_TIMING|DEBUG_[A-Z0-9_]+`;
// grupos: 1 prefixo (declaração), 2 aspa, 3 nome, 4 separador, 5 valor
const FLAG = new RegExp(
  String.raw`(?<![\w$.])((?:export\s+)?(?:(?:const|let|var)\s+)?)(["']?)(${NAME})\2(\s*(?::|=(?!=))\s*)(true|false|!0|!1|1|0)(?![\w$.])`,
  "g",
);
const ON = new Set(["true", "!0", "1"]);
const TURN_ON = { false: "true", "!1": "!0", 0: "1", true: "true", "!0": "!0", 1: "1" };

/** Troca o conteúdo de comentários por espaços (mantém posições e quebras de linha). Strings e templates são
 *  respeitados para que "//" dentro deles não vire comentário. */
export function maskComments(text) {
  const out = text.split("");
  let i = 0, quote;
  while (i < text.length) {
    const c = text[i], n = text[i + 1];
    if (quote) {
      if (c === "\\") i += 2;
      else { if (c === quote) quote = undefined; i++; }
    } else if (c === "'" || c === '"' || c === "`") { quote = c; i++; }
    else if (c === "/" && n === "/") { while (i < text.length && text[i] !== "\n") out[i++] = " "; }
    else if (c === "/" && n === "*") {
      const end = text.indexOf("*/", i + 2), stop = end < 0 ? text.length : end + 2;
      for (; i < stop; i++) if (text[i] !== "\n" && text[i] !== "\r") out[i] = " ";
    } else i++;
  }
  return out.join("");
}

/** Lista os flags do texto: { name, value (cru), on, line, index, length }. */
export function scanFlags(text) {
  const masked = maskComments(text), found = [];
  for (const m of masked.matchAll(FLAG)) {
    const valueIndex = m.index + m[0].length - m[5].length;
    found.push({ name: m[3], value: m[5], on: ON.has(m[5]), line: text.slice(0, m.index).split("\n").length, valueIndex });
  }
  return found;
}

/** Liga os flags (todos, ou só os de `only`) mantendo a forma do valor: false→true, !1→!0, 0→1. */
export function enableFlags(text, only) {
  let out = text;
  for (const f of scanFlags(text).reverse()) {
    if (only && !only.has(f.name)) continue;
    out = out.slice(0, f.valueIndex) + TURN_ON[f.value] + out.slice(f.valueIndex + f.value.length);
  }
  return out;
}
