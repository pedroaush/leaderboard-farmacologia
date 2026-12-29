/* aplicar_v25.mjs — ajuste individual sobre nota de grupo + colunas derivadas protegidas.
   Rode na RAIZ do repositório:  node aplicar_v25.mjs
   Desfazer:  git checkout -- client server drizzle                            */
import fs from "node:fs";

let ok = 0, ja = 0, erro = 0;
const diga = (s, m) => { console.log(`${{ ok: "✔", ja: "•", x: "✘" }[s]} ${m}`);
  s === "ok" ? ok++ : s === "ja" ? ja++ : erro++; };
const ler = (p) => { if (!fs.existsSync(p)) return null;
  const b = fs.readFileSync(p, "utf8");
  return { crlf: b.includes("\r\n"), txt: b.replace(/\r\n/g, "\n") }; };
const gravar = (p, f, t) => fs.writeFileSync(p, f.crlf ? t.replace(/\n/g, "\r\n") : t, "utf8");

/* ── 1. schema: colunas do ajuste ──────────────────────────────────── */
{
  const p = "drizzle/schema.ts", f = ler(p);
  if (!f) diga("x", `${p} não encontrado`);
  else if (f.txt.includes("ajusteFase1")) diga("ja", "colunas de ajuste no schema");
  else {
    const a = `  totalJigsawPF: decimal("totalJigsawPF", { precision: 6, scale: 2 }).default("0"), // Total PF Jigsaw (0-10 pts)`;
    if (!f.txt.includes(a)) diga("x", "âncora do jigsawScores não encontrada no schema");
    else {
      const b = `  // Ajuste individual sobre a nota de grupo do pôster — desconto ou bônus.
  // Sobrevive aos recálculos: fase1PF = notaDoPôsterDoGrupo + ajusteFase1.
  ajusteFase1: decimal("ajusteFase1", { precision: 5, scale: 2 }).default("0"),
  ajusteFase1Motivo: varchar("ajusteFase1Motivo", { length: 255 }),
  ajusteFase1Por: varchar("ajusteFase1Por", { length: 120 }),
  ajusteFase1Em: timestamp("ajusteFase1Em"),
${a}`;
      gravar(p, f, f.txt.replace(a, b));
      diga("ok", "colunas de ajuste adicionadas ao schema");
    }
  }
}

/* ── 2. recálculo passa a aplicar o ajuste e deixa de gravar na leitura ── */
{
  const p = "server/routers/seminarioPoster.ts", f = ler(p);
  if (!f) diga("x", `${p} não encontrado`);
  else if (f.txt.includes("ajusteFase1")) diga("ja", "recálculo já aplica o ajuste");
  else {
    let t = f.txt, falhou = false;

    const a1 = `async function recalcularNotaSeminario(db: any, memberId: number, classId: number) {
  const meuGrupo = await db.select().from(jigsawHomeMembers).where(eq(jigsawHomeMembers.memberId, memberId)).limit(1);
  const meuGroupId: number | null = meuGrupo[0]?.homeGroupId ?? null;
  let notaPosterGrupo = 0;
  if (meuGroupId !== null) {
    const apresentacao = await db.select().from(seminarioApresentacoes).where(eq(seminarioApresentacoes.groupId, meuGroupId)).limit(1);
    notaPosterGrupo = apresentacao.length > 0 ? Number(apresentacao[0].notaPoster) : 0;
  }`;
    const b1 = `async function recalcularNotaSeminario(
  db: any, memberId: number, classId: number,
  opcoes: { persistir?: boolean } = {}
) {
  const persistir = opcoes.persistir !== false;
  const meuGrupo = await db.select().from(jigsawHomeMembers).where(eq(jigsawHomeMembers.memberId, memberId)).limit(1);
  const meuGroupId: number | null = meuGrupo[0]?.homeGroupId ?? null;
  let notaPosterGrupo = 0;
  if (meuGroupId !== null) {
    const apresentacao = await db.select().from(seminarioApresentacoes).where(eq(seminarioApresentacoes.groupId, meuGroupId)).limit(1);
    notaPosterGrupo = apresentacao.length > 0 ? Number(apresentacao[0].notaPoster) : 0;
  }

  // Ajuste individual do professor sobre a nota de grupo (desconto ou bônus).
  const linhaAtual = await db.select().from(jigsawScores).where(eq(jigsawScores.memberId, memberId)).limit(1);
  const ajuste = linhaAtual.length > 0 ? Number(linhaAtual[0].ajusteFase1 ?? 0) || 0 : 0;
  const fase1Efetiva = Math.max(0, Math.min(10, notaPosterGrupo + ajuste));`;
    if (t.includes(a1)) { t = t.replace(a1, b1); diga("ok", "assinatura e leitura do ajuste"); }
    else { diga("x", "âncora do recalcularNotaSeminario não encontrada"); falhou = true; }

    const a2 = `  const notaSeminario = Math.round(((notaPosterGrupo * PESO_NOTA_GRUPO) + (notaIndividual * PESO_NOTA_INDIVIDUAL)) * 10) / 10;

  // fase1PF = nota do pôster do grupo (0-10); fase2PF = desempenho individual
  // no quiz (0-10); totalJigsawPF = nota final de Seminário (50/50).
  // fase3PF NÃO é tocado aqui — é a nota de Casos Clínicos.
  const campos = {
    fase1PF: String(notaPosterGrupo.toFixed(2)),
    fase2PF: String(notaIndividual.toFixed(2)),
    totalJigsawPF: String(notaSeminario.toFixed(2)),
  };
  const existing = await db.select().from(jigsawScores).where(eq(jigsawScores.memberId, memberId)).limit(1);
  if (existing.length > 0) {
    await db.update(jigsawScores).set(campos).where(eq(jigsawScores.memberId, memberId));
  } else {
    await db.insert(jigsawScores).values({
      classId, memberId, totalPresentationScore: "0", totalParticipationScore: "0", totalPeerRating: "0",
      fase3PF: "0", ...campos,
    });
  }

  return { notaPosterGrupo, notaIndividual: Math.round(notaIndividual * 10) / 10, totalRespondidas, totalPossivel, acertos, notaSeminario };`;
    const b2 = `  const notaSeminario = Math.round(((fase1Efetiva * PESO_NOTA_GRUPO) + (notaIndividual * PESO_NOTA_INDIVIDUAL)) * 10) / 10;

  // fase1PF = pôster do grupo já com o ajuste individual aplicado (0-10);
  // fase2PF = desempenho individual no quiz (0-10);
  // totalJigsawPF = nota final de Seminário (50/50).
  // fase3PF NÃO é tocado aqui — é a nota de Casos Clínicos.
  const campos = {
    fase1PF: String(fase1Efetiva.toFixed(2)),
    fase2PF: String(notaIndividual.toFixed(2)),
    totalJigsawPF: String(notaSeminario.toFixed(2)),
  };
  if (persistir) {
    if (linhaAtual.length > 0) {
      await db.update(jigsawScores).set(campos).where(eq(jigsawScores.memberId, memberId));
    } else {
      await db.insert(jigsawScores).values({
        classId, memberId, totalPresentationScore: "0", totalParticipationScore: "0", totalPeerRating: "0",
        fase3PF: "0", ajusteFase1: "0", ...campos,
      });
    }
  }

  return {
    notaPosterGrupo, ajuste, fase1Efetiva,
    notaIndividual: Math.round(notaIndividual * 10) / 10,
    totalRespondidas, totalPossivel, acertos, notaSeminario,
  };`;
    if (t.includes(a2)) { t = t.replace(a2, b2); diga("ok", "ajuste aplicado no cálculo e gravação opcional"); }
    else { diga("x", "âncora do bloco de gravação não encontrada"); falhou = true; }

    const a3 = `      const nota = await recalcularNotaSeminario(db, quem.memberId, input.classId);`;
    const b3 = `      // Consulta não grava: o recálculo persistido acontece nos gatilhos que
      // de fato mudam a nota, não quando o aluno abre a página.
      const nota = await recalcularNotaSeminario(db, quem.memberId, input.classId, { persistir: false });`;
    if (t.includes(a3)) { t = t.replace(a3, b3); diga("ok", "getNotaSeminario deixou de gravar"); }
    else { diga("x", "âncora do getNotaSeminario não encontrada"); falhou = true; }

    const a4 = `  getNotaSeminario: publicProcedure`;
    const b4 = `  /**
   * PROFESSOR: registra desconto ou bônus individual sobre a nota de grupo
   * do pôster. Guardado como delta, não como valor absoluto: se a nota do
   * grupo mudar depois, o ajuste continua valendo o que o professor quis.
   */
  setAjusteFase1: publicProcedure
    .input(z.object({
      sessionToken: z.string(),
      memberId: z.number(),
      classId: z.number(),
      ajuste: z.number().min(-10).max(10),
      motivo: z.string().max(255).optional(),
    }))
    .mutation(async ({ input }) => {
      const db = await getDb();
      if (!db) throw new Error("Database not available");
      const teacher = await getTeacherAccountBySessionToken(input.sessionToken);
      if (!teacher) throw new TRPCError({ code: "FORBIDDEN", message: "Somente o professor." });
      const quem = teacher.displayName || teacher.email;

      const dados = {
        ajusteFase1: String(input.ajuste.toFixed(2)),
        ajusteFase1Motivo: input.motivo ?? null,
        ajusteFase1Por: quem,
        ajusteFase1Em: new Date(),
      };
      const existe = await db.select().from(jigsawScores)
        .where(eq(jigsawScores.memberId, input.memberId)).limit(1);
      if (existe.length > 0) {
        await db.update(jigsawScores).set(dados)
          .where(eq(jigsawScores.memberId, input.memberId));
      } else {
        await db.insert(jigsawScores).values({
          classId: input.classId, memberId: input.memberId,
          totalPresentationScore: "0", totalParticipationScore: "0", totalPeerRating: "0",
          fase1PF: "0", fase2PF: "0", fase3PF: "0", totalJigsawPF: "0", ...dados,
        });
      }

      const nota = await recalcularNotaSeminario(db, input.memberId, input.classId);
      return { success: true, ...nota };
    }),

  getNotaSeminario: publicProcedure`;
    if (t.includes(a4)) { t = t.replace(a4, b4); diga("ok", "rota setAjusteFase1 criada"); }
    else { diga("x", "âncora para a rota nova não encontrada"); falhou = true; }

    if (!falhou) gravar(p, f, t);
    else diga("x", "seminarioPoster.ts NÃO foi gravado — nenhuma âncora bateu por completo");
  }
}

/* ── 3. planilha: recusar edição das colunas derivadas ─────────────── */
{
  const p = "server/routers.ts", f = ler(p);
  if (!f) diga("x", `${p} não encontrado`);
  else if (f.txt.includes("DERIVADAS_BLOQUEADAS")) diga("ja", "planilha já protege as derivadas");
  else {
    let t = f.txt;
    const guarda = (ind) =>
`${ind}  const DERIVADAS_BLOQUEADAS = ["jigsaw_fase1", "jigsaw_fase3", "jigsaw_total"];
${ind}  if (DERIVADAS_BLOQUEADAS.includes(input.field)) {
${ind}    throw new Error(
${ind}      "Esta coluna é calculada e seria sobrescrita no próximo recálculo. " +
${ind}      "Seminário Fase 1 vem da avaliação do pôster do grupo — para mudar um aluno, " +
${ind}      "use o ajuste individual. Casos Clínicos vem da classificação da liga. " +
${ind}      "Seminário Total é a média de Fase 1 e Fase 2."
${ind}    );
${ind}  }
`;
    const alvos = [
      [`        if (input.field.startsWith("jigsaw_")) {\n          const colMap: Record<string, string> = {`, "        ", "saveGradeCell"],
      [`          if (input.field.startsWith("jigsaw_")) {\n            const colMap: Record<string, string> = {`, "          ", "lançamento em lote"],
    ];
    let mudou = false;
    for (const [a, ind, nome] of alvos) {
      if (!t.includes(a)) { diga("x", `âncora do ${nome} não encontrada`); continue; }
      const [abre, resto] = a.split("\n");
      t = t.replace(a, `${abre}\n${guarda(ind)}${resto}`);
      mudou = true; diga("ok", `derivadas bloqueadas em ${nome}`);
    }
    if (mudou) gravar(p, f, t);
  }
}

/* ── 4. planilha no navegador: células travadas ────────────────────── */
{
  const p = "client/src/components/GradesSpreadsheet.tsx", f = ler(p);
  if (!f) diga("x", `${p} não encontrado`);
  else if (f.txt.includes(`field="jigsaw_fase1" value={g("jigsaw_fase1")} onSaved={onSaved} disabled`))
    diga("ja", "células já travadas");
  else {
    let t = f.txt, mudou = false;
    for (const [a, b, nome] of [
      [`<EditableCell {...cellProps} field="jigsaw_fase3" value={notaCasosClinicos} onSaved={onSaved} />`,
       `<EditableCell {...cellProps} field="jigsaw_fase3" value={notaCasosClinicos} onSaved={onSaved} disabled />`,
       "Casos Clínicos"],
      [`<EditableCell {...cellProps} field="jigsaw_fase1" value={g("jigsaw_fase1")} onSaved={onSaved} />`,
       `<EditableCell {...cellProps} field="jigsaw_fase1" value={g("jigsaw_fase1")} onSaved={onSaved} disabled />`,
       "Seminário Fase 1"],
    ]) {
      if (t.includes(a)) { t = t.replace(a, b); mudou = true; diga("ok", `célula travada: ${nome}`); }
      else diga("x", `âncora da célula de ${nome} não encontrada`);
    }
    if (mudou) gravar(p, f, t);
  }
}

console.log(`\n${ok} aplicada(s), ${ja} já estava(m), ${erro} com problema.`);
console.log("ANTES do deploy, rode migrar_v25.js no console para criar as colunas.");
