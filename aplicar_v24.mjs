/* aplicar_v24.mjs — quadro de notas (média final + liga de Casos Clínicos) em /minhas-provas.
   Rode na RAIZ do repositório:  node aplicar_v24.mjs
   Desfazer:  git checkout -- client                                          */
import fs from "node:fs";

let ok = 0, erro = 0;
const diga = (s, m) => { console.log(`${s === "ok" ? "✔" : "✘"} ${m}`); s === "ok" ? ok++ : erro++; };

for (const d of ["client/src/components/MinhaMediaFinal.tsx",
                 "client/src/pages/MinhasProvas.tsx"])
  fs.existsSync(d) ? diga("ok", `presente ${d}`)
                   : diga("x", `FALTA ${d} — extraia o zip na raiz do repositório`);

const f = fs.existsSync("client/src/pages/MinhasProvas.tsx")
  ? fs.readFileSync("client/src/pages/MinhasProvas.tsx", "utf8") : "";
f.includes("QuadroDeNotas") ? diga("ok", "quadro de notas presente em MinhasProvas")
                            : diga("x", "MinhasProvas sem o quadro — o zip não sobrescreveu o arquivo");

const c = fs.existsSync("client/src/components/MinhaMediaFinal.tsx")
  ? fs.readFileSync("client/src/components/MinhaMediaFinal.tsx", "utf8") : "";
c.includes("TabelaCasosEquipe") ? diga("ok", "tabela da liga presente")
                                : diga("x", "MinhaMediaFinal sem a tabela da liga");

if (!fs.readFileSync("server/routers.ts", "utf8").includes("notaFinal: notaFinalRouter"))
  diga("x", "rode o v21 antes — o quadro usa a rota notaFinal");

console.log(`\n${ok} ok, ${erro} com problema.`);
console.log("Depois: git add -A && git commit -m \"Quadro de notas em Provas e Notas\" && git push");
