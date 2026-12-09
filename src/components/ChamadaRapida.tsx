import React, { useEffect, useMemo, useState } from "react";
import {
  AlertCircle,
  Calendar,
  Check,
  CheckCircle2,
  ClipboardCheck,
  Search,
  Users,
  X,
} from "lucide-react";
import { Aluno, Presenca, Turma } from "../types";
import {
  buscarPresencaNaAula,
  calcularFrequenciaSemanalAluno,
  extrairModalidadeLimpa,
  formatarDataBR,
  getDataHojeSaoPaulo,
  getDiaSemanaPorData,
  isAlunoAtivo,
  isPresencaPendente,
  isPresencaValidaRealizada,
} from "../utils/frequenciaSemanal";
import { ordenarPorNomeAluno } from "../utils/papelAcesso";

export interface ChamadaRapidaItemPayload {
  aluno: Aluno;
  status: "Presente" | "Faltou";
}

export interface ChamadaRapidaBatchPayload {
  turma: Turma;
  data: string;
  marcacoes: ChamadaRapidaItemPayload[];
}

interface ChamadaRapidaProps {
  alunos: Aluno[];
  turmas: Turma[];
  presencas: Presenca[];
  activeRole: string;
  selectedTurmaId?: string;
  selectedDate?: string;
  onChangeTurmaId?: (turmaId: string) => void;
  onChangeDate?: (dataIso: string) => void;
  onSalvarChamadaEmLote: (payload: ChamadaRapidaBatchPayload) => Promise<{
    salvos: number;
    atualizados: number;
    ignorados: number;
  }>;
  onAbrirFichaAluno?: (aluno: Aluno) => void;
  compactHeader?: boolean;
}

export function ChamadaRapida({
  alunos,
  turmas,
  presencas,
  activeRole,
  selectedTurmaId: externalTurmaId,
  selectedDate: externalDate,
  onChangeTurmaId,
  onChangeDate,
  onSalvarChamadaEmLote,
  onAbrirFichaAluno,
  compactHeader = false,
}: ChamadaRapidaProps) {
  const hojeSp = useMemo(() => getDataHojeSaoPaulo(), []);
  const [localDate, setLocalDate] = useState<string>(externalDate || hojeSp);
  const [localTurmaId, setLocalTurmaId] = useState<string>(
    externalTurmaId || turmas[0]?.id || ""
  );
  const [mostrarTodosAtivos, setMostrarTodosAtivos] = useState<boolean>(false);
  const [busca, setBusca] = useState<string>("");
  const [ordemChamada, setOrdemChamada] = useState<"AZ" | "ZA">("AZ");
  const [marcacoes, setMarcacoes] = useState<Record<string, "Presente" | "Faltou">>({});
  const [savingBatch, setSavingBatch] = useState<boolean>(false);
  const [feedback, setFeedback] = useState<{
    type: "success" | "warning" | "error";
    text: string;
  } | null>(null);

  const isInstrutor = activeRole === "INSTRUTOR";

  useEffect(() => {
    if (isInstrutor) {
      setLocalDate(hojeSp);
      return;
    }
    if (externalDate) setLocalDate(externalDate);
  }, [externalDate, isInstrutor, hojeSp]);

  useEffect(() => {
    if (externalTurmaId && turmas.some((t) => t.id === externalTurmaId)) {
      setLocalTurmaId(externalTurmaId);
    } else if ((!localTurmaId || !turmas.some((t) => t.id === localTurmaId)) && turmas.length > 0) {
      const diaHoje = getDiaSemanaPorData(localDate).curto;
      const turmaHoje = turmas.find(
        (t) => Array.isArray(t.diasSemana) && t.diasSemana.includes(diaHoje)
      );
      setLocalTurmaId(turmaHoje?.id || turmas[0].id);
    }
  }, [externalTurmaId, turmas, localTurmaId, localDate]);

  const activeTurmaId =
    externalTurmaId && turmas.some((t) => t.id === externalTurmaId)
      ? externalTurmaId
      : localTurmaId;
  const activeDate = isInstrutor ? hojeSp : externalDate || localDate;

  const activeTurma = useMemo(
    () => turmas.find((t) => t.id === activeTurmaId) || null,
    [turmas, activeTurmaId]
  );

  const handleTurmaSelect = (id: string) => {
    setLocalTurmaId(id);
    setMarcacoes({});
    setFeedback(null);
    if (onChangeTurmaId) onChangeTurmaId(id);
  };

  const handleDateSelect = (data: string) => {
    if (!data) return;
    setLocalDate(data);
    setMarcacoes({});
    setFeedback(null);
    if (onChangeDate) onChangeDate(data);
  };

  const alunosAtivos = useMemo(
    () =>
      alunos
        .filter(isAlunoAtivo)
        .sort((a, b) => (a.nome || "").localeCompare(b.nome || "", "pt-BR")),
    [alunos]
  );

  const alunosDaTurma = useMemo(() => {
    if (!activeTurma) return [];
    return alunosAtivos.filter((a) => a.turmaId === activeTurma.id);
  }, [alunosAtivos, activeTurma]);

  const usarListaCompleta = mostrarTodosAtivos || alunosDaTurma.length === 0;
  const listaBase = usarListaCompleta ? alunosAtivos : alunosDaTurma;

  const listaFiltrada = useMemo(() => {
    const q = busca.trim().toLowerCase();
    const filtrados = q ? listaBase.filter((a) => (a.nome || "").toLowerCase().includes(q)) : listaBase;
    return ordenarPorNomeAluno<Aluno>(filtrados, (a: Aluno) => a.nome, ordemChamada);
  }, [listaBase, busca, ordemChamada]);

  const toggleStatusAluno = (alunoId: string, status: "Presente" | "Faltou") => {
    setMarcacoes((prev) => {
      if (prev[alunoId] === status) {
        const next = { ...prev };
        delete next[alunoId];
        return next;
      }
      return { ...prev, [alunoId]: status };
    });
  };

  const marcarTodosPresentes = () => {
    if (!activeTurma) return;
    const novoMapa: Record<string, "Presente" | "Faltou"> = { ...marcacoes };
    for (const al of listaFiltrada) {
      const jaTem = buscarPresencaNaAula(al.id, activeDate, activeTurma, presencas);
      const jaFinalizado = Boolean(jaTem && !isPresencaPendente(jaTem.status));
      if (!jaFinalizado) {
        novoMapa[al.id] = "Presente";
      }
    }
    setMarcacoes(novoMapa);
  };

  const limparMarcacoes = () => {
    setMarcacoes({});
    setFeedback(null);
  };

  const entries = Object.entries(marcacoes);
  const qtdPresentesSelecionados = entries.filter(([, s]) => s === "Presente").length;
  const qtdFaltasSelecionadas = entries.filter(([, s]) => s === "Faltou").length;
  const totalMarcados = entries.length;

  const handleSalvarTudo = async () => {
    if (!activeTurma || totalMarcados === 0 || savingBatch || activeRole === "ALUNO") return;

    const payloadItens: ChamadaRapidaItemPayload[] = entries
      .map(([alunoId, status]) => {
        const aluno = alunosAtivos.find((a) => a.id === alunoId);
        return aluno ? { aluno, status } : null;
      })
      .filter(Boolean) as ChamadaRapidaItemPayload[];

    if (payloadItens.length === 0) return;

    setSavingBatch(true);
    setFeedback(null);
    try {
      const res = await onSalvarChamadaEmLote({
        turma: activeTurma,
        data: activeDate,
        marcacoes: payloadItens,
      });

      setMarcacoes({});
      const totalGravados = res.salvos + res.atualizados;
      setFeedback({
        type: totalGravados > 0 ? "success" : "warning",
        text:
          totalGravados > 0
            ? `Chamada salva! ${res.salvos} nova(s), ${res.atualizados} check-in(s) pendente(s) atualizado(s)${
                res.ignorados > 0 ? ` (${res.ignorados} já finalizada(s) mantida(s))` : ""
              }.`
            : "Nenhum novo registro gravado porque todos selecionados já possuíam chamada finalizada.",
      });
    } catch (err: any) {
      setFeedback({
        type: "error",
        text: err?.message || "Erro ao salvar chamada em lote no Firestore.",
      });
    } finally {
      setSavingBatch(false);
    }
  };

  return (
    <div className="bg-zinc-950 border border-zinc-900 rounded-2xl p-4 sm:p-5 space-y-4 text-left">
      {/* Cabeçalho */}
      {!compactHeader && (
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 border-b border-zinc-900 pb-3">
          <div>
            <h3 className="text-sm sm:text-base font-black uppercase tracking-wider text-amber-400 flex items-center gap-2">
              <ClipboardCheck className="w-4 h-4 text-red-500" />
              Chamada Rápida
            </h3>
            <p className="text-[11px] text-zinc-400">
              Escolha a turma e a data, toque em Presente ou Falta e salve tudo de uma vez.
            </p>
          </div>
          <span className="text-[10px] font-mono text-zinc-400 bg-zinc-900 border border-zinc-800 px-2.5 py-1 rounded-lg self-start sm:self-auto">
            {getDiaSemanaPorData(activeDate).completo} · {formatarDataBR(activeDate)}
          </span>
        </div>
      )}

      {/* Passo 1: Escolher Turma e Data (grandes no celular) */}
      <div className="grid grid-cols-1 md:grid-cols-12 gap-3">
        <div className="md:col-span-7 space-y-1">
          <label className="text-[10px] font-mono font-bold uppercase text-zinc-400 block">
            1. Turma
          </label>
          <select
            value={activeTurmaId}
            onChange={(e) => handleTurmaSelect(e.target.value)}
            className="w-full min-h-[44px] bg-zinc-900 border border-zinc-800 rounded-xl px-3 py-2.5 text-xs sm:text-sm font-semibold text-white focus:outline-none focus:border-amber-500"
          >
            {turmas.length === 0 ? (
              <option value="">Nenhuma turma cadastrada</option>
            ) : (
              turmas.map((t) => (
                <option key={t.id} value={t.id}>
                  {extrairModalidadeLimpa(t)} · {t.horario} ({t.diasSemana?.join("/") || "Sem dias"})
                </option>
              ))
            )}
          </select>
        </div>

        <div className="md:col-span-5 space-y-1">
          <label className="text-[10px] font-mono font-bold uppercase text-zinc-400 block">
            2. Data da Aula {isInstrutor ? "(Hoje)" : ""}
          </label>
          {isInstrutor ? (
            <div className="w-full min-h-[44px] bg-zinc-900 border border-zinc-800 rounded-xl px-3 py-2 flex items-center gap-2 text-xs sm:text-sm font-mono font-bold text-amber-400">
              <Calendar className="w-4 h-4 text-amber-500 shrink-0" />
              <span>Hoje · {formatarDataBR(hojeSp)}</span>
            </div>
          ) : (
            <div className="flex items-center gap-2">
              <div className="relative flex-1">
                <Calendar className="w-4 h-4 text-amber-500 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                <input
                  type="date"
                  value={activeDate}
                  onChange={(e) => handleDateSelect(e.target.value)}
                  className="w-full min-h-[44px] bg-zinc-900 border border-zinc-800 rounded-xl pl-9 pr-3 py-2 text-xs sm:text-sm font-mono font-bold text-white focus:outline-none focus:border-amber-500"
                />
              </div>
              {activeDate !== hojeSp && (
                <button
                  type="button"
                  onClick={() => handleDateSelect(hojeSp)}
                  className="min-h-[44px] px-3.5 rounded-xl bg-zinc-900 hover:bg-zinc-800 border border-zinc-800 text-xs font-bold text-amber-400 cursor-pointer shrink-0"
                >
                  Hoje
                </button>
              )}
            </div>
          )}
        </div>
      </div>

      {/* Feedback */}
      {feedback && (
        <div
          className={`p-3 rounded-xl border text-xs font-mono flex items-center justify-between gap-2 animate-fadeIn ${
            feedback.type === "success"
              ? "bg-emerald-950/70 border-emerald-700 text-emerald-200"
              : feedback.type === "warning"
              ? "bg-amber-950/70 border-amber-700 text-amber-200"
              : "bg-red-950/70 border-red-700 text-red-200"
          }`}
        >
          <span className="flex items-center gap-2">
            {feedback.type === "success" ? (
              <CheckCircle2 className="w-4 h-4 shrink-0 text-emerald-400" />
            ) : (
              <AlertCircle className="w-4 h-4 shrink-0" />
            )}
            {feedback.text}
          </span>
          <button
            type="button"
            onClick={() => setFeedback(null)}
            className="text-zinc-400 hover:text-white p-1"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      )}

      {/* Filtro de escopo da turma + busca + atalhos de marcação */}
      {activeTurma && (
        <>
          <div className="flex flex-col lg:flex-row gap-2.5 lg:items-center justify-between bg-black/50 border border-zinc-900 rounded-xl p-2.5">
            <div className="flex flex-wrap items-center gap-1.5">
              <button
                type="button"
                onClick={() => setMostrarTodosAtivos(false)}
                disabled={alunosDaTurma.length === 0}
                className={`min-h-[38px] px-3 py-1.5 rounded-lg text-xs font-bold cursor-pointer transition-colors ${
                  !usarListaCompleta
                    ? "bg-red-800 text-white"
                    : "bg-zinc-900 text-zinc-400 hover:text-white disabled:opacity-40"
                }`}
              >
                Alunos da turma ({alunosDaTurma.length})
              </button>
              <button
                type="button"
                onClick={() => setMostrarTodosAtivos(true)}
                className={`min-h-[38px] px-3 py-1.5 rounded-lg text-xs font-bold cursor-pointer transition-colors ${
                  usarListaCompleta
                    ? "bg-red-800 text-white"
                    : "bg-zinc-900 text-zinc-400 hover:text-white"
                }`}
              >
                Todos ativos ({alunosAtivos.length})
              </button>
            </div>

            <div className="flex flex-wrap items-center gap-2 flex-1 lg:max-w-md">
              <div className="relative flex-1 min-w-[160px]">
                <Search className="w-4 h-4 text-zinc-500 absolute left-3 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  value={busca}
                  onChange={(e) => setBusca(e.target.value)}
                  placeholder="Filtrar aluno..."
                  className="w-full min-h-[38px] bg-zinc-900 border border-zinc-800 rounded-lg pl-9 pr-3 py-1.5 text-xs text-white placeholder-zinc-500 focus:outline-none focus:border-amber-500"
                />
              </div>
              <div className="flex items-center gap-1 bg-zinc-900 border border-zinc-800 rounded-lg p-1 text-[10px] font-mono font-bold shrink-0">
                <span className="text-zinc-400 px-1">Ordem:</span>
                <button
                  type="button"
                  onClick={() => setOrdemChamada("AZ")}
                  className={`px-2 py-1 rounded-md transition-colors cursor-pointer ${ordemChamada === "AZ" ? "bg-red-800 text-white" : "text-zinc-400 hover:text-white"}`}
                >
                  A–Z
                </button>
                <button
                  type="button"
                  onClick={() => setOrdemChamada("ZA")}
                  className={`px-2 py-1 rounded-md transition-colors cursor-pointer ${ordemChamada === "ZA" ? "bg-red-800 text-white" : "text-zinc-400 hover:text-white"}`}
                >
                  Z–A
                </button>
              </div>
              <button
                type="button"
                onClick={marcarTodosPresentes}
                className="min-h-[38px] px-3 py-1.5 rounded-lg bg-emerald-950/70 hover:bg-emerald-900/70 border border-emerald-800 text-emerald-300 text-xs font-bold cursor-pointer whitespace-nowrap"
              >
                Todos Presente
              </button>
              {totalMarcados > 0 && (
                <button
                  type="button"
                  onClick={limparMarcacoes}
                  className="min-h-[38px] px-3 py-1.5 rounded-lg bg-zinc-900 hover:bg-zinc-800 border border-zinc-800 text-zinc-300 text-xs font-bold cursor-pointer"
                >
                  Limpar
                </button>
              )}
            </div>
          </div>

          {alunosDaTurma.length === 0 && (
            <p className="text-[11px] font-mono text-amber-300 bg-amber-950/20 border border-amber-900/40 rounded-xl px-3 py-2">
              Nenhum aluno está vinculado diretamente ao ID desta turma; exibindo todos os alunos ativos para chamada.
            </p>
          )}

          {/* Lista de Alunos com botões grandes para toque no celular */}
          {listaFiltrada.length === 0 ? (
            <div className="py-10 text-center bg-black/40 border border-zinc-900 rounded-xl text-xs text-zinc-400 space-y-1">
              <Users className="w-6 h-6 text-zinc-600 mx-auto" />
              <p>Nenhum aluno encontrado para esta turma/busca.</p>
            </div>
          ) : (
            <div className="space-y-2.5 max-h-[460px] overflow-y-auto pr-0.5">
              {listaFiltrada.map((aluno) => {
                const registroExistente = buscarPresencaNaAula(
                  aluno.id,
                  activeDate,
                  activeTurma,
                  presencas
                );
                const jaPresente = Boolean(
                  registroExistente && isPresencaValidaRealizada(registroExistente.status)
                );
                const jaFaltou = Boolean(
                  registroExistente &&
                    (registroExistente.status === "Faltou" ||
                      registroExistente.status === "REJECTED" ||
                      registroExistente.status === "Justificado")
                );
                const pendenteCheckin = Boolean(
                  registroExistente && isPresencaPendente(registroExistente.status)
                );
                const jaFinalizado = jaPresente || jaFaltou;
                const draftStatus = marcacoes[aluno.id];
                const resumoSem = calcularFrequenciaSemanalAluno(aluno, presencas, activeDate);

                return (
                  <div
                    key={aluno.id}
                    className={`p-3 sm:p-3.5 rounded-2xl border flex flex-col sm:flex-row sm:items-center justify-between gap-3 transition-colors ${
                      draftStatus === "Presente"
                        ? "bg-emerald-950/25 border-emerald-700/70"
                        : draftStatus === "Faltou"
                        ? "bg-red-950/25 border-red-700/70"
                        : "bg-black/50 border-zinc-900"
                    }`}
                  >
                    <div className="min-w-0 flex-1 space-y-1">
                      <div className="flex items-center gap-2 flex-wrap">
                        {onAbrirFichaAluno ? (
                          <button
                            type="button"
                            onClick={() => onAbrirFichaAluno(aluno)}
                            className="text-sm font-bold text-white hover:text-amber-400 hover:underline text-left cursor-pointer truncate max-w-full"
                          >
                            {aluno.nome}
                          </button>
                        ) : (
                          <span className="text-sm font-bold text-white truncate">
                            {aluno.nome}
                          </span>
                        )}

                        {jaPresente && (
                          <span className="px-2 py-0.5 rounded-md bg-emerald-950 text-emerald-300 border border-emerald-800 text-[10px] font-mono font-bold">
                            ✓ Já salvo: Presente
                          </span>
                        )}
                        {jaFaltou && (
                          <span className="px-2 py-0.5 rounded-md bg-red-950 text-red-300 border border-red-800 text-[10px] font-mono font-bold">
                            ✕ Já salvo: {registroExistente?.status === "REJECTED" ? "Faltou" : registroExistente?.status}
                          </span>
                        )}
                        {pendenteCheckin && !draftStatus && (
                          <span className="px-2 py-0.5 rounded-md bg-amber-950 text-amber-300 border border-amber-800 text-[10px] font-mono font-bold">
                            ⏳ Check-in pendente
                          </span>
                        )}
                      </div>

                      <p className="text-[11px] font-mono text-zinc-400">
                        {resumoSem.contratadas !== null
                          ? `Semana: ${resumoSem.realizadas}/${resumoSem.contratadas}`
                          : `Semana: ${resumoSem.realizadas} aula(s)`}{" "}
                        · {aluno.graduacao || "Preparatória"}
                      </p>
                    </div>

                    {/* Botões grandes de um toque: Presente / Falta */}
                    {jaFinalizado ? (
                      <div className="text-xs font-mono text-zinc-400 sm:text-right shrink-0">
                        Chamada já registrada
                      </div>
                    ) : (
                      <div className="grid grid-cols-2 gap-2 sm:w-64 shrink-0">
                        <button
                          type="button"
                          onClick={() => toggleStatusAluno(aluno.id, "Presente")}
                          className={`min-h-[48px] px-4 py-2.5 rounded-xl font-black text-xs sm:text-sm uppercase tracking-wider flex items-center justify-center gap-1.5 border transition-all cursor-pointer active:scale-95 ${
                            draftStatus === "Presente"
                              ? "bg-emerald-600 border-emerald-400 text-white shadow-lg shadow-emerald-950/60"
                              : "bg-zinc-900 hover:bg-emerald-950/60 border-zinc-800 text-emerald-300"
                          }`}
                        >
                          <Check className="w-4 h-4 shrink-0" />
                          Presente
                        </button>
                        <button
                          type="button"
                          onClick={() => toggleStatusAluno(aluno.id, "Faltou")}
                          className={`min-h-[48px] px-4 py-2.5 rounded-xl font-black text-xs sm:text-sm uppercase tracking-wider flex items-center justify-center gap-1.5 border transition-all cursor-pointer active:scale-95 ${
                            draftStatus === "Faltou"
                              ? "bg-red-700 border-red-400 text-white shadow-lg shadow-red-950/60"
                              : "bg-zinc-900 hover:bg-red-950/60 border-zinc-800 text-red-300"
                          }`}
                        >
                          <X className="w-4 h-4 shrink-0" />
                          Falta
                        </button>
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          )}

          {/* Barra fixa de Salvar Tudo de Uma Vez */}
          <div className="sticky bottom-0 bg-zinc-950/95 backdrop-blur-md border border-zinc-800 rounded-2xl p-3 flex flex-col sm:flex-row sm:items-center justify-between gap-3 shadow-xl">
            <div className="text-xs font-mono flex flex-wrap items-center gap-3">
              <span className="text-zinc-300">
                Selecionados: <strong className="text-white">{totalMarcados}</strong>
              </span>
              <span className="text-emerald-400 font-bold">
                {qtdPresentesSelecionados} Presente(s)
              </span>
              <span className="text-red-400 font-bold">
                {qtdFaltasSelecionadas} Falta(s)
              </span>
            </div>

            <button
              type="button"
              disabled={totalMarcados === 0 || savingBatch || activeRole === "ALUNO"}
              onClick={handleSalvarTudo}
              className="w-full sm:w-auto min-h-[48px] px-6 py-3 rounded-xl bg-gradient-to-r from-red-800 to-amber-600 hover:from-red-700 hover:to-amber-500 disabled:opacity-40 text-white text-xs sm:text-sm font-black uppercase tracking-wider cursor-pointer transition-all shadow-lg flex items-center justify-center gap-2"
            >
              <CheckCircle2 className="w-4 h-4 shrink-0" />
              {savingBatch
                ? "Salvando chamada..."
                : `Salvar Chamada (${totalMarcados})`}
            </button>
          </div>
        </>
      )}
    </div>
  );
}
