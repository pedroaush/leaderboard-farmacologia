/* aplicar_v21.mjs — Média final real + nota de Casos Clínicos na aba + Fase 3 desativada.
   Rode na RAIZ do repositório:  node aplicar_v21.mjs
   Desfazer:  git checkout -- client server                                    */
import fs from "node:fs";
import path from "node:path";

let ok = 0, jaFeito = 0, erro = 0;
const diga = (s, m) => { const i = { ok: "✔", ja: "•", x: "✘" }[s]; console.log(`${i} ${m}`);
  if (s === "ok") ok++; else if (s === "ja") jaFeito++; else erro++; };

function ler(p) {
  if (!fs.existsSync(p)) return null;
  const b = fs.readFileSync(p, "utf8");
  return { crlf: b.includes("\r\n"), txt: b.replace(/\r\n/g, "\n") };
}
function gravar(p, f, txt) {
  fs.mkdirSync(path.dirname(p), { recursive: true });
  fs.writeFileSync(p, f.crlf ? txt.replace(/\n/g, "\r\n") : txt, "utf8");
}

/* ── 1. conferir os arquivos novos (vêm no zip) ──────────────────── */
for (const destino of ["server/routers/notaFinal.ts",
                       "client/src/components/MinhaMediaFinal.tsx"]) {
  if (fs.existsSync(destino)) diga("ok", `presente ${destino}`);
  else diga("x", `FALTA ${destino} — extraia o zip na raiz do repositório antes de rodar`);
}

/* ── 2. registrar o router ───────────────────────────────────────── */
{
  const p = "server/routers.ts", f = ler(p);
  if (!f) diga("x", `${p} não encontrado`);
  else {
    let t = f.txt, mudou = false;
    const imp = `import { correcaoProvaRouter } from "./routers/correcaoProva";`;
    if (t.includes(`from "./routers/notaFinal"`)) diga("ja", "import do notaFinal");
    else if (!t.includes(imp)) diga("x", "âncora do import não encontrada em routers.ts");
    else { t = t.replace(imp, `${imp}\nimport { notaFinalRouter } from "./routers/notaFinal";`);
           mudou = true; diga("ok", "import do notaFinal"); }

    const ent = `  correcaoProva: correcaoProvaRouter,`;
    if (/^\s*notaFinal:\s*notaFinalRouter,/m.test(t)) diga("ja", "rota notaFinal registrada");
    else if (!t.includes(ent)) diga("x", "âncora da rota não encontrada em routers.ts");
    else { t = t.replace(ent, `${ent}\n  notaFinal: notaFinalRouter,`);
           mudou = true; diga("ok", "rota notaFinal registrada"); }

    if (mudou) gravar(p, f, t);
  }
}

/* ── 3. StudentArea: média real no lugar da calculadora ──────────── */
{
  const p = "client/src/pages/StudentArea.tsx", f = ler(p);
  if (!f) diga("x", `${p} não encontrado`);
  else {
    let t = f.txt, mudou = false;

    // 3a. import
    const impSem = `import SeminarioAluno from "./SeminarioAluno";`;
    if (t.includes("MinhaMediaFinal")) diga("ja", "import do MinhaMediaFinal");
    else if (!t.includes(impSem)) diga("x", "âncora do import em StudentArea não encontrada");
    else { t = t.replace(impSem,
      `${impSem}\nimport MinhaMediaFinal, { NotaCasosClinicos } from "@/components/MinhaMediaFinal";`);
      mudou = true; diga("ok", "import do MinhaMediaFinal"); }

    // 3b. remover o estado da calculadora manual
    const estado = `  // Cálculo de média
  const [av1, setAv1] = useState("");
  const [av2, setAv2] = useState("");
  const [pf, setPf] = useState("");

  const mediaFinal = useMemo(() => {
    const a1 = parseFloat(av1) || 0;
    const a2 = parseFloat(av2) || 0;
    const pfVal = parseFloat(pf) || 0;
    // Fórmula: (AV1 * 0.3 + AV2 * 0.3 + PF * 0.4)
    if (!av1 && !av2 && !pf) return null;
    return (a1 * 0.3 + a2 * 0.3 + pfVal * 0.4);
  }, [av1, av2, pf]);
`;
    if (!t.includes(estado)) diga(t.includes("setAv1") ? "x" : "ja", "estado da calculadora manual");
    else { t = t.replace(estado, "  // A média vem do servidor — ver componente MinhaMediaFinal.\n");
           mudou = true; diga("ok", "calculadora manual removida"); }

    // 3c. trocar o cartão da aba Média pelo componente
    const ini = `            <div\n              className="rounded-lg p-4 sm:p-6 max-w-lg"`;
    const fim = `            {/* Nota Jigsaw */}`;
    const a = t.indexOf(ini), b = t.indexOf(fim);
    if (t.includes("<MinhaMediaFinal")) diga("ja", "cartão da média já trocado");
    else if (a === -1 || b === -1 || b < a) diga("x", "âncoras do cartão da média não encontradas");
    else {
      t = t.slice(0, a) +
`            <MinhaMediaFinal
              studentToken={studentSessionToken}
              teacherToken={modoConferencia ? teacherToken : null}
              memberId={memberId}
            />

` + t.slice(b);
      mudou = true; diga("ok", "cartão da média trocado pelo componente real");
    }

    // 3d. nota de casos clínicos na aba da liga
    const cab = `              <h2 className="text-xl sm:text-2xl font-bold text-white">Casos Clínicos — Liga de Pontos Corridos</h2>
            </div>`;
    if (t.includes("<NotaCasosClinicos")) diga("ja", "nota na aba de Casos Clínicos");
    else if (!t.includes(cab)) diga("x", "âncora da aba de Casos Clínicos não encontrada");
    else { t = t.replace(cab, `${cab}
            <div className="mb-5 max-w-lg">
              <NotaCasosClinicos
                studentToken={studentSessionToken}
                teacherToken={modoConferencia ? teacherToken : null}
                memberId={memberId}
              />
            </div>`);
      mudou = true; diga("ok", "nota exibida na aba de Casos Clínicos"); }

    if (mudou) gravar(p, f, t);
  }
}

/* ── 4. desativar setFase3PF / setFase3PFBulk ────────────────────── */
{
  const p = "server/routers/jigsaw-complete.ts", f = ler(p);
  if (!f) diga("x", `${p} não encontrado`);
  else {
    let t = f.txt, mudou = false;
    const aviso = `        throw new TRPCError({ code: "BAD_REQUEST", message: "Lançamento manual da Fase 3 desativado: a nota de Casos Clínicos é calculada pela classificação da liga (casosClinicos.notaPorColocacao)." });\n`;
    for (const rota of ["setFase3PF", "setFase3PFBulk"]) {
      const marca = `  ${rota}: publicProcedure`;
      const i = t.indexOf(marca);
      if (i === -1) { diga("x", `rota ${rota} não encontrada`); continue; }
      const j = t.indexOf(".mutation(async ({ input }) => {", i);
      if (j === -1) { diga("x", `corpo de ${rota} não encontrado`); continue; }
      const k = j + ".mutation(async ({ input }) => {".length;
      if (t.slice(k, k + 400).includes("desativado")) { diga("ja", `${rota} já desativada`); continue; }
      t = t.slice(0, k) + "\n" + aviso + t.slice(k);
      mudou = true; diga("ok", `${rota} desativada`);
    }
    if (mudou) gravar(p, f, t);
  }
}

/* ── 5. apontar botões da Fase 3 que sobraram no client ──────────── */
{
  const achados = [];
  const anda = (dir) => {
    if (!fs.existsSync(dir)) return;
    for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
      const p = path.join(dir, e.name);
      if (e.isDirectory()) anda(p);
      else if (/\.(tsx?|jsx?)$/.test(e.name) && fs.readFileSync(p, "utf8").includes("setFase3PF"))
        achados.push(p);
    }
  };
  anda("client/src");
  if (achados.length) {
    console.log("\n⚠ Botões da Fase 3 ainda presentes nestes arquivos (me avise para removê-los):");
    achados.forEach(a => console.log("   " + a));
  } else console.log("\n• Nenhum botão de Fase 3 no client.");
}

console.log(`\n${ok} aplicada(s), ${jaFeito} já estava(m), ${erro} com problema.`);
if (erro) console.log("Se houver ✘, me mande esta saída antes de dar push.");
