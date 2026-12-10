// Testa as entradas travadas nas flexões (training/physical.js, teste de 10/12): o agachar nunca pode ser travado,
// porque a flexão é feita agachando. Extrai PHYSICAL_BLOCKED_INPUTS do código real e roda com enums falsos.
// Uso: node tools/test-physical-inputs.mjs
import fs from "node:fs";
import path from "node:path";
import url from "node:url";

const ROOT = path.resolve(path.dirname(url.fileURLToPath(import.meta.url)), "..");
const src = fs.readFileSync(path.join(ROOT, "Dragon Universe_bp", "scripts", "training", "physical.js"), "utf8").replace(/\r\n/g, "\n");
const code = src.match(/export function PHYSICAL_BLOCKED_INPUTS[\s\S]*?\n}\n/)?.[0];
if (!code) throw new Error("PHYSICAL_BLOCKED_INPUTS não encontrado");
const logs = [];
const fn = new Function("InputPermissionCategory", "console", code.replace("export ", "") + "\nreturn PHYSICAL_BLOCKED_INPUTS;")({}, { warn: (m) => logs.push(m) });
let failed = 0;
const check = (name, ok, detail = "") => { console.log((ok ? "ok    " : "FALHA ") + name + (ok || !detail ? "" : " — " + detail)); if (!ok) failed++; };

const FULL = { Camera: 1, Movement: 2, LateralMovement: 4, Sneak: 5, Jump: 6, Mount: 7, Dismount: 8, MoveForward: 9, MoveBackward: 10, MoveLeft: 11, MoveRight: 12 };
const a = fn(FULL);
check("API atual: trava andar, pulo e montaria", JSON.stringify(a) === JSON.stringify([4, 6, 7]), JSON.stringify(a));
check("API atual: não trava Movement (que inclui o agachar) nem Sneak", !a.includes(FULL.Movement) && !a.includes(FULL.Sneak));
const NO_LATERAL = { ...FULL }; delete NO_LATERAL.LateralMovement;
const b = fn(NO_LATERAL);
check("sem LateralMovement: as 4 direções", JSON.stringify(b) === JSON.stringify([9, 10, 11, 12, 6, 7]) && !b.includes(FULL.Sneak), JSON.stringify(b));
const c = fn({ Movement: 2, Jump: 6, Mount: 7 });
check("API antiga sem nenhuma categoria de andar: cai no Movement e avisa", JSON.stringify(c) === JSON.stringify([2, 6, 7]) && logs.length === 1, JSON.stringify([c, logs]));
check("physical.js usa PHYSICAL_BLOCKED_INPUTS no start e não trava Movement direto", /blockInputPermission\("physical_training", PHYSICAL_BLOCKED_INPUTS\(\)\)/.test(src) && !/InputPermissionCategory\.Movement,/.test(src));

console.log(failed ? "\n" + failed + " falha(s)." : "\nTudo certo.");
process.exit(failed ? 1 : 0);
