/* aplicar_v22.mjs — página de notas finais para o professor / super admin.
   Rode na RAIZ do repositório:  node aplicar_v22.mjs
   Desfazer:  git checkout -- client server                                   */
import fs from "node:fs";
import path from "node:path";

let ok = 0, ja = 0, erro = 0;
const diga = (s, m) => { console.log(`${{ ok: "✔", ja: "•", x: "✘" }[s]} ${m}`);
  s === "ok" ? ok++ : s === "ja" ? ja++ : erro++; };

const ler = (p) => { if (!fs.existsSync(p)) return null;
  const b = fs.readFileSync(p, "utf8");
  return { crlf: b.includes("\r\n"), txt: b.replace(/\r\n/g, "\n") }; };
const gravar = (p, f, t) => fs.writeFileSync(p, f.crlf ? t.replace(/\n/g, "\r\n") : t, "utf8");

/* 1. arquivos do zip */
for (const d of ["server/routers/notaFinal.ts", "client/src/pages/NotasFinais.tsx"])
  fs.existsSync(d) ? diga("ok", `presente ${d}`)
                   : diga("x", `FALTA ${d} — extraia o zip na raiz do repositório`);

/* 2. o v21 precisa ter rodado (router registrado) */
{
  const f = ler("server/routers.ts");
  if (!f) diga("x", "server/routers.ts não encontrado");
  else if (f.txt.includes("notaFinal: notaFinalRouter")) diga("ja", "router notaFinal já registrado (v21)");
  else {
    let t = f.txt, feito = true;
    const imp = `import { correcaoProvaRouter } from "./routers/correcaoProva";`;
    const ent = `  correcaoProva: correcaoProvaRouter,`;
    if (t.includes(imp) && t.includes(ent)) {
      t = t.replace(imp, `${imp}\nimport { notaFinalRouter } from "./routers/notaFinal";`)
           .replace(ent, `${ent}\n  notaFinal: notaFinalRouter,`);
      gravar("server/routers.ts", f, t);
      diga("ok", "router notaFinal registrado");
    } else { feito = false; diga("x", "âncoras de routers.ts não encontradas — rode o v21 antes"); }
    void feito;
  }
}

/* 3. rota da página no App.tsx */
{
  const p = "client/src/App.tsx", f = ler(p);
  if (!f) diga("x", `${p} não encontrado`);
  else if (f.txt.includes("NotasFinais")) diga("ja", "rota /professor/notas-finais");
  else {
    let t = f.txt;
    const imp = `import PainelProva from "@/pages/PainelProva";`;
    const rota = `      <Route path={"/professor/resultados"} component={ResultsDashboard} />`;
    if (!t.includes(imp) || !t.includes(rota)) diga("x", "âncoras de App.tsx não encontradas");
    else {
      t = t.replace(imp, `${imp}\nimport NotasFinais from "@/pages/NotasFinais";`)
           .replace(rota, `${rota}\n      <Route path={"/professor/notas-finais"} component={NotasFinais} />`);
      gravar(p, f, t);
      diga("ok", "rota /professor/notas-finais criada");
    }
  }
}

console.log(`\n${ok} aplicada(s), ${ja} já estava(m), ${erro} com problema.`);
console.log("Depois do deploy: https://2026.conexaofarmacologia.com.br/professor/notas-finais");
