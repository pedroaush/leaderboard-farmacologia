import { BarChart3, AlertCircle, Lock } from "lucide-react";
import { trpc } from "@/lib/trpc";

const ORANGE = "#F7941D";
const CARD_BG = "rgba(255,255,255,0.03)";

type Props = {
  studentToken?: string | null;
  teacherToken?: string | null;
  memberId?: number | null;
};

function cor(n: number) {
  return n >= 7 ? "#10B981" : n >= 5 ? ORANGE : "#FF6B6B";
}

function Linha({ rotulo, nota, aviso }: { rotulo: string; nota: number | null; aviso?: string }) {
  return (
    <div
      className="flex items-center justify-between px-3 py-2.5 rounded-lg"
      style={{ backgroundColor: "rgba(255,255,255,0.04)", border: "1px solid rgba(255,255,255,0.08)" }}
    >
      <span className="text-sm text-white/80">{rotulo}</span>
      {nota !== null ? (
        <span className="font-mono font-bold text-lg" style={{ color: cor(nota) }}>
          {nota.toFixed(2)}
        </span>
      ) : (
        <span className="flex items-center gap-1.5 text-[11px] text-white/40">
          <Lock size={12} /> {aviso || "não lançada"}
        </span>
      )}
    </div>
  );
}

export default function MinhaMediaFinal({ studentToken, teacherToken, memberId }: Props) {
  const habilitado = !!studentToken || (!!teacherToken && !!memberId);
  const { data, isLoading, error } = trpc.notaFinal.minhaNota.useQuery(
    {
      sessionToken: studentToken || undefined,
      teacherToken: teacherToken || undefined,
      memberId: memberId || undefined,
    },
    { enabled: habilitado, staleTime: 30_000 }
  );

  if (!habilitado) return null;

  if (isLoading)
    return (
      <div className="rounded-lg p-5 max-w-lg" style={{ backgroundColor: CARD_BG, border: "1px solid rgba(255,255,255,0.1)" }}>
        <p className="text-sm text-white/40">Carregando suas notas…</p>
      </div>
    );

  if (error || !data)
    return (
      <div className="rounded-lg p-5 max-w-lg" style={{ backgroundColor: CARD_BG, border: "1px solid rgba(255,80,80,0.25)" }}>
        <p className="text-sm text-white/60 flex items-center gap-2">
          <AlertCircle size={15} style={{ color: "#FF6B6B" }} />
          Não foi possível carregar suas notas.
        </p>
      </div>
    );

  const c = data.componentes;

  return (
    <div className="rounded-lg p-4 sm:p-6 max-w-lg" style={{ backgroundColor: CARD_BG, border: "1px solid rgba(255,255,255,0.1)" }}>
      <p className="text-white/60 text-sm mb-5">
        Fórmula: <strong className="text-white">{data.formula}</strong>
      </p>

      <div className="space-y-2">
        <Linha rotulo="P1" nota={c.p1.nota}
               aviso={c.p1.lancada ? "aguardando liberação" : "não lançada"} />
        <Linha rotulo="P2" nota={c.p2.nota}
               aviso={c.p2.lancada ? "aguardando liberação" : "não lançada"} />
        {data.mediaProvas !== null && (
          <div className="flex items-center justify-between px-3 py-1.5">
            <span className="text-[11px] text-white/40">média das provas × 0,75</span>
            <span className="font-mono text-xs text-white/60">{data.mediaProvas.toFixed(2)}</span>
          </div>
        )}
      </div>

      <div className="space-y-2 mt-4">
        <Linha rotulo="Seminário" nota={c.seminario.nota} />
        <Linha rotulo="Casos Clínicos" nota={c.casosClinicos.nota} />
        {data.mediaAtividades !== null && (
          <div className="flex items-center justify-between px-3 py-1.5">
            <span className="text-[11px] text-white/40">média das atividades × 0,25</span>
            <span className="font-mono text-xs text-white/60">{data.mediaAtividades.toFixed(2)}</span>
          </div>
        )}
      </div>

      {data.media !== null ? (
        <div
          className="mt-6 p-4 rounded-lg text-center"
          style={{
            backgroundColor: `${cor(data.media)}20`,
            border: `1px solid ${cor(data.media)}50`,
          }}
        >
          <p className="text-sm text-white/60 mb-1">Média Final</p>
          <p className="text-4xl font-bold" style={{ color: cor(data.media) }}>
            {data.media.toFixed(2)}
          </p>
          <p className="text-sm mt-1" style={{ color: cor(data.media) }}>
            {data.media >= 7 ? "Aprovado" : data.media >= 5 ? "Recuperação" : "Reprovado"}
          </p>
        </div>
      ) : (
        <div
          className="mt-6 p-4 rounded-lg"
          style={{ backgroundColor: "rgba(255,255,255,0.04)", border: "1px solid rgba(255,255,255,0.12)" }}
        >
          <p className="text-sm text-white/70 mb-1.5">Média ainda não pode ser calculada</p>
          <ul className="text-[12px] text-white/45 list-disc list-inside space-y-0.5">
            {data.faltando.map((f: string) => <li key={f}>{f}</li>)}
          </ul>
        </div>
      )}
    </div>
  );
}

/** Cartão com a nota de Casos Clínicos, para a aba da liga. */
export function NotaCasosClinicos({ studentToken, teacherToken, memberId }: Props) {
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

  const nota = data?.componentes?.casosClinicos?.nota ?? null;

  return (
    <div
      className="rounded-lg p-4 flex items-center justify-between"
      style={{ backgroundColor: CARD_BG, border: `1px solid ${ORANGE}40` }}
    >
      <div>
        <p className="text-sm font-semibold text-white">Sua nota de Casos Clínicos</p>
        <p className="text-[11px] text-white/40 mt-0.5">
          Vem da colocação da sua equipe na liga: 1º lugar = 10,00 e cai 0,50 a cada posição.
        </p>
      </div>
      {nota !== null ? (
        <span className="font-mono font-bold text-3xl" style={{ color: cor(nota) }}>
          {nota.toFixed(2)}
        </span>
      ) : (
        <span className="text-[11px] text-white/40">ainda não disponível</span>
      )}
    </div>
  );
}

/** Classificação da liga de Casos Clínicos, com a nota que cada colocação gera. */
export function TabelaCasosEquipe({ classId }: { classId: number | null | undefined }) {
  const { data: tabela = [], isLoading } = trpc.casosClinicos.getTabelaClassificacao.useQuery(
    { classId: classId as number },
    { enabled: !!classId, staleTime: 60_000 }
  );

  if (!classId) return null;
  if (isLoading)
    return <p className="text-sm text-white/40">Carregando a classificação…</p>;
  if (!tabela.length)
    return <p className="text-sm text-white/40">A liga de Casos Clínicos ainda não tem resultados.</p>;

  return (
    <div className="rounded-lg overflow-x-auto"
         style={{ backgroundColor: CARD_BG, border: "1px solid rgba(255,255,255,0.1)" }}>
      <table className="w-full text-sm">
        <thead>
          <tr style={{ borderBottom: "1px solid rgba(255,255,255,0.1)" }}>
            {["#", "Equipe", "J", "V", "E", "D", "Pts", "Nota"].map((h, i) => (
              <th key={h}
                  className={`px-3 py-2 text-[11px] uppercase tracking-wide text-white/40 ${i === 1 ? "text-left" : "text-center"}`}>
                {h}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {tabela.map((g: any, i: number) => {
            const nota = Math.max(0, 10 - 0.5 * i);
            return (
              <tr key={g.grupoId} style={{ borderBottom: "1px solid rgba(255,255,255,0.05)" }}>
                <td className="px-3 py-2 text-center text-white/40">{i + 1}º</td>
                <td className="px-3 py-2 text-white/85">{g.nome}</td>
                <td className="px-3 py-2 text-center text-white/55">{g.jogos}</td>
                <td className="px-3 py-2 text-center text-white/55">{g.vitorias}</td>
                <td className="px-3 py-2 text-center text-white/55">{g.empates}</td>
                <td className="px-3 py-2 text-center text-white/55">{g.derrotas}</td>
                <td className="px-3 py-2 text-center font-mono text-white/85">{g.pontos}</td>
                <td className="px-3 py-2 text-center font-mono font-bold" style={{ color: cor(nota) }}>
                  {nota.toFixed(2)}
                </td>
              </tr>
            );
          })}
        </tbody>
      </table>
      <p className="px-3 py-2 text-[11px] text-white/35">
        A nota de Casos Clínicos vem da colocação final: 1º lugar = 10,00 e cai 0,50 a cada posição.
      </p>
    </div>
  );
}
