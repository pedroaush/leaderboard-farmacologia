/**
 * Nota final do aluno.
 *
 *   Média = ((P1 + P2) / 2) * 0,75  +  ((Seminário + Casos Clínicos) / 2) * 0,25
 *
 *   P1, P2          -> examStudentGrades.score
 *   Seminário       -> jigsawScores.totalJigsawPF (50% pôster + 50% quiz)
 *   Casos Clínicos  -> jigsawScores.fase3PF
 *
 * As notas de prova só são devolvidas ao aluno depois que o professor
 * libera o resultado (mesma trava de correcaoProva.getMeuResultado).
 */
import { z } from "zod";
import { and, eq } from "drizzle-orm";
import { TRPCError } from "@trpc/server";
import { publicProcedure, router } from "../_core/trpc";
import {
  getDb, getSetting, getTeacherAccountBySessionToken, getStudentAccountBySessionToken,
} from "../db";
import { examStudentGrades, jigsawScores, members } from "../../drizzle/schema";

const PESO_PROVAS = 0.75;
const PESO_ATIVIDADES = 0.25;

const num = (v: unknown): number | null => {
  if (v === null || v === undefined || v === "") return null;
  const n = Number(v);
  return Number.isFinite(n) ? n : null;
};
const r2 = (n: number) => Math.round(n * 100) / 100;

export async function calcularNotaFinal(
  db: any, memberId: number, opcoes: { ignorarLiberacao?: boolean } = {}
) {
  const mem = await db.select().from(members).where(eq(members.id, memberId)).limit(1);
  const classId = mem[0]?.classId;
  if (!classId) throw new TRPCError({ code: "NOT_FOUND", message: "Aluno sem turma." });

  const provas = await db.select().from(examStudentGrades)
    .where(eq(examStudentGrades.memberId, memberId));
  const acharProva = (t: string) => provas.find((p: any) => p.provaType === t);

  const liberadoP1 = (await getSetting(`resultado_liberado_${classId}_P1`)) === "1";
  const liberadoP2 = (await getSetting(`resultado_liberado_${classId}_P2`)) === "1";

  const js = await db.select().from(jigsawScores)
    .where(eq(jigsawScores.memberId, memberId)).limit(1);

  const p1Bruto = num(acharProva("P1")?.score);
  const p2Bruto = num(acharProva("P2")?.score);
  // O professor vê a nota mesmo antes de liberar o resultado ao aluno.
  const ver = opcoes.ignorarLiberacao === true;
  const p1 = (ver || liberadoP1) ? p1Bruto : null;
  const p2 = (ver || liberadoP2) ? p2Bruto : null;
  const seminario = js.length ? num(js[0].totalJigsawPF) : null;
  const casos = js.length ? num(js[0].fase3PF) : null;

  const faltando: string[] = [];
  if (p1 === null) faltando.push(p1Bruto === null ? "P1 não lançada" : "P1 aguardando liberação");
  if (p2 === null) faltando.push(p2Bruto === null ? "P2 não lançada" : "P2 aguardando liberação");
  if (seminario === null) faltando.push("Seminário não lançado");
  if (casos === null) faltando.push("Casos Clínicos não lançados");

  const completo = faltando.length === 0;
  const mediaProvas = (p1 !== null && p2 !== null) ? r2((p1 + p2) / 2) : null;
  const mediaAtividades = (seminario !== null && casos !== null)
    ? r2((seminario + casos) / 2) : null;
  const media = completo
    ? r2((mediaProvas as number) * PESO_PROVAS + (mediaAtividades as number) * PESO_ATIVIDADES)
    : null;

  return {
    classId,
    componentes: {
      p1: { nota: p1, lancada: p1Bruto !== null, liberada: liberadoP1 },
      p2: { nota: p2, lancada: p2Bruto !== null, liberada: liberadoP2 },
      seminario: { nota: seminario, lancada: seminario !== null },
      casosClinicos: { nota: casos, lancada: casos !== null },
    },
    mediaProvas,
    mediaAtividades,
    media,
    completo,
    faltando,
    pesos: { provas: PESO_PROVAS, atividades: PESO_ATIVIDADES },
    formula: "((P1 + P2) / 2) × 0,75 + ((Seminário + Casos Clínicos) / 2) × 0,25",
  };
}

export const notaFinalRouter = router({
  /** ALUNO: a própria nota final. Professor pode consultar passando memberId. */
  minhaNota: publicProcedure
    .input(z.object({
      sessionToken: z.string().optional(),
      teacherToken: z.string().optional(),
      memberId: z.number().optional(),
    }))
    .query(async ({ input }) => {
      const db = await getDb();
      if (!db) throw new Error("Database not available");

      let memberId: number | null = null;
      let ehProfessor = false;
      if (input.sessionToken) {
        const conta = await getStudentAccountBySessionToken(input.sessionToken);
        if (conta?.memberId) memberId = conta.memberId;
      }
      if (memberId === null && input.teacherToken && input.memberId) {
        const prof = await getTeacherAccountBySessionToken(input.teacherToken);
        if (prof) { memberId = input.memberId; ehProfessor = true; }
      }
      if (memberId === null)
        throw new TRPCError({ code: "FORBIDDEN", message: "Faça login como aluno." });

      return calcularNotaFinal(db, memberId, { ignorarLiberacao: ehProfessor });
    }),

  /** PROFESSOR: a média de todos os alunos da turma. */
  daTurma: publicProcedure
    .input(z.object({ sessionToken: z.string(), classId: z.number() }))
    .query(async ({ input }) => {
      const db = await getDb();
      if (!db) throw new Error("Database not available");
      const prof = await getTeacherAccountBySessionToken(input.sessionToken);
      if (!prof) throw new TRPCError({ code: "FORBIDDEN", message: "Somente o professor." });

      const alunos = await db.select().from(members)
        .where(eq(members.classId, input.classId));
      const out = [];
      for (const a of alunos) {
        try {
          const n = await calcularNotaFinal(db, a.id, { ignorarLiberacao: true });
          out.push({
            memberId: a.id, aluno: a.name,
            p1: n.componentes.p1.nota, p2: n.componentes.p2.nota,
            seminario: n.componentes.seminario.nota,
            casosClinicos: n.componentes.casosClinicos.nota,
            media: n.media, completo: n.completo, faltando: n.faltando,
          });
        } catch { /* aluno sem turma */ }
      }
      return out;
    }),
});
