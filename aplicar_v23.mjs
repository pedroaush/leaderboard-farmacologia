/* aplicar_v23.mjs — super admin / professor vê a prova de qualquer aluno em /minhas-provas.
   Rode na RAIZ do repositório:  node aplicar_v23.mjs
   Desfazer:  git checkout -- client server                                    */
import fs from "node:fs";

let ok = 0, ja = 0, erro = 0;
const diga = (s, m) => { console.log(`${{ ok: "✔", ja: "•", x: "✘" }[s]} ${m}`);
  s === "ok" ? ok++ : s === "ja" ? ja++ : erro++; };
const ler = (p) => { if (!fs.existsSync(p)) return null;
  const b = fs.readFileSync(p, "utf8");
  return { crlf: b.includes("\r\n"), txt: b.replace(/\r\n/g, "\n") }; };
const gravar = (p, f, t) => fs.writeFileSync(p, f.crlf ? t.replace(/\n/g, "\r\n") : t, "utf8");

/* 0. pré-requisito: rota notaFinal (v21/v22) */
{
  const f = ler("server/routers.ts");
  if (!f) diga("x", "server/routers.ts não encontrado");
  else if (f.txt.includes("notaFinal: notaFinalRouter")) diga("ja", "rota notaFinal presente");
  else diga("x", "rode o pacote v21 (e o v22) antes deste — a seleção de aluno usa notaFinal.daTurma");
}

/* 1. página nova (vem no zip) */
fs.existsSync("client/src/pages/MinhasProvas.tsx")
  ? diga("ok", "presente client/src/pages/MinhasProvas.tsx")
  : diga("x", "FALTA MinhasProvas.tsx — extraia o zip na raiz do repositório");

/* 2. servidor: getMeuResultado aceita professor + memberId */
{
  const p = "server/routers/correcaoProva.ts", f = ler(p);
  if (!f) diga("x", `${p} não encontrado`);
  else {
    let t = f.txt, mudou = false;

    if (t.includes("ehProfessorConsultando")) diga("ja", "getMeuResultado já aceita professor");
    else {
      const a1 = `    .input(z.object({ sessionToken: z.string(), provaType: PROVA }))
    .query(async ({ input }) => {
      const db = await getDb();
      if (!db) throw new Error("Database not available");
      const conta = await getStudentAccountBySessionToken(input.sessionToken);
      if (!conta?.memberId) throw new TRPCError({ code: "FORBIDDEN", message: "Faça login como aluno" });

      const membro = await db.select().from(members).where(eq(members.id, conta.memberId)).limit(1);`;
      const b1 = `    .input(z.object({
      sessionToken: z.string(),
      provaType: PROVA,
      teacherToken: z.string().optional(),
      memberId: z.number().optional(),
    }))
    .query(async ({ input }) => {
      const db = await getDb();
      if (!db) throw new Error("Database not available");

      // Aluno vê o próprio resultado; professor/super admin vê o de um aluno
      // escolhido, sem depender da liberação.
      let alvoId: number | null = null;
      let ehProfessorConsultando = false;
      const conta = await getStudentAccountBySessionToken(input.sessionToken);
      if (conta?.memberId) alvoId = conta.memberId;
      if (alvoId === null && input.teacherToken && input.memberId) {
        const prof = await getTeacherAccountBySessionToken(input.teacherToken);
        if (prof) { alvoId = input.memberId; ehProfessorConsultando = true; }
      }
      if (alvoId === null) throw new TRPCError({ code: "FORBIDDEN", message: "Faça login como aluno" });

      const membro = await db.select().from(members).where(eq(members.id, alvoId)).limit(1);`;

      if (!t.includes(a1)) diga("x", "âncora de getMeuResultado não encontrada — me mande o trecho atual");
      else { t = t.replace(a1, b1); mudou = true; diga("ok", "getMeuResultado aceita professor + memberId"); }

      const a2 = `      const liberado = (await getSetting(chaveLiberacao(classId, input.provaType))) === "1";
      if (!liberado) return { liberado: false as const };`;
      const b2 = `      const liberado = (await getSetting(chaveLiberacao(classId, input.provaType))) === "1";
      if (!liberado && !ehProfessorConsultando) return { liberado: false as const };`;
      if (t.includes(a2)) { t = t.replace(a2, b2); mudou = true; diga("ok", "liberação ignorada para o professor"); }
      else diga("x", "âncora da liberação não encontrada");

      for (const [a, b, nome] of [
        [`.where(and(eq(examStudentGrades.memberId, conta.memberId), eq(examStudentGrades.provaType, input.provaType)))`,
         `.where(and(eq(examStudentGrades.memberId, alvoId), eq(examStudentGrades.provaType, input.provaType)))`,
         "consulta da nota"],
        [`[classId, input.provaType, conta.memberId]`,
         `[classId, input.provaType, alvoId]`,
         "consulta do parecer"],
      ]) {
        if (t.includes(a)) { t = t.replaceAll(a, b); mudou = true; diga("ok", nome); }
        else diga("x", `âncora da ${nome} não encontrada`);
      }
    }
    if (mudou) gravar(p, f, t);
  }
}

/* 3. componente: repassar teacherToken + memberId */
{
  const p = "client/src/components/MeuResultadoProva.tsx", f = ler(p);
  if (!f) diga("x", `${p} não encontrado`);
  else if (f.txt.includes("teacherToken")) diga("ja", "MeuResultadoProva já aceita teacherToken");
  else {
    const a = `export default function MeuResultadoProva({ token }: { token: string | null }) {
  const [prova, setProva] = useState<"P1" | "P2">("P1");
  const [soErros, setSoErros] = useState(false);
  const r = trpc.correcaoProva.getMeuResultado.useQuery(
    { sessionToken: token || "", provaType: prova },
    { enabled: !!token, retry: false }
  );`;
    const b = `export default function MeuResultadoProva({ token, teacherToken, memberId }: {
  token: string | null;
  teacherToken?: string | null;
  memberId?: number | null;
}) {
  const [prova, setProva] = useState<"P1" | "P2">("P1");
  const [soErros, setSoErros] = useState(false);
  const comoProfessor = !token && !!teacherToken && !!memberId;
  const r = trpc.correcaoProva.getMeuResultado.useQuery(
    {
      sessionToken: token || "",
      provaType: prova,
      teacherToken: comoProfessor ? (teacherToken as string) : undefined,
      memberId: comoProfessor ? (memberId as number) : undefined,
    },
    { enabled: !!token || comoProfessor, retry: false }
  );`;
    if (!f.txt.includes(a)) diga("x", "âncora de MeuResultadoProva não encontrada");
    else {
      let t = f.txt.replace(a, b);
      const a2 = `      {!token ? (`;
      if (t.includes(a2)) { t = t.replace(a2, `      {!token && !comoProfessor ? (`); diga("ok", "aviso de login ajustado"); }
      else diga("x", "âncora do aviso de login não encontrada");
      gravar(p, f, t);
      diga("ok", "MeuResultadoProva aceita teacherToken + memberId");
    }
  }
}

console.log(`\n${ok} aplicada(s), ${ja} já estava(m), ${erro} com problema.`);
console.log("Depois do deploy, logado como super admin: /minhas-provas");
