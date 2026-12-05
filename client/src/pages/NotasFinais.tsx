import { useMemo, useState } from "react";
import { Link } from "wouter";
import { BarChart3, Download, ArrowLeft, Search } from "lucide-react";
import { trpc } from "@/lib/trpc";

const ORANGE = "#F7941D";
const DARK_BG = "#0F0F1A";
const CARD_BG = "rgba(255,255,255,0.03)";

const cor = (n: number | null) =>
  n === null ? "rgba(255,255,255,0.3)" : n >= 7 ? "#10B981" : n >= 5 ? ORANGE : "#FF6B6B";
const fmt = (n: number | null) => (n === null ? "—" : n.toFixed(2));

export default function NotasFinais() {
  const token =
    localStorage.getItem("teacherSessionToken") || localStorage.getItem("sessionToken") || "";
  const [classId, setClassId] = useState<number | null>(null);
  const [busca, setBusca] = useState("");

  const { data: turmas = [] } = trpc.classes.listAll.useQuery(undefined, { staleTime: 300_000 });
  const turmaAtual = classId ?? (turmas[0]?.id ?? null);

  const { data: linhas = [], isLoading, error } = trpc.notaFinal.daTurma.useQuery(
    { sessionToken: token, classId: turmaAtual as number },
    { enabled: !!token && !!turmaAtual, staleTime: 30_000 }
  );

  const filtradas = useMemo(() => {
    const q = busca.trim().toLowerCase();
    const base = q ? linhas.filter((l: any) => (l.aluno || "").toLowerCase().includes(q)) : linhas;
    return [...base].sort((a: any, b: any) => (b.media ?? -1) - (a.media ?? -1));
  }, [linhas, busca]);

  const resumo = useMemo(() => {
    const comMedia = linhas.filter((l: any) => l.media !== null);
    const n = comMedia.length;
    return {
      total: linhas.length,
      fechadas: n,
      media: n ? comMedia.reduce((s: number, l: any) => s + l.media, 0) / n : null,
      aprovados: comMedia.filter((l: any) => l.media >= 7).length,
      recuperacao: comMedia.filter((l: any) => l.media >= 5 && l.media < 7).length,
      reprovados: comMedia.filter((l: any) => l.media < 5).length,
    };
  }, [linhas]);

  function baixarCsv() {
    const cab = ["Aluno", "P1", "P2", "Seminario", "CasosClinicos", "Media", "Pendencias"];
    const linhasCsv = filtradas.map((l: any) =>
      [l.aluno, fmt(l.p1), fmt(l.p2), fmt(l.seminario), fmt(l.casosClinicos),
       fmt(l.media), (l.faltando || []).join("; ")]
        .map((c) => `"${String(c).replace(/"/g, '""')}"`).join(",")
    );
    const nome = turmas.find((t: any) => t.id === turmaAtual)?.name || `turma-${turmaAtual}`;
    const blob = new Blob(["﻿" + [cab.join(","), ...linhasCsv].join("\n")],
      { type: "text/csv;charset=utf-8" });
    const a = document.createElement("a");
    a.href = URL.createObjectURL(blob);
    a.download = `notas-finais-${nome}.csv`;
    a.click();
    URL.revokeObjectURL(a.href);
  }

  if (!token)
    return (
      <div className="min-h-screen flex items-center justify-center" style={{ backgroundColor: DARK_BG }}>
        <p className="text-white/60">Faça login como professor para ver esta página.</p>
      </div>
    );

  return (
    <div className="min-h-screen p-4 sm:p-8" style={{ backgroundColor: DARK_BG }}>
      <div className="max-w-6xl mx-auto">
        <Link href="/admin">
          <span className="inline-flex items-center gap-1.5 text-xs mb-4 cursor-pointer" style={{ color: ORANGE }}>
            <ArrowLeft size={14} /> Voltar ao painel
          </span>
        </Link>

        <div className="flex items-center gap-3 mb-6">
          <BarChart3 size={24} style={{ color: ORANGE }} />
          <h1 className="text-2xl font-bold text-white">Notas finais da turma</h1>
        </div>

        <p className="text-sm text-white/50 mb-5">
          Média = ((P1 + P2) / 2) × 0,75 + ((Seminário + Casos Clínicos) / 2) × 0,25.
          Como professor, você vê as notas de prova mesmo antes de liberar o resultado aos alunos.
        </p>

        <div className="flex flex-wrap items-center gap-3 mb-5">
          <select
            value={turmaAtual ?? ""}
            onChange={(e) => setClassId(Number(e.target.value))}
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
            <input
              value={busca}
              onChange={(e) => setBusca(e.target.value)}
              placeholder="buscar aluno"
              className="bg-transparent text-sm text-white outline-none w-44"
            />
          </div>

          <button
            onClick={baixarCsv}
            disabled={!filtradas.length}
            className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg text-sm font-medium text-white disabled:opacity-40"
            style={{ backgroundColor: ORANGE }}
          >
            <Download size={14} /> CSV
          </button>
        </div>

        {resumo.fechadas > 0 && (
          <div className="grid grid-cols-2 sm:grid-cols-5 gap-2 mb-5">
            {[
              ["Alunos", String(resumo.total), "rgba(255,255,255,0.7)"],
              ["Médias fechadas", String(resumo.fechadas), "rgba(255,255,255,0.7)"],
              ["Média da turma", resumo.media!.toFixed(2), cor(resumo.media)],
              ["Aprovados", String(resumo.aprovados), "#10B981"],
              ["Recuperação / Reprovados", `${resumo.recuperacao} / ${resumo.reprovados}`, ORANGE],
            ].map(([r, v, c]) => (
              <div key={r} className="rounded-lg p-3 text-center"
                   style={{ backgroundColor: CARD_BG, border: "1px solid rgba(255,255,255,0.1)" }}>
                <p className="text-[10px] text-white/40 mb-1">{r}</p>
                <p className="font-mono font-bold text-lg" style={{ color: c as string }}>{v}</p>
              </div>
            ))}
          </div>
        )}

        {isLoading && <p className="text-white/40 text-sm">Carregando…</p>}
        {error && <p className="text-sm" style={{ color: "#FF6B6B" }}>{error.message}</p>}

        {!isLoading && !error && (
          <div className="rounded-lg overflow-x-auto"
               style={{ backgroundColor: CARD_BG, border: "1px solid rgba(255,255,255,0.1)" }}>
            <table className="w-full text-sm">
              <thead>
                <tr style={{ borderBottom: "1px solid rgba(255,255,255,0.1)" }}>
                  {["Aluno", "P1", "P2", "Seminário", "Casos Cl.", "Média", "Pendências"].map((h, i) => (
                    <th key={h} className={`px-3 py-2.5 text-[11px] uppercase tracking-wide text-white/40 ${i === 0 || i === 6 ? "text-left" : "text-center"}`}>
                      {h}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {filtradas.map((l: any) => (
                  <tr key={l.memberId} style={{ borderBottom: "1px solid rgba(255,255,255,0.05)" }}>
                    <td className="px-3 py-2 text-white/85">{l.aluno}</td>
                    <td className="px-3 py-2 text-center font-mono" style={{ color: cor(l.p1) }}>{fmt(l.p1)}</td>
                    <td className="px-3 py-2 text-center font-mono" style={{ color: cor(l.p2) }}>{fmt(l.p2)}</td>
                    <td className="px-3 py-2 text-center font-mono" style={{ color: cor(l.seminario) }}>{fmt(l.seminario)}</td>
                    <td className="px-3 py-2 text-center font-mono" style={{ color: cor(l.casosClinicos) }}>{fmt(l.casosClinicos)}</td>
                    <td className="px-3 py-2 text-center font-mono font-bold" style={{ color: cor(l.media) }}>{fmt(l.media)}</td>
                    <td className="px-3 py-2 text-[11px] text-white/35">{(l.faltando || []).join("; ")}</td>
                  </tr>
                ))}
                {!filtradas.length && (
                  <tr><td colSpan={7} className="px-3 py-6 text-center text-white/40">Nenhum aluno.</td></tr>
                )}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
}
