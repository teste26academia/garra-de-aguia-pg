import React, { useState, useMemo } from "react";
import { Aluno, Turma, Presenca } from "../types";
import {
  CalendarDays,
  Clock,
  Sparkles,
  Award,
  CheckCircle,
  XCircle,
  HelpCircle,
  Smartphone,
  ChevronRight,
  User,
  ShieldAlert,
  Info
} from "lucide-react";
import {
  DIAS_GRADE_ORDENADOS,
  DiaGradeKey,
  extrairInicioFimHorario,
  extrairModalidadeLimpa,
  formatarDataBR,
  getDataHojeSaoPaulo,
  getDiaSemanaPorData
} from "../utils/frequenciaSemanal";
import { INITIAL_TURMAS } from "../data/mockData";
import { ModalCheckinAluno, TipoAcessoCheckin } from "./ModalCheckinAluno";

interface AlunoTreinosGradeProps {
  aluno?: Aluno | null;
  turmas: Turma[];
  presencas: Presenca[];
  onSolicitarPresencaComAula: (dados: {
    turmaId: string;
    data: string;
    modalidade: string;
    horario: string;
    tipoAcesso: TipoAcessoCheckin;
    observacao?: string;
  }) => Promise<void> | void;
  chavePix?: string;
}

export function AlunoTreinosGrade({
  aluno,
  turmas = [],
  presencas = [],
  onSolicitarPresencaComAula,
  chavePix
}: AlunoTreinosGradeProps) {
  const hojeIso = useMemo(() => getDataHojeSaoPaulo(), []);
  const diaHojeInfo = useMemo(() => getDiaSemanaPorData(hojeIso), [hojeIso]);

  // Turmas garantidas (fallback seguro caso Firestore esteja vazio ou iniciando)
  const listaTurmas = useMemo(() => {
    return turmas && turmas.length > 0 ? turmas : INITIAL_TURMAS;
  }, [turmas]);

  // Dia inicial selecionado na grade (dia de hoje se for de Seg a Sáb, ou Segunda)
  const diaInicial = useMemo((): DiaGradeKey => {
    const match = DIAS_GRADE_ORDENADOS.find((d) => d.key === diaHojeInfo.curto);
    return match ? match.key : "Segunda";
  }, [diaHojeInfo]);

  const [selectedDay, setSelectedDay] = useState<DiaGradeKey>(diaInicial);
  const [modoVisualizacao, setModoVisualizacao] = useState<"DIA" | "GRADE_COMPLETA">("DIA");
  const [modalCheckinAberto, setModalCheckinAberto] = useState<boolean>(false);
  const [turmaPreSelecionadaId, setTurmaPreSelecionadaId] = useState<string | undefined>(undefined);
  const [feedbackMsg, setFeedbackMsg] = useState<{ tipo: "sucesso" | "erro"; texto: string } | null>(null);

  // Aulas de hoje especificamente
  const aulasDeHoje = useMemo(() => {
    return listaTurmas
      .filter((t) => Array.isArray(t.diasSemana) && t.diasSemana.includes(diaHojeInfo.curto))
      .sort((a, b) => extrairInicioFimHorario(a.horario).inicioMin - extrairInicioFimHorario(b.horario).inicioMin);
  }, [listaTurmas, diaHojeInfo]);

  // Aulas do dia selecionado
  const aulasDoDiaSelecionado = useMemo(() => {
    return listaTurmas
      .filter((t) => Array.isArray(t.diasSemana) && t.diasSemana.includes(selectedDay))
      .sort((a, b) => extrairInicioFimHorario(a.horario).inicioMin - extrairInicioFimHorario(b.horario).inicioMin);
  }, [listaTurmas, selectedDay]);

  // Presenças do aluno (resiliente para aluno null/undefined)
  const alunoId = aluno?.id || "stu_1";
  const minhasPresencas = useMemo(() => {
    return presencas
      .filter((p) => p.alunoId === alunoId || p.alunoId === aluno?.userId || (aluno?.id && p.alunoId === `stu_${aluno.id}`))
      .sort((a, b) => (b.data || "").localeCompare(a.data || "") || (b.createdAt || "").localeCompare(a.createdAt || ""));
  }, [presencas, alunoId, aluno?.userId, aluno?.id]);

  const aulasAprovadasCount = minhasPresencas.filter((p) => p.status === "APPROVED" || p.status === "Presente").length;
  const aulasPendentesCount = minhasPresencas.filter((p) => p.status === "PENDING").length;

  const handleAbrirCheckin = (turmaId?: string) => {
    setTurmaPreSelecionadaId(turmaId);
    setModalCheckinAberto(true);
  };

  const handleConfirmarCheckin = async (dados: {
    turmaId: string;
    data: string;
    modalidade: string;
    horario: string;
    tipoAcesso: TipoAcessoCheckin;
    observacao?: string;
  }) => {
    try {
      await onSolicitarPresencaComAula(dados);
      setFeedbackMsg({
        tipo: "sucesso",
        texto: `✓ Check-in solicitado com sucesso para ${dados.modalidade} (${dados.horario})! Aguardando homologação do Professor.`
      });
      setTimeout(() => setFeedbackMsg(null), 7000);
    } catch (err: any) {
      setFeedbackMsg({
        tipo: "erro",
        texto: err.message || "Erro ao registrar check-in."
      });
      setTimeout(() => setFeedbackMsg(null), 7000);
    }
  };

  const getCorModalidade = (modalidade: string) => {
    const m = modalidade.toLowerCase();
    if (m.includes("tai chi") || m.includes("taichi")) {
      return {
        bg: "bg-cyan-950/40 border-cyan-700/60 text-cyan-300",
        badge: "bg-cyan-950 text-cyan-400 border border-cyan-800",
        icone: "☯"
      };
    }
    if (m.includes("boxe") || m.includes("sanda")) {
      return {
        bg: "bg-orange-950/40 border-orange-700/60 text-orange-300",
        badge: "bg-orange-950 text-orange-400 border border-orange-800",
        icone: "🥊"
      };
    }
    return {
      bg: "bg-red-950/40 border-red-700/60 text-amber-300",
      badge: "bg-red-950 text-amber-400 border border-red-800",
      icone: "🥋"
    };
  };

  return (
    <div className="space-y-6 text-left animate-fadeIn">
      {/* Toast Feedback */}
      {feedbackMsg && (
        <div
          className={`p-4 rounded-2xl border flex items-center justify-between gap-3 text-xs shadow-lg animate-fadeIn ${
            feedbackMsg.tipo === "sucesso"
              ? "bg-emerald-950/90 border-emerald-700 text-emerald-200"
              : "bg-red-950/90 border-red-700 text-red-200"
          }`}
        >
          <div className="flex items-center gap-2">
            {feedbackMsg.tipo === "sucesso" ? (
              <CheckCircle className="w-4 h-4 text-emerald-400 shrink-0" />
            ) : (
              <ShieldAlert className="w-4 h-4 text-red-400 shrink-0" />
            )}
            <span className="font-semibold">{feedbackMsg.texto}</span>
          </div>
          <button
            type="button"
            onClick={() => setFeedbackMsg(null)}
            className="text-zinc-400 hover:text-white text-sm px-1.5 py-0.5 rounded cursor-pointer"
          >
            ✕
          </button>
        </div>
      )}

      {/* 1. Header Oficial: Grade de Treinos da Semana */}
      <div className="bg-gradient-to-r from-zinc-950 via-zinc-900 to-black border border-zinc-800/80 rounded-3xl p-5 sm:p-6 shadow-xl relative overflow-hidden space-y-4">
        <div className="absolute top-0 right-0 w-64 h-64 bg-amber-500/5 rounded-full filter blur-3xl pointer-events-none"></div>

        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
          <div className="space-y-1.5">
            <div className="flex items-center gap-2 flex-wrap">
              <span className="px-2.5 py-0.5 rounded-full bg-amber-500 text-black font-mono text-[9px] font-black uppercase tracking-wider">
                🥋 Garra de Águia · Treino Livre
              </span>
              <span className="text-[11px] font-mono text-zinc-400">
                {diaHojeInfo.completo} · {formatarDataBR(hojeIso)}
              </span>
            </div>
            <h2 className="text-xl sm:text-2xl font-black text-white uppercase tracking-wide font-sans">
              Grade da Semana &amp; Meus Treinos
            </h2>
            <p className="text-xs text-zinc-300 max-w-2xl leading-relaxed">
              Aqui você confere todos os dias e horários em que pode treinar. Na Garra de Águia você <strong className="text-amber-400">não tem turma fixa</strong> — treine livremente em qualquer aula da semana (Kung Fu, Tai Chi Chuan e Boxe Chinês), inclusive pagando avulso ou pelo TotalPass!
            </p>
          </div>

          <div className="shrink-0 flex flex-col sm:flex-row gap-2">
            <button
              type="button"
              onClick={() => handleAbrirCheckin()}
              className="px-5 py-3.5 rounded-2xl bg-gradient-to-r from-red-800 via-red-700 to-amber-600 hover:from-red-750 hover:to-amber-500 text-white font-black text-xs uppercase tracking-wider shadow-lg active:scale-98 transition-all flex items-center justify-center gap-2 cursor-pointer border border-red-700/50"
            >
              <span>⚡</span>
              <span>SOLICITAR PRESENÇA DE HOJE</span>
            </button>
          </div>
        </div>

        {/* Mini cards de resumo de frequência do aluno */}
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5 pt-2 border-t border-zinc-900">
          <div className="p-3 bg-zinc-950/70 border border-zinc-900 rounded-2xl">
            <span className="text-[9px] font-mono text-zinc-500 uppercase tracking-wider block">Presenças Aprovadas</span>
            <span className="text-base font-black font-mono text-emerald-400">{aulasAprovadasCount} aulas</span>
          </div>

          <div className="p-3 bg-zinc-950/70 border border-zinc-900 rounded-2xl">
            <span className="text-[9px] font-mono text-zinc-500 uppercase tracking-wider block">Check-ins Pendentes</span>
            <span className="text-base font-black font-mono text-amber-400">{aulasPendentesCount}</span>
          </div>

          <div className="p-3 bg-zinc-950/70 border border-zinc-900 rounded-2xl">
            <span className="text-[9px] font-mono text-zinc-500 uppercase tracking-wider block">Aulas de Hoje ({diaHojeInfo.curto})</span>
            <span className="text-base font-black font-mono text-white">{aulasDeHoje.length} opções</span>
          </div>

          <div className="p-3 bg-zinc-950/70 border border-zinc-900 rounded-2xl">
            <span className="text-[9px] font-mono text-zinc-500 uppercase tracking-wider block">Modalidades</span>
            <span className="text-xs font-bold text-amber-300">Kung Fu / Tai Chi / Boxe</span>
          </div>
        </div>
      </div>

      {/* 2. Bloco: Aulas de Hoje (Acesso Imediato) */}
      <section className="bg-zinc-950 border border-zinc-900 rounded-3xl p-5 space-y-3.5 shadow-md">
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2 border-b border-zinc-900 pb-3">
          <div className="flex items-center gap-2">
            <div className="w-2.5 h-2.5 rounded-full bg-emerald-500 animate-pulse"></div>
            <h3 className="text-sm font-black text-white uppercase tracking-wider font-sans">
              Aulas Disponíveis Hoje ({diaHojeInfo.completo})
            </h3>
          </div>
          <span className="text-[10.5px] font-mono text-zinc-400">
            Clique na aula para solicitar sua presença
          </span>
        </div>

        {aulasDeHoje.length === 0 ? (
          <div className="p-6 bg-zinc-900/30 border border-zinc-900 rounded-2xl text-center space-y-2">
            <CalendarDays className="w-7 h-7 text-zinc-600 mx-auto" />
            <p className="text-xs font-bold text-zinc-300">Hoje não há aulas programadas na grade regular.</p>
            <p className="text-[11px] text-zinc-500 max-w-md mx-auto">
              Confira abaixo os dias e horários da semana para planejar seus próximos treinos na academia.
            </p>
          </div>
        ) : (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
            {aulasDeHoje.map((turma) => {
              const modLimpa = extrairModalidadeLimpa(turma);
              const estilo = getCorModalidade(modLimpa);
              const instrutor = turma.instrutorNome || "Professor Décio Padovani";

              return (
                <div
                  key={turma.id}
                  className={`p-4 rounded-2xl border transition-all flex flex-col justify-between gap-3 shadow-sm ${estilo.bg}`}
                >
                  <div className="space-y-1.5">
                    <div className="flex items-center justify-between gap-1">
                      <span className={`px-2 py-0.5 rounded text-[9px] font-black uppercase font-mono tracking-wider ${estilo.badge}`}>
                        {estilo.icone} {modLimpa}
                      </span>
                      <span className="text-[9px] font-mono font-bold text-emerald-400 bg-emerald-950 px-1.5 py-0.5 rounded border border-emerald-900">
                        HOJE
                      </span>
                    </div>

                    <div className="text-white font-mono font-black text-base pt-1">
                      {turma.horario || "15:00 - 16:00"}
                    </div>

                    <p className="text-[11px] text-zinc-300">
                      Instrutor: <strong className="text-white">{instrutor}</strong>
                    </p>
                  </div>

                  <button
                    type="button"
                    onClick={() => handleAbrirCheckin(turma.id)}
                    className="w-full py-2.5 px-3 rounded-xl bg-red-700 hover:bg-red-650 text-white font-black text-[11px] uppercase tracking-wider shadow transition-all active:scale-98 flex items-center justify-center gap-1.5 cursor-pointer"
                  >
                    <span>⚡ Fazer Check-in</span>
                  </button>
                </div>
              );
            })}
          </div>
        )}
      </section>

      {/* 3. Bloco: Grade Completa da Semana (Segunda a Sábado) */}
      <section className="bg-zinc-950 border border-zinc-900 rounded-3xl p-5 sm:p-6 space-y-4 shadow-md">
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 border-b border-zinc-900 pb-3">
          <div>
            <h3 className="text-sm sm:text-base font-black text-white uppercase tracking-wider flex items-center gap-2 font-sans">
              <CalendarDays className="w-4 h-4 text-amber-500" />
              Grade Semanal de Horários da Academia
            </h3>
            <p className="text-[11px] text-zinc-400">
              Veja em quais dias e horários acontecem as aulas de Kung Fu, Tai Chi Chuan e Boxe Chinês.
            </p>
          </div>

          <div className="flex items-center gap-1.5 bg-zinc-900 p-1 rounded-xl border border-zinc-800 self-start sm:self-auto">
            <button
              type="button"
              onClick={() => setModoVisualizacao("DIA")}
              className={`px-3 py-1.5 rounded-lg text-xs font-bold transition-all cursor-pointer ${
                modoVisualizacao === "DIA" ? "bg-red-800 text-white shadow-sm" : "text-zinc-400 hover:text-white"
              }`}
            >
              Por Dia
            </button>
            <button
              type="button"
              onClick={() => setModoVisualizacao("GRADE_COMPLETA")}
              className={`px-3 py-1.5 rounded-lg text-xs font-bold transition-all cursor-pointer ${
                modoVisualizacao === "GRADE_COMPLETA" ? "bg-red-800 text-white shadow-sm" : "text-zinc-400 hover:text-white"
              }`}
            >
              Semana Completa
            </button>
          </div>
        </div>

        {modoVisualizacao === "DIA" ? (
          <div className="space-y-4">
            {/* Seletor de Dia da Semana */}
            <div className="grid grid-cols-3 sm:grid-cols-6 gap-1.5 p-1.5 bg-zinc-900/90 border border-zinc-800 rounded-2xl">
              {DIAS_GRADE_ORDENADOS.map((dia) => {
                const ativo = selectedDay === dia.key;
                const isHoje = dia.key === diaHojeInfo.curto;
                const qtdAulas = listaTurmas.filter(
                  (t) => Array.isArray(t.diasSemana) && t.diasSemana.includes(dia.key)
                ).length;

                return (
                  <button
                    key={dia.key}
                    type="button"
                    onClick={() => setSelectedDay(dia.key)}
                    className={`py-2 px-1.5 rounded-xl text-xs font-bold transition-all flex flex-col items-center justify-center cursor-pointer ${
                      ativo
                        ? "bg-red-850 text-white border border-red-650 shadow-md"
                        : "text-zinc-400 hover:text-white hover:bg-zinc-800/60"
                    }`}
                  >
                    <div className="flex items-center gap-1">
                      <span>{dia.abreviacao}</span>
                      {isHoje && <span className="w-1.5 h-1.5 rounded-full bg-amber-400"></span>}
                    </div>
                    <span className={`text-[10px] font-mono mt-0.5 ${ativo ? "text-amber-300" : "text-zinc-500"}`}>
                      {qtdAulas} {qtdAulas === 1 ? "aula" : "aulas"}
                    </span>
                  </button>
                );
              })}
            </div>

            {/* Lista de Aulas do Dia Selecionado */}
            <div className="space-y-2.5">
              <div className="flex items-center justify-between text-xs text-zinc-400">
                <span className="font-bold text-white">
                  Aulas de {DIAS_GRADE_ORDENADOS.find((d) => d.key === selectedDay)?.completo}
                  {selectedDay === diaHojeInfo.curto && (
                    <span className="ml-2 px-1.5 py-0.2 rounded bg-amber-950 text-amber-400 border border-amber-900 text-[10px] font-mono">
                      (Hoje)
                    </span>
                  )}
                </span>
                <span className="font-mono text-[11px]">
                  {aulasDoDiaSelecionado.length} {aulasDoDiaSelecionado.length === 1 ? "aula cadastrada" : "aulas cadastradas"}
                </span>
              </div>

              {aulasDoDiaSelecionado.length === 0 ? (
                <div className="p-6 bg-zinc-900/40 border border-zinc-900 rounded-2xl text-center text-xs text-zinc-500 font-mono">
                  Nenhuma aula regular agendada para {selectedDay}.
                </div>
              ) : (
                <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3">
                  {aulasDoDiaSelecionado.map((turma) => {
                    const modLimpa = extrairModalidadeLimpa(turma);
                    const estilo = getCorModalidade(modLimpa);
                    const instrutor = turma.instrutorNome || "Professor Décio Padovani";
                    const isHoje = selectedDay === diaHojeInfo.curto;

                    return (
                      <div
                        key={turma.id}
                        className="p-4 bg-zinc-900/80 border border-zinc-800 hover:border-zinc-700 rounded-2xl flex flex-col justify-between gap-3 transition-colors"
                      >
                        <div className="space-y-1.5">
                          <div className="flex items-center justify-between">
                            <span className={`px-2 py-0.5 rounded text-[9.5px] font-black uppercase font-mono ${estilo.badge}`}>
                              {estilo.icone} {modLimpa}
                            </span>
                            <span className="text-[10px] font-mono text-zinc-500">
                              {Array.isArray(turma.diasSemana) ? turma.diasSemana.join(", ") : ""}
                            </span>
                          </div>

                          <div className="text-white font-mono font-bold text-base pt-0.5">
                            {turma.horario}
                          </div>

                          <p className="text-xs text-zinc-400">
                            Instrutor: <strong className="text-zinc-200">{instrutor}</strong>
                          </p>
                        </div>

                        {isHoje && (
                          <button
                            type="button"
                            onClick={() => handleAbrirCheckin(turma.id)}
                            className="w-full py-2 px-3 rounded-xl bg-red-800 hover:bg-red-750 text-white font-bold text-xs uppercase transition-all flex items-center justify-center gap-1.5 cursor-pointer"
                          >
                            <span>⚡ Fazer Check-in Nesta Aula</span>
                          </button>
                        )}
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          </div>
        ) : (
          /* Grade Completa Semanal (Todos os dias lado a lado) */
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4 pt-1">
            {DIAS_GRADE_ORDENADOS.map((dia) => {
              const aulasDoDia = listaTurmas
                .filter((t) => Array.isArray(t.diasSemana) && t.diasSemana.includes(dia.key))
                .sort((a, b) => extrairInicioFimHorario(a.horario).inicioMin - extrairInicioFimHorario(b.horario).inicioMin);
              const isHoje = dia.key === diaHojeInfo.curto;

              return (
                <div
                  key={dia.key}
                  className={`p-4 rounded-2xl border space-y-3 ${
                    isHoje
                      ? "bg-zinc-900/90 border-amber-500/60 ring-1 ring-amber-500/30"
                      : "bg-zinc-900/50 border-zinc-800/80"
                  }`}
                >
                  <div className="flex items-center justify-between border-b border-zinc-800/80 pb-2">
                    <span className="text-xs font-bold text-white flex items-center gap-1.5 font-sans uppercase">
                      {dia.completo}
                      {isHoje && (
                        <span className="px-1.5 py-0.2 rounded bg-amber-500 text-black font-mono font-black text-[9px]">
                          HOJE
                        </span>
                      )}
                    </span>
                    <span className="text-[10px] font-mono text-zinc-400">
                      {aulasDoDia.length} {aulasDoDia.length === 1 ? "aula" : "aulas"}
                    </span>
                  </div>

                  {aulasDoDia.length === 0 ? (
                    <p className="text-[11px] text-zinc-500 font-mono py-2">Sem aulas regulares</p>
                  ) : (
                    <div className="space-y-2">
                      {aulasDoDia.map((t) => {
                        const modLimpa = extrairModalidadeLimpa(t);
                        const estilo = getCorModalidade(modLimpa);

                        return (
                          <div
                            key={t.id}
                            className="p-2.5 rounded-xl bg-zinc-950/70 border border-zinc-850 flex items-center justify-between gap-2"
                          >
                            <div className="min-w-0">
                              <div className="flex items-center gap-1.5">
                                <span className="text-[10px]">{estilo.icone}</span>
                                <span className="text-xs font-bold text-white truncate">{modLimpa}</span>
                              </div>
                              <span className="text-[11px] font-mono font-bold text-amber-400">
                                {t.horario}
                              </span>
                            </div>

                            {isHoje && (
                              <button
                                type="button"
                                onClick={() => handleAbrirCheckin(t.id)}
                                className="px-2.5 py-1 rounded-lg bg-red-800 hover:bg-red-700 text-white font-mono text-[10px] font-bold uppercase shrink-0 cursor-pointer"
                              >
                                Check-in
                              </button>
                            )}
                          </div>
                        );
                      })}
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        )}
      </section>

      {/* 4. Bloco: Minhas Presenças & Histórico (Preservando Frequência) */}
      <section className="bg-zinc-950 border border-zinc-900 rounded-3xl p-5 sm:p-6 space-y-4 shadow-md">
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2 border-b border-zinc-900 pb-3">
          <div>
            <h3 className="text-sm sm:text-base font-black text-white uppercase tracking-wider flex items-center gap-2 font-sans">
              <Award className="w-4 h-4 text-emerald-400" />
              Minhas Presenças &amp; Histórico de Frequência
            </h3>
            <p className="text-[11px] text-zinc-400">
              Acompanhe suas presenças homologadas e solicitações de check-in realizadas.
            </p>
          </div>
          <span className="text-xs font-mono font-bold px-2.5 py-1 rounded-xl bg-zinc-900 text-zinc-300 border border-zinc-800 self-start sm:self-auto">
            Total: {minhasPresencas.length} registros
          </span>
        </div>

        {minhasPresencas.length === 0 ? (
          <div className="py-8 text-center text-xs text-zinc-500 font-mono space-y-1">
            <p>Nenhum registro de presença solicitado até o momento.</p>
            <p className="text-[11px] text-zinc-600">
              Use o botão "SOLICITAR PRESENÇA DE HOJE" acima para enviar seu primeiro check-in de treino.
            </p>
          </div>
        ) : (
          <div className="space-y-2 max-h-80 overflow-y-auto pr-1">
            {minhasPresencas.map((p) => {
              const isAprovado = p.status === "APPROVED" || p.status === "Presente";
              const isPendente = p.status === "PENDING";
              const isRejeitado = p.status === "REJECTED" || p.status === "Faltou";

              return (
                <div
                  key={p.id}
                  className="p-3 bg-zinc-900/70 border border-zinc-850 hover:border-zinc-750 rounded-2xl flex flex-col sm:flex-row sm:items-center justify-between gap-2.5 text-xs transition-colors"
                >
                  <div className="flex items-center gap-3">
                    <div
                      className={`w-7 h-7 rounded-xl flex items-center justify-center shrink-0 ${
                        isAprovado
                          ? "bg-emerald-950 text-emerald-400 border border-emerald-800"
                          : isPendente
                          ? "bg-amber-950 text-amber-400 border border-amber-800 animate-pulse"
                          : isRejeitado
                          ? "bg-rose-950 text-rose-400 border border-rose-800"
                          : "bg-zinc-800 text-zinc-400"
                      }`}
                    >
                      {isAprovado && <CheckCircle className="w-4 h-4" />}
                      {isPendente && <Clock className="w-4 h-4" />}
                      {isRejeitado && <XCircle className="w-4 h-4" />}
                      {!isAprovado && !isPendente && !isRejeitado && <HelpCircle className="w-4 h-4" />}
                    </div>

                    <div className="space-y-0.5">
                      <div className="flex items-center gap-2 flex-wrap">
                        <strong className="text-white text-xs">{p.modalidade || "Kung Fu"}</strong>
                        <span className="font-mono text-zinc-300">{p.data ? formatarDataBR(p.data) : "Sem data"}</span>
                        {p.horario && (
                          <span className="font-mono text-[11px] text-amber-400 bg-amber-950/40 px-1.5 py-0.2 rounded border border-amber-900/40">
                            {p.horario}
                          </span>
                        )}
                      </div>

                      <div className="text-[10.5px] text-zinc-400 flex items-center gap-2 flex-wrap">
                        <span>{p.solicitadoPorAluno ? "Solicitado via App" : "Lançado pelo Professor"}</span>
                        {p.observacao && (
                          <span className="text-amber-300 font-mono bg-zinc-950 px-1.5 py-0.2 rounded border border-zinc-800">
                            {p.observacao}
                          </span>
                        )}
                        {p.confirmadoPor && (
                          <span className="text-zinc-500">Homologado por: {p.confirmadoPor}</span>
                        )}
                      </div>
                    </div>
                  </div>

                  <span
                    className={`px-2.5 py-1 rounded-xl text-[10px] font-mono font-bold uppercase tracking-wider shrink-0 border self-start sm:self-auto ${
                      isAprovado
                        ? "bg-emerald-950 text-emerald-400 border-emerald-800"
                        : isPendente
                        ? "bg-amber-950 text-amber-400 border-amber-800"
                        : isRejeitado
                        ? "bg-rose-950 text-rose-400 border-rose-800"
                        : "bg-zinc-900 text-zinc-400 border-zinc-800"
                    }`}
                  >
                    {isAprovado
                      ? "✓ Presença Confirmada"
                      : isPendente
                      ? "⏳ Aguardando Homologação"
                      : isRejeitado
                      ? "✕ Faltou / Recusada"
                      : p.status}
                  </span>
                </div>
              );
            })}
          </div>
        )}
      </section>

      {/* Modal de Check-in */}
      <ModalCheckinAluno
        isOpen={modalCheckinAberto}
        onClose={() => {
          setModalCheckinAberto(false);
          setTurmaPreSelecionadaId(undefined);
        }}
        aluno={aluno}
        turmas={listaTurmas}
        presencas={presencas}
        initialTurmaId={turmaPreSelecionadaId}
        dataIso={hojeIso}
        onConfirmarCheckin={handleConfirmarCheckin}
      />
    </div>
  );
}
