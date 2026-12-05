/**
 * /minhas-provas — resultado das provas, gabarito comentado e parecer.
 *
 * Aluno logado: vê o próprio resultado (depois da liberação do professor).
 * Professor / super admin: escolhe turma e aluno e vê o resultado dele,
 * mesmo antes da liberação.
 */
import { useMemo, useState } from "react";
import { Link } from "wouter";
import { ArrowLeft, ClipboardCheck, Search, UserCog, BarChart3, Trophy } from "lucide-react";
import { useStudentAuth } from "@/pages/StudentLogin";
import MeuResultadoProva from "@/components/MeuResultadoProva";
import { trpc } from "@/lib/trpc";
import MinhaMediaFinal, { TabelaCasosEquipe } from "@/components/MinhaMediaFinal";

const ORANGE = "#F7941D";
const DARK_BG = "#0A1628";

function Secao({ icone, titulo, children }: { icone: React.ReactNode; titulo: string; children: React.ReactNode }) {
  return (
    <section className="space-y-3">
      <h2 className="flex items-center gap-2 text-sm font-bold text-white">
        {icone} {titulo}
      </h2>
      {children}
    </section>
  );
}

/** Quadro de notas: média final + classificação da liga de Casos Clínicos. */
function QuadroDeNotas({ studentToken, teacherToken, memberId }: {
  studentToken?: string | null; teacherToken?: string | null; memberId?: number | null;
}) {
  const habilitado = !!studentToken || (!!teacherToken && !!memberId);
  const { data } = trpc.notaFinal.minhaNota.useQuery(
    {
      sessionToken: studentToken || undefined,
      teacherToken: teacherToken || undefined,
      memberId: memberId || undefined,
    },
    { enabled: habilitado, staleTime: 30_000 }
  );

  if (!habilitado) return null;

  return (
    <div className="space-y-6">
      <Secao icone={<BarChart3 size={16} style={{ color: ORANGE }} />} titulo="Notas e média final">
        <MinhaMediaFinal studentToken={studentToken} teacherToken={teacherToken} memberId={memberId} />
      </Secao>

      <Secao icone={<Trophy size={16} style={{ color: ORANGE }} />} titulo="Casos Clínicos — classificação das equipes">
        <TabelaCasosEquipe classId={data?.classId ?? null} />
      </Secao>
    </div>
  );
}

function PainelProfessor({ teacherToken }: { teacherToken: string }) {
  const [classId, setClassId] = useState<number | null>(null);
  const [memberId, setMemberId] = useState<number | null>(null);
  const [busca, setBusca] = useState("");

  const { data: turmas = [] } = trpc.classes.listAll.useQuery(undefined, { staleTime: 300_000 });
  const turmaAtual = classId ?? (turmas[0]?.id ?? null);

  const { data: alunos = [], isLoading } = trpc.notaFinal.daTurma.useQuery(
    { sessionToken: teacherToken, classId: turmaAtual as number },
    { enabled: !!turmaAtual, staleTime: 60_000 }
  );

  const filtrados = useMemo(() => {
    const q = busca.trim().toLowerCase();
    const base = q ? alunos.filter((a: any) => (a.aluno || "").toLowerCase().includes(q)) : alunos;
    return [...base].sort((a: any, b: any) => (a.aluno || "").localeCompare(b.aluno || ""));
  }, [alunos, busca]);

  const selecionado = alunos.find((a: any) => a.memberId === memberId);

  return (
    <div className="space-y-5">
      <div className="rounded-xl p-4" style={{ backgroundColor: "#0D1B2A", border: `1px solid ${ORANGE}35` }}>
        <p className="flex items-center gap-2 text-sm font-semibold text-white mb-1">
          <UserCog size={16} style={{ color: ORANGE }} /> Modo professor
        </p>
        <p className="text-[11px] text-white/45 mb-4">
          Você vê o resultado do aluno mesmo antes de liberá-lo para a turma.
        </p>

        <div className="flex flex-wrap items-center gap-3">
          <select
            value={turmaAtual ?? ""}
            onChange={(e) => { setClassId(Number(e.target.value)); setMemberId(null); }}
            className="px-3 py-2 rounded-lg text-white text-sm"
            style={{ backgroundColor: "rgba(255,255,255,0.06)", border: "1px solid rgba(255,255,255,0.15)" }}
          >
            {turmas.map((t: any) => (
              <option key={t.id} value={t.id} style={{ color: "#000" }}>
                {t.name}{t.course ? ` — ${t.course}` : ""}
              </option>
            ))}
          </select>

          <div className="flex items-center gap-2 px-3 py-2 rounded-lg"
               style={{ backgroundColor: "rgba(255,255,255,0.06)", border: "1px solid rgba(255,255,255,0.15)" }}>
            <Search size={14} className="text-white/40" />
            <input value={busca} onChange={(e) => setBusca(e.target.value)}
                   placeholder="buscar aluno"
                   className="bg-transparent text-sm text-white outline-none w-44" />
          </div>

          <select
            value={memberId ?? ""}
            onChange={(e) => setMemberId(e.target.value ? Number(e.target.value) : null)}
            className="px-3 py-2 rounded-lg text-white text-sm min-w-[16rem]"
            style={{ backgroundColor: "rgba(255,255,255,0.06)", border: "1px solid rgba(255,255,255,0.15)" }}
          >
            <option value="" style={{ color: "#000" }}>
              {isLoading ? "carregando alunos…" : `selecione o aluno (${filtrados.length})`}
            </option>
            {filtrados.map((a: any) => (
              <option key={a.memberId} value={a.memberId} style={{ color: "#000" }}>{a.aluno}</option>
            ))}
          </select>
        </div>

        {selecionado && (
          <p className="text-[11px] text-white/50 mt-3">
            {selecionado.aluno} · P1 {selecionado.p1 ?? "—"} · P2 {selecionado.p2 ?? "—"} ·
            Seminário {selecionado.seminario ?? "—"} · Casos {selecionado.casosClinicos ?? "—"} ·
            Média <strong className="text-white">{selecionado.media ?? "—"}</strong>
          </p>
        )}
      </div>

      {memberId ? (
        <div className="space-y-8">
          <QuadroDeNotas teacherToken={teacherToken} memberId={memberId} />
          <Secao icone={<ClipboardCheck size={16} style={{ color: ORANGE }} />} titulo="Provas — respostas e gabarito">
            <MeuResultadoProva token={null} teacherToken={teacherToken} memberId={memberId} />
          </Secao>
        </div>
      ) : (
        <div className="rounded-xl p-6 text-center" style={{ backgroundColor: "#0D1B2A" }}>
          <p className="text-white/60 text-sm">Escolha um aluno acima para ver a prova dele.</p>
        </div>
      )}
    </div>
  );
}

export default function MinhasProvas() {
  const { sessionToken } = useStudentAuth();
  const teacherToken =
    localStorage.getItem("teacherSessionToken") || localStorage.getItem("sessionToken") || "";
  const { data: profOk } = trpc.teacherAuth.verify.useQuery(
    { sessionToken: teacherToken },
    { enabled: !sessionToken && !!teacherToken, retry: false }
  );

  return (
    <div className="min-h-screen" style={{ backgroundColor: DARK_BG }}>
      <div className="border-b border-white/10">
        <div className="container py-4 flex items-center gap-3">
          <Link href="/leaderboard">
            <button className="p-2 rounded-lg hover:bg-white/10" title="Voltar">
              <ArrowLeft size={20} className="text-white" />
            </button>
          </Link>
          <ClipboardCheck size={22} style={{ color: ORANGE }} />
          <div>
            <h1 className="text-xl font-bold text-white">Provas e Notas</h1>
            <p className="text-xs text-white/50">
              Sua nota, suas respostas, o gabarito comentado e o parecer do professor
            </p>
          </div>
        </div>
      </div>

      <div className="container py-6 max-w-4xl">
        {sessionToken ? (
          <div className="space-y-8">
            <QuadroDeNotas studentToken={sessionToken} />
            <Secao icone={<ClipboardCheck size={16} style={{ color: ORANGE }} />} titulo="Provas — respostas e gabarito">
              <MeuResultadoProva token={sessionToken} />
            </Secao>
          </div>
        ) : profOk?.valid ? (
          <PainelProfessor teacherToken={teacherToken} />
        ) : (
          <div className="rounded-xl p-6 text-center" style={{ backgroundColor: "#0D1B2A" }}>
            <p className="text-white/80 mb-4">Entre com a sua conta de aluno para ver suas provas.</p>
            <Link href="/">
              <span className="inline-block px-4 py-2 rounded-lg text-white text-sm font-semibold cursor-pointer"
                    style={{ backgroundColor: ORANGE }}>Ir para o login</span>
            </Link>
          </div>
        )}
      </div>
    </div>
  );
}
