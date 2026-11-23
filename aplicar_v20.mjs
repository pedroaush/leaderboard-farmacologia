#!/usr/bin/env node
/**
 * aplicar_v20.mjs — Presença por QR Code de acordo com a LGPD + segurança
 *
 *  1. Minimização: guarda só a DISTÂNCIA até a sala; coordenadas exatas, IP e
 *     navegador deixam de ser gravados e os já gravados são apagados
 *     (server/presencaUnificada.ts, automático após o deploy).
 *  2. Check-in e pedido manual: a presença é do aluno LOGADO (o servidor confere
 *     a sessão do aluno; não aceita mais um número de aluno enviado pelo celular).
 *  3. Lista e aprovação de pedidos manuais: só professor ou monitor logado.
 *  4. Código do QR em vigor: só aparece para o professor logado.
 *  5. Nomes do "últimos check-ins" do projetor: só para o professor logado.
 *  6. Aviso na tela do aluno (transparência, art. 9º).
 *
 *   Rodar na raiz do projeto:  node aplicar_v20.mjs
 *   Desfazer (antes do commit): git checkout -- client server
 */
import fs from "node:fs";
const rel = [];
const ok = (m) => rel.push("  ✔ " + m), pulo = (m) => rel.push("  • " + m), falha = (m) => rel.push("  ✘ " + m);
function editar(caminho, fn) {
  if (!fs.existsSync(caminho)) { falha(`${caminho}: não encontrado`); return; }
  const original = fs.readFileSync(caminho, "utf8");
  const crlf = original.includes("\r\n");
  const antes = original.replace(/\r\n/g, "\n");
  const depois = fn(antes);
  if (depois !== antes) fs.writeFileSync(caminho, crlf ? depois.replace(/\n/g, "\r\n") : depois);
}
/** troca exata; registra ✔/✘ */
function troca(s, de, para, msg) {
  if (!s.includes(de)) { falha(msg + " — trecho não encontrado"); return s; }
  ok(msg); return s.replace(de, para);
}

rel.push("server/presencaUnificada.ts");
fs.existsSync("server/presencaUnificada.ts") && fs.readFileSync("server/presencaUnificada.ts", "utf8").includes("apagarDadosDeLocalizacao")
  ? ok("nova versão presente (sem coordenadas + limpeza automática)") : falha("extraia o zip da v20 na raiz do projeto");

// ───────────────────────── servidor: qrcode.ts
rel.push("server/routers/qrcode.ts");
editar("server/routers/qrcode.ts", (s) => {
  if (s.includes("contaDoAlunoLogado")) { pulo("já aplicado"); return s; }

  // helpers de autenticação
  s = troca(s, "function isTokenValid(",
`/** Conta do aluno logado (studentAccounts) a partir do token da sessão dele. */
async function contaDoAlunoLogado(token?: string): Promise<any | null> {
  if (!token) return null;
  const dbm: any = await import("../db");
  return (await dbm.getStudentAccountBySessionToken(token).catch(() => null)) || null;
}
/** Professor logado, ou monitor (conta de aluno do tipo monitor). */
async function professorOuMonitor(token?: string): Promise<boolean> {
  if (!token) return false;
  const dbm: any = await import("../db");
  const prof = await dbm.getTeacherAccountBySessionToken(token).catch(() => null);
  if (prof) return true;
  const conta = await dbm.getStudentAccountBySessionToken(token).catch(() => null);
  return conta?.accountType === "monitor";
}

function isTokenValid(`, "funções de checagem de login");

  // 1) check-in: aluno logado
  s = troca(s,
`        token: z.string().min(1), // Token rotativo obrigatório
        latitude: z.number().optional(),  // GPS do aluno
        longitude: z.number().optional(), // GPS do aluno
      })
    )
    .mutation(async ({ input }) => {
      const db = await getDb();
      if (!db) throw new Error("Database not available");
`,
`        token: z.string().min(1), // Token rotativo obrigatório
        latitude: z.number().optional(),  // GPS do aluno (usado só para calcular a distância; não é gravado)
        longitude: z.number().optional(), // GPS do aluno (usado só para calcular a distância; não é gravado)
        studentSessionToken: z.string().optional(),
      })
    )
    .mutation(async ({ input }) => {
      const db = await getDb();
      if (!db) throw new Error("Database not available");

      // Segurança: a presença é sempre do aluno LOGADO, nunca de um número enviado pelo celular
      const contaAluno = await contaDoAlunoLogado(input.studentSessionToken);
      if (!contaAluno?.memberId) throw new Error("Entre com sua conta de aluno para registrar a presença.");
      input.memberId = contaAluno.memberId;
`, "check-in: só registra para o aluno logado");

  // 2) não gravar coordenadas
  s = troca(s,
`          latitude: input.latitude != null ? String(input.latitude) : null,
          longitude: input.longitude != null ? String(input.longitude) : null,
`,
`          latitude: null,  // LGPD: coordenadas exatas não são guardadas,
          longitude: null, // só a distância até a sala (distanceMeters)
`, "check-in: grava só a distância, sem coordenadas");

  // 3) pedido manual: aluno logado + sem coordenadas
  s = troca(s,
`        distanceMeters: z.number().optional(),
      })
    )
    .mutation(async ({ input }) => {
      const db = await getDb();
      if (!db) throw new Error("Database not available");
      const memberRows = await db.select({ name: members.name })`,
`        distanceMeters: z.number().optional(),
        studentSessionToken: z.string().optional(),
      })
    )
    .mutation(async ({ input }) => {
      const db = await getDb();
      if (!db) throw new Error("Database not available");
      const contaAluno = await contaDoAlunoLogado(input.studentSessionToken);
      if (!contaAluno?.memberId) throw new Error("Entre com sua conta de aluno para pedir a presença.");
      input.memberId = contaAluno.memberId;
      const memberRows = await db.select({ name: members.name })`, "pedido manual: só para o aluno logado");
  s = troca(s,
`        latitude: input.latitude !== undefined ? String(input.latitude) : undefined,
        longitude: input.longitude !== undefined ? String(input.longitude) : undefined,
`, "", "pedido manual: não grava coordenadas");

  // 4) lista / aprovação de pedidos manuais: professor ou monitor
  s = troca(s,
`    .input(z.object({ classId: z.number(), status: z.enum(["pending", "approved", "rejected", "all"]).default("pending") }))
    .query(async ({ input }) => {
`,
`    .input(z.object({ classId: z.number(), status: z.enum(["pending", "approved", "rejected", "all"]).default("pending"), sessionToken: z.string().optional() }))
    .query(async ({ input }) => {
      if (!(await professorOuMonitor(input.sessionToken))) throw new Error("Não autorizado");
`, "lista de pedidos manuais: só professor/monitor");
  s = troca(s,
`      reviewNote: z.string().optional(),
    }))
    .mutation(async ({ input }) => {
`,
`      reviewNote: z.string().optional(),
      sessionToken: z.string().optional(),
    }))
    .mutation(async ({ input }) => {
      if (!(await professorOuMonitor(input.sessionToken))) throw new Error("Não autorizado");
`, "aprovação de pedidos manuais: só professor/monitor");

  // 5) sessões: código do QR só para professor
  s = troca(s,
`      return sessions.map((session) => ({
        ...session,
        qrCodeData: session.qrCodeData ? JSON.parse(session.qrCodeData) : null,
        tokenExpiresAt: session.tokenExpiresAt?.toISOString() || null,
      }));`,
`      // Segurança: o código do QR em vigor só vai para o professor logado
      const dbm: any = await import("../db");
      const professor = input.sessionToken ? await dbm.getTeacherAccountBySessionToken(input.sessionToken).catch(() => null) : null;
      return sessions.map((session) => ({
        ...session,
        qrCodeData: session.qrCodeData ? JSON.parse(session.qrCodeData) : null,
        tokenExpiresAt: session.tokenExpiresAt?.toISOString() || null,
        ...(professor ? {} : { currentToken: null, qrCodeData: null }),
      }));`, "lista de sessões: código do QR só para o professor");

  // 6) últimos check-ins com nomes: só professor
  s = troca(s,
`      limit: z.number().min(1).max(20).default(5),
    }))
    .query(async ({ input }) => {
      const db = await getDb();
      if (!db) throw new Error("Database not available");
`,
`      limit: z.number().min(1).max(20).default(5),
      sessionToken: z.string().optional(),
    }))
    .query(async ({ input }) => {
      const db = await getDb();
      if (!db) throw new Error("Database not available");
      if (!(await professorOuMonitor(input.sessionToken))) return { count: 0, recent: [] as { id: number; memberId: number; name: string; checkedInAt: Date | null }[] };
`, "projetor: nomes dos últimos check-ins só para professor/monitor");
  return s;
});

// ───────────────────────── servidor: presença antiga por GPS (routers.ts)
rel.push("server/routers.ts");
editar("server/routers.ts", (s) => {
  if (s.includes("LGPD: sem coordenadas, IP ou navegador")) { pulo("já aplicado"); return s; }
  const re = /(\n\s*)latitude: input\.latitude\.toString\(\),\n\s*longitude: input\.longitude\.toString\(\),\n(\s*distanceMeters: distance\.toFixed\(2\),\n\s*status: isWithinRange \? "valid" : "invalid",\n)\s*ipAddress: [^\n]*\n\s*userAgent: [^\n]*\n/;
  if (!re.test(s)) { pulo("presença antiga por GPS com formato diferente — a limpeza automática apaga esses dados"); return s; }
  s = s.replace(re, (m, ind, meio) => `${ind}// LGPD: sem coordenadas, IP ou navegador — só a distância${ind.replace(/^\n/, "\n")}${meio.replace(/^\s*/, "")}`);
  ok("presença antiga por GPS: não grava coordenadas, IP nem navegador");
  return s;
});

// ───────────────────────── cliente: tela do aluno
rel.push("client/src/pages/AttendanceCheckIn.tsx");
editar("client/src/pages/AttendanceCheckIn.tsx", (s) => {
  if (s.includes("studentSessionToken")) { pulo("já aplicado"); return s; }
  s = troca(s,
`        token: tkn,
        latitude: coords?.latitude,
        longitude: coords?.longitude,
      });`,
`        token: tkn,
        latitude: coords?.latitude,
        longitude: coords?.longitude,
        studentSessionToken: sessionToken ?? undefined,
      });`, "check-in envia o login do aluno");
  s = troca(s,
`                    latitude: gpsCoords?.latitude,
                    longitude: gpsCoords?.longitude,
                  });`,
`                    latitude: gpsCoords?.latitude,
                    longitude: gpsCoords?.longitude,
                    studentSessionToken: sessionToken ?? undefined,
                  });`, "pedido manual envia o login do aluno");
  s = troca(s,
`                Escaneie com a câmera ou insira os dados manualmente. A presença é registrada automaticamente.
              </p>`,
`                Escaneie com a câmera ou insira os dados manualmente. A presença é registrada automaticamente.
              </p>
              <p className="text-xs mt-2" style={{ color: "rgba(255,255,255,0.5)" }}>
                <strong style={{ color: ORANGE }}>Seus dados (LGPD):</strong> a localização é usada só no momento do registro, para calcular
                a distância até a sala; as coordenadas não são guardadas. A câmera serve apenas para ler o QR Code — nenhuma imagem é enviada.
                Registramos seu nome, data, hora e a distância, para o controle de frequência da disciplina (LGPD, arts. 7º, III e 23).
                Dúvidas: fale com o professor.
              </p>`, "aviso de privacidade na tela do aluno");
  return s;
});

// ───────────────────────── cliente: projetor e gerenciador
rel.push("client/src/pages/QRCodeProjector.tsx");
editar("client/src/pages/QRCodeProjector.tsx", (s) => {
  if (s.includes("{ classId: selectedClassId, sessionToken: teacherToken ?? undefined }")) { pulo("já aplicado"); return s; }
  s = troca(s, "    { classId: selectedClassId },\n    { enabled: !!teacherToken }",
    "    { classId: selectedClassId, sessionToken: teacherToken ?? undefined },\n    { enabled: !!teacherToken }", "lista de sessões com o login do professor");
  s = troca(s, "    { sessionId: activeSessionDbId || 0, limit: 5 },",
    "    { sessionId: activeSessionDbId || 0, limit: 5, sessionToken: teacherToken ?? undefined },", "últimos check-ins com o login do professor");
  return s;
});
rel.push("client/src/components/QRCodeManager.tsx");
editar("client/src/components/QRCodeManager.tsx", (s) => {
  if (s.includes("teacherSessionToken") && s.includes("{ classId, sessionToken:")) { pulo("já aplicado"); return s; }
  return troca(s, "  const { data: sessions, refetch } = trpc.qrcode.getSessionsByClass.useQuery(\n    { classId },",
    "  const { data: sessions, refetch } = trpc.qrcode.getSessionsByClass.useQuery(\n    { classId, sessionToken: localStorage.getItem(\"teacherSessionToken\") ?? undefined },",
    "gerenciador de QR com o login do professor");
});

console.log("\nResultado da v20:\n" + rel.join("\n") + "\n\nConfira: git diff --stat   (desfazer: git checkout -- client server)\n");
