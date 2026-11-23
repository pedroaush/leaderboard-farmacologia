#!/usr/bin/env node
/**
 * aplicar_v21.mjs — Semana da presença começa na SEGUNDA-feira
 * (Semana 1 = 17/08/2026). Assim um QR gerado na segunda (ex.: 23/11) já é
 * da semana da aula de terça (Semana 15), e a quinta (Biomedicina) fica na
 * mesma semana da terça anterior.
 *
 *   Rodar na raiz do projeto:  node aplicar_v21.mjs
 */
import fs from "node:fs";
const rel = [];
for (const p of ["server/routers/qrcode.ts", "server/presencaUnificada.ts", "server/routers.ts"]) {
  if (!fs.existsSync(p)) { rel.push(`  ✘ ${p}: não encontrado`); continue; }
  const s = fs.readFileSync(p, "utf8");
  const de = 'process.env.SEMESTRE_INICIO || "2026-08-18"}T00:00:00-03:00';
  const n = s.split(de).length - 1;
  if (!n) { rel.push(s.includes('"2026-08-17"}T00:00:00-03:00') ? `  • ${p}: já aplicado` : p === "server/routers.ts" ? `  • ${p}: presença antiga por GPS sem data de início — nada a mudar` : `  ✘ ${p}: trecho não encontrado`); continue; }
  fs.writeFileSync(p, s.split(de).join('process.env.PRESENCA_SEMANA1 || "2026-08-17"}T00:00:00-03:00'));
  rel.push(`  ✔ ${p}: semana contada a partir da segunda 17/08 (${n} lugar${n > 1 ? "es" : ""})`);
}
console.log("\nResultado da v21:\n" + rel.join("\n") + "\n");
