import React, { useMemo, useState, useRef, useEffect } from "react";
import {
  Calendar,
  Clock,
  Users,
  CheckCircle2,
  AlertTriangle,
  Search,
  Check,
  X,
  ClipboardCheck,
  ShieldAlert,
  ChevronRight,
  FileEdit,
  UserCheck,
  Ban,
} from "lucide-react";
import { ChamadaRapida, ChamadaRapidaBatchPayload } from "./ChamadaRapida";
import { Aluno, Presenca, Turma } from "../types";
import { ordenarPorNomeAluno } from "../utils/papelAcesso";
import {
  DIAS_GRADE_ORDENADOS,
  DiaGradeKey,
  buscarPresencaNaAula,
  calcularFrequenciaSemanalAluno,
  classificarModalidade,
  extrairInicioFimHorario,
  extrairModalidadeLimpa,
  formatarDataBR,
  getDataDoDiaNaSemana,
  getDataHojeSaoPaulo,
  getDiaSemanaPorData,
  getIntervaloSemanaSaoPaulo,
  getMinutosAgoraSaoPaulo,
  isAlunoAtivo,
  isPresencaPendente,
  isPresencaValidaRealizada,
} from "../utils/frequenciaSemanal";

export interface RegistrarPresencaAulaPayload {
  aluno: Aluno;
  turma: Turma;
  data: string;
  status: "Presente" | "Faltou" | "Justificado";
  observacao?: string;
}

interface AulasGradeChamadaProps {
  alunos: Aluno[];
  turmas: Turma[];
  presencas: Presenca[];
  activeRole: string;
  onRegistrarPresencaAula: (payload: RegistrarPresencaAulaPayload) => Promise<{
    alreadyExists?: boolean;
    message?: string;
  }>;
  onDecideCheckin: (presId: string, status: "APPROVED" | "REJECTED") => Promise<void> | void;
  onDecideCheckinBatch?: (ids: string[], status: "APPROVED" | "REJECTED") => Promise<number>;
  onSalvarChamadaEmLote?: (payload: ChamadaRapidaBatchPayload) => Promise<{
    salvos: number;
    atualizados: number;
    ignorados: number;
  }>;
  onIrParaHomologacao: (filtro?: "PENDING" | "APPROVED" | "REJECTED") => void;
  initialTurmaId?: string;
  onAbrirFichaAluno?: (aluno: Aluno) => void;
}

function ModalidadeIcon({ modalidade }: { modalidade: string }) {
  const { chave } = classificarModalidade(modalidade);

  if (chave === "taichi") {
    return (
      <div className="w-10 h-10 rounded-xl bg-blue-950/80 border border-blue-800/60 flex items-center justify-center shrink-0">
        <svg viewBox="0 0 24 24" className="w-5 h-5" aria-hidden="true">
          <circle cx="12" cy="12" r="9.5" fill="#1d4ed8" stroke="#93c5fd" strokeWidth="1.2" />
          <path d="M12 2.5a9.5 9.5 0 0 1 0 19a4.75 4.75 0 0 1 0-9.5a4.75 4.75 0 0 0 0-9.5z" fill="#f8fafc" />
          <circle cx="12" cy="7.25" r="1.4" fill="#1d4ed8" />
          <circle cx="12" cy="16.75" r="1.4" fill="#f8fafc" />
        </svg>
      </div>
    );
  }

  if (chave === "sanda") {
    return (
      <div className="w-10 h-10 rounded-xl bg-amber-950/70 border border-amber-700/60 flex items-center justify-center shrink-0">
        <svg viewBox="0 0 24 24" className="w-5 h-5 text-amber-400" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
          <path d="M7 11V7a3 3 0 0 1 6 0v4" />
          <path d="M13 8.5V6a2.5 2.5 0 0 1 5 0v6.5a5.5 5.5 0 0 1-5.5 5.5h-2A5.5 5.5 0 0 1 5 12.5V10a2 2 0 0 1 4 0v1" />
          <path d="M8 21h7" />
        </svg>
      </div>
    );
  }

  return (
    <div className="w-10 h-10 rounded-xl bg-red-900/75 border border-red-700/70 flex items-center justify-center shrink-0">
      <svg viewBox="0 0 24 24" className="w-5 h-5 text-white" fill="currentColor" aria-hidden="true">
        <circle cx="13.5" cy="4.5" r="2" />
        <path d="M11 8.2l3.8 1.6 4.7-3.3 1.2 1.7-4.8 3.8-2.1 1.4 1.3 4.8 3.6 3-1.3 1.6-4.1-3.5-1.4-4.2-3.4 2.1-3.7-1.4.8-1.9 3 1.1 2.7-1.8-1.4-3.2L7 10.6l-.8-1.9 4.8-.5z" />
      </svg>
    </div>
  );
}

function obterIniciais(nome?: string): string {
  if (!nome) return "AL";
  const partes = nome.trim().split(/\s+/).filter(Boolean);
  if (partes.length === 1) return partes[0].slice(0, 2).toUpperCase();
  return `${partes[0][0]}${partes[partes.length - 1][0]}`.toUpperCase();
}

export function AulasGradeChamada({
  alunos,
  turmas,
  presencas,
  activeRole,
  onRegistrarPresencaAula,
  onDecideCheckin,
  onDecideCheckinBatch,
  onSalvarChamadaEmLote,
  onIrParaHomologacao,
  initialTurmaId,
  onAbrirFichaAluno,
}: AulasGradeChamadaProps) {
  const hojeSaoPaulo = useMemo(() => getDataHojeSaoPaulo(), []);
  const [selectedDate, setSelectedDate] = useState<string>(hojeSaoPaulo);
  const [modoChamadaGrade, setModoChamadaGrade] = useState<"RAPIDA" | "INDIVIDUAL">("RAPIDA");
  const [approvingBatchAula, setApprovingBatchAula] = useState<boolean>(false);

  const diaInicial = useMemo((): DiaGradeKey => {
    const info = getDiaSemanaPorData(hojeSaoPaulo).curto;
    const match = DIAS_GRADE_ORDENADOS.find((d) => d.key === info);
    return match ? match.key : "Segunda";
  }, [hojeSaoPaulo]);

  const [selectedDay, setSelectedDay] = useState<DiaGradeKey>(diaInicial);
  const [selectedTurmaId, setSelectedTurmaId] = useState<string>(initialTurmaId || "");

  const isInstrutor = activeRole === "INSTRUTOR";

  useEffect(() => {
    if (isInstrutor) {
      setSelectedDate(hojeSaoPaulo);
      setSelectedDay(diaInicial);
    }
  }, [isInstrutor, hojeSaoPaulo, diaInicial]);

  useEffect(() => {
    if (initialTurmaId) {
      setSelectedTurmaId(initialTurmaId);
    }
  }, [initialTurmaId]);
  const [chamadaIniciada, setChamadaIniciada] = useState<boolean>(true);
  const [searchAluno, setSearchAluno] = useState<string>("");
  const [filtroChamada, setFiltroChamada] = useState<"TODOS" | "PENDENTES" | "PRESENTES" | "EXCEDENTES">("TODOS");
  const [ordemGrade, setOrdemGrade] = useState<"AZ" | "ZA">("AZ");
  const [savingStudentId, setSavingStudentId] = useState<string | null>(null);
  const [alertaFeedback, setAlertaFeedback] = useState<{
    tipo: "success" | "warning" | "error";
    titulo: string;
    mensagem: string;
  } | null>(null);

  const chamadaSectionRef = useRef<HTMLDivElement | null>(null);

  const minutosAgora = getMinutosAgoraSaoPaulo();
  const isDataHoje = selectedDate === hojeSaoPaulo;
  const diaDaDataSelecionada = getDiaSemanaPorData(selectedDate);
  const intervaloSemana = useMemo(() => getIntervaloSemanaSaoPaulo(selectedDate), [selectedDate]);

  // Turmas cadastradas no sistema filtradas pelo dia selecionado e ordenadas cronologicamente
  const aulasDoDia = useMemo(() => {
    const diaFiltro = isInstrutor ? diaDaDataSelecionada.curto : selectedDay;
    return turmas
      .filter((t) => Array.isArray(t.diasSemana) && t.diasSemana.includes(diaFiltro))
      .sort((a, b) => {
        const ha = extrairInicioFimHorario(a.horario);
        const hb = extrairInicioFimHorario(b.horario);
        return ha.inicioMin - hb.inicioMin;
      });
  }, [turmas, selectedDay, isInstrutor, diaDaDataSelecionada.curto]);

  // Aula ativa selecionada (com fallback automático para a aula em andamento ou primeira aula do dia)
  const activeTurma = useMemo(() => {
    if (aulasDoDia.length === 0) return null;
    const explicit = aulasDoDia.find((t) => t.id === selectedTurmaId);
    if (explicit) return explicit;

    if (isDataHoje) {
      const emAndamento = aulasDoDia.find((t) => {
        const h = extrairInicioFimHorario(t.horario);
        return h.valido && minutosAgora >= h.inicioMin && minutosAgora <= h.fimMin;
      });
      if (emAndamento) return emAndamento;
    }

    return aulasDoDia[0];
  }, [aulasDoDia, selectedTurmaId, isDataHoje, minutosAgora]);

  // Ao trocar de dia na barra Seg-Sáb, ajusta também a data dentro da mesma semana
  const handleSelectDay = (dayKey: DiaGradeKey) => {
    setSelectedDay(dayKey);
    const novaData = getDataDoDiaNaSemana(selectedDate, dayKey);
    setSelectedDate(novaData);
    setSelectedTurmaId("");
    setAlertaFeedback(null);
  };

  const handleChangeDate = (newDate: string) => {
    if (!newDate) return;
    setSelectedDate(newDate);
    const info = getDiaSemanaPorData(newDate).curto;
    const match = DIAS_GRADE_ORDENADOS.find((d) => d.key === info);
    if (match) {
      setSelectedDay(match.key);
    }
    setSelectedTurmaId("");
    setAlertaFeedback(null);
  };

  const handleSelectAulaParaChamada = (turma: Turma) => {
    setSelectedTurmaId(turma.id);
    setChamadaIniciada(true);
    setAlertaFeedback(null);
    if (window.innerWidth < 1280 && chamadaSectionRef.current) {
      setTimeout(() => {
        chamadaSectionRef.current?.scrollIntoView({ behavior: "smooth", block: "start" });
      }, 60);
    }
  };

  // Todos os alunos ativos (aulas mistas: sem filtro fixo por turma/modalidade)
  const alunosAtivos = useMemo(() => {
    return alunos
      .filter(isAlunoAtivo)
      .sort((a, b) => (a.nome || "").localeCompare(b.nome || "", "pt-BR"));
  }, [alunos]);

  // Dados enriquecidos de cada aluno na aula selecionada + resumo semanal
  const linhasChamada = useMemo(() => {
    return alunosAtivos.map((aluno) => {
      const resumoSemana = calcularFrequenciaSemanalAluno(aluno, presencas, selectedDate);
      const registroAula = activeTurma
        ? buscarPresencaNaAula(aluno.id, selectedDate, activeTurma, presencas)
        : undefined;

      const presenteNestaAula = Boolean(registroAula && isPresencaValidaRealizada(registroAula.status));
      const pendenteCheckinNestaAula = Boolean(registroAula && isPresencaPendente(registroAula.status));
      const jaTemRegistroNestaAula = Boolean(registroAula);

      return {
        aluno,
        resumoSemana,
        registroAula,
        presenteNestaAula,
        pendenteCheckinNestaAula,
        jaTemRegistroNestaAula,
      };
    });
  }, [alunosAtivos, presencas, selectedDate, activeTurma]);

  // Indicadores do topo da chamada
  const indicadores = useMemo(() => {
    const totalAtivos = linhasChamada.length;
    const presentes = linhasChamada.filter((l) => l.presenteNestaAula).length;
    const pendentesRegistro = linhasChamada.filter((l) => !l.presenteNestaAula).length;
    const checkinsMobilePendentes = linhasChamada.filter((l) => l.pendenteCheckinNestaAula).length;
    const excedentesCount = linhasChamada.filter((l) => l.resumoSemana.excedeu).length;

    return {
      totalAtivos,
      presentes,
      pendentesRegistro,
      checkinsMobilePendentes,
      excedentesCount,
    };
  }, [linhasChamada]);

  // Linhas filtradas por busca e filtro de situação
  const linhasFiltradas = useMemo(() => {
    const termo = searchAluno.trim().toLowerCase();
    const filtradas = linhasChamada.filter((item) => {
      if (termo && !(item.aluno.nome || "").toLowerCase().includes(termo)) {
        return false;
      }
      if (filtroChamada === "PENDENTES") {
        return !item.jaTemRegistroNestaAula || item.pendenteCheckinNestaAula;
      }
      if (filtroChamada === "PRESENTES") {
        return item.presenteNestaAula;
      }
      if (filtroChamada === "EXCEDENTES") {
        return item.resumoSemana.excedeu;
      }
      return true;
    });
    return ordenarPorNomeAluno(filtradas, (item: { aluno: Aluno }) => item.aluno.nome, ordemGrade);
  }, [linhasChamada, searchAluno, filtroChamada, ordemGrade]);

  // Registro rápido de presença com proteção contra duplicidade e alerta não-bloqueante de excedente
  const handleMarcarPresenca = async (
    aluno: Aluno,
    status: "Presente" | "Faltou" | "Justificado"
  ) => {
    if (!activeTurma || savingStudentId) return;
    if (activeRole === "ALUNO") return;

    const resumoAntes = calcularFrequenciaSemanalAluno(aluno, presencas, selectedDate);
    const jaTem = buscarPresencaNaAula(aluno.id, selectedDate, activeTurma, presencas);

    if (jaTem && !isPresencaPendente(jaTem.status)) {
      setAlertaFeedback({
        tipo: "warning",
        titulo: "Registro já existente",
        mensagem: `${aluno.nome} já possui situação "${jaTem.status}" registrada nesta aula. Para alterar ou auditar, utilize a tela de Homologação de Presenças.`,
      });
      return;
    }

    setSavingStudentId(aluno.id);
    setAlertaFeedback(null);

    try {
      const resultado = await onRegistrarPresencaAula({
        aluno,
        turma: activeTurma,
        data: selectedDate,
        status,
      });

      if (resultado?.alreadyExists) {
        setAlertaFeedback({
          tipo: "warning",
          titulo: "Presença já registrada",
          mensagem: resultado.message || `Já existe registro para ${aluno.nome} nesta aula.`,
        });
        return;
      }

      if (
        status === "Presente" &&
        resumoAntes.contratadas !== null &&
        resumoAntes.realizadas + 1 > resumoAntes.contratadas
      ) {
        const novoTotal = resumoAntes.realizadas + 1;
        const excedenteQtd = novoTotal - resumoAntes.contratadas;
        setAlertaFeedback({
          tipo: "warning",
          titulo: "Alerta de frequência excedente",
          mensagem: `${aluno.nome} atingiu ${novoTotal} de ${resumoAntes.contratadas} aulas contratadas na semana (excedente de ${excedenteQtd}). A presença foi registrada conforme decisão da administração.`,
        });
      } else {
        setAlertaFeedback({
          tipo: "success",
          titulo: "Presença gravada",
          mensagem: `${aluno.nome} registrado(a) como "${status}" em ${extrairModalidadeLimpa(activeTurma)} (${formatarDataBR(selectedDate)}).`,
        });
      }
    } catch (err: any) {
      setAlertaFeedback({
        tipo: "error",
        titulo: "Erro ao gravar presença",
        mensagem: err?.message || "Não foi possível salvar no Firestore. Tente novamente.",
      });
    } finally {
      setSavingStudentId(null);
    }
  };

  // Aprovar check-in pendente do aluno diretamente pela chamada usando a transação auditada APROVACAO_DIRETA
  const handleAprovarCheckinNaChamada = async (aluno: Aluno, presenca: Presenca) => {
    if (savingStudentId || activeRole === "ALUNO") return;
    const resumoAntes = calcularFrequenciaSemanalAluno(aluno, presencas, selectedDate);

    setSavingStudentId(aluno.id);
    setAlertaFeedback(null);

    try {
      await onDecideCheckin(presenca.id, "APPROVED");

      if (
        resumoAntes.contratadas !== null &&
        resumoAntes.realizadas + 1 > resumoAntes.contratadas
      ) {
        const novoTotal = resumoAntes.realizadas + 1;
        const excedenteQtd = novoTotal - resumoAntes.contratadas;
        setAlertaFeedback({
          tipo: "warning",
          titulo: "Check-in aprovado (Excedente semanal)",
          mensagem: `${aluno.nome} teve o check-in aprovado e passou a ${novoTotal} de ${resumoAntes.contratadas} aulas na semana (excedente de ${excedenteQtd}). Histórico de aprovação direta registrado.`,
        });
      } else {
        setAlertaFeedback({
          tipo: "success",
          titulo: "Check-in aprovado",
          mensagem: `Check-in de ${aluno.nome} homologado com histórico de auditoria.`,
        });
      }
    } catch (err: any) {
      setAlertaFeedback({
        tipo: "error",
        titulo: "Falha ao aprovar check-in",
        mensagem: err?.message || "Erro ao atualizar no Firestore.",
      });
    } finally {
      setSavingStudentId(null);
    }
  };

  return (
    <div className="space-y-4 animate-fadeIn text-left" id="aulas-grade-chamada-view">
      {/* Banner superior com contexto da semana e seletor de data */}
      <div className="bg-zinc-950 border border-zinc-900 rounded-2xl p-4 sm:p-5 flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div className="space-y-1">
          <div className="flex flex-wrap items-center gap-2">
            <Calendar className="w-4 h-4 text-amber-500 shrink-0" />
            <h2 className="text-base sm:text-lg font-black text-white tracking-tight">
              {isInstrutor ? "Minhas Turmas de Hoje & Chamada" : "Grade de Aulas da Academia"}
            </h2>
          </div>
          <p className="text-xs text-zinc-400">
            {isInstrutor
              ? "Suas turmas programadas para hoje com chamada rápida e aprovação de check-ins"
              : "Aulas mistas · Todos os níveis · Participação conforme plano semanal do aluno"}
          </p>
          <p className="text-[11px] font-mono text-zinc-500 tabular-nums">
            {isInstrutor
              ? `Hoje (Brasília): ${diaDaDataSelecionada.completo}, ${formatarDataBR(hojeSaoPaulo)}`
              : `Semana ativa (Brasília): ${formatarDataBR(intervaloSemana.inicioSemana)} a ${formatarDataBR(intervaloSemana.fimSemana)}`}
          </p>
        </div>

        {!isInstrutor ? (
          <div className="flex flex-wrap items-center gap-2 shrink-0">
            <div className="flex items-center gap-2 bg-zinc-900 border border-zinc-800 rounded-xl px-3 py-1.5">
              <label htmlFor="grade-data-input" className="text-[11px] font-mono text-zinc-400">
                Data:
              </label>
              <input
                id="grade-data-input"
                type="date"
                value={selectedDate}
                onChange={(e) => handleChangeDate(e.target.value)}
                className="bg-transparent text-xs font-mono font-bold text-white focus:outline-none"
              />
            </div>
            {!isDataHoje && (
              <button
                type="button"
                onClick={() => handleChangeDate(hojeSaoPaulo)}
                className="px-3 py-2 rounded-xl bg-zinc-900 hover:bg-zinc-800 border border-zinc-800 text-xs font-semibold text-amber-400 transition-colors whitespace-nowrap"
              >
                Voltar para hoje
              </button>
            )}
          </div>
        ) : (
          <div className="px-3 py-2 rounded-xl bg-amber-950/30 border border-amber-800/50 text-xs font-mono font-bold text-amber-300 shrink-0">
            Hoje · {formatarDataBR(hojeSaoPaulo)}
          </div>
        )}
      </div>

      {/* Aviso caso a data selecionada no calendário seja domingo */}
      {diaDaDataSelecionada.curto === "Domingo" && (
        <div className="p-3 bg-amber-950/30 border border-amber-800/50 rounded-xl flex items-center gap-2.5 text-xs text-amber-300">
          <AlertTriangle className="w-4 h-4 text-amber-400 shrink-0" />
          <span>
            {isInstrutor
              ? `Hoje (${formatarDataBR(selectedDate)}) é domingo. Você não possui turmas regulares programadas para hoje.`
              : `A data selecionada (${formatarDataBR(selectedDate)}) é domingo. A grade abaixo exibe as aulas de ${selectedDay}; selecione outro dia ou altere a data para registrar chamada.`}
          </span>
        </div>
      )}

      {/* Layout responsivo 2 colunas no desktop (Grade à esquerda, Chamada à direita) */}
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-4 items-start">
        {/* COLUNA ESQUERDA: GRADE DE AULAS SEMANAL (Seg a Sáb para Admin) ou TURMAS DE HOJE (Instrutor) */}
        <section className="xl:col-span-5 bg-zinc-950 border border-zinc-900 rounded-2xl p-4 space-y-4">
          {!isInstrutor && (
            <div className="grid grid-cols-6 gap-1 p-1 bg-zinc-900/90 border border-zinc-800 rounded-xl">
              {DIAS_GRADE_ORDENADOS.map((dia) => {
                const ativo = selectedDay === dia.key;
                const qtdAulasDia = turmas.filter(
                  (t) => Array.isArray(t.diasSemana) && t.diasSemana.includes(dia.key)
                ).length;

                return (
                  <button
                    key={dia.key}
                    type="button"
                    onClick={() => handleSelectDay(dia.key)}
                    className={`py-2 px-1 rounded-lg text-xs font-bold transition-colors flex flex-col items-center justify-center leading-tight cursor-pointer ${
                      ativo
                        ? "bg-red-800 text-white shadow-sm"
                        : "text-zinc-400 hover:text-white hover:bg-zinc-800/60"
                    }`}
                  >
                    <span>{dia.abreviacao}</span>
                    <span
                      className={`text-[10px] font-mono tabular-nums mt-0.5 ${
                        ativo ? "text-amber-300" : "text-zinc-500"
                      }`}
                    >
                      {qtdAulasDia}
                    </span>
                  </button>
                );
              })}
            </div>
          )}

          <div className="flex items-center justify-between text-xs border-b border-zinc-900 pb-2">
            <span className="font-bold text-white">
              {isInstrutor
                ? `Suas Turmas de Hoje (${diaDaDataSelecionada.completo})`
                : DIAS_GRADE_ORDENADOS.find((d) => d.key === selectedDay)?.completo}
            </span>
            <span className="font-mono text-[11px] text-zinc-400 tabular-nums">
              {aulasDoDia.length} {aulasDoDia.length === 1 ? "aula" : "aulas"}
            </span>
          </div>

          {/* Lista de Aulas do Dia */}
          <div className="space-y-2.5">
            {aulasDoDia.length === 0 ? (
              <div className="py-10 px-4 text-center bg-zinc-900/40 border border-zinc-900 rounded-xl space-y-1.5">
                <Clock className="w-6 h-6 text-zinc-600 mx-auto" />
                <p className="text-xs font-semibold text-zinc-300">
                  {isInstrutor
                    ? "Você não possui turmas programadas para hoje"
                    : `Nenhuma aula cadastrada para ${selectedDay}`}
                </p>
                <p className="text-[11px] text-zinc-500">
                  {isInstrutor
                    ? "Quando houver aulas vinculadas ao seu perfil para o dia de hoje, elas aparecerão aqui automaticamente."
                    : "As aulas exibidas aqui utilizam exclusivamente os horários oficiais cadastrados no sistema."}
                </p>
              </div>
            ) : (
              aulasDoDia.map((turma) => {
                const horarioInfo = extrairInicioFimHorario(turma.horario);
                const modalidadeNome = extrairModalidadeLimpa(turma);
                const isSelected = activeTurma?.id === turma.id;
                const isIndisponivel = turma.capacidade !== undefined && turma.capacidade <= 0;
                const emAndamentoAgora =
                  !isIndisponivel &&
                  isDataHoje &&
                  horarioInfo.valido &&
                  minutosAgora >= horarioInfo.inicioMin &&
                  minutosAgora <= horarioInfo.fimMin;

                const presentesNaTurmaHoje = presencas.filter(
                  (p) =>
                    p.data === selectedDate &&
                    isPresencaValidaRealizada(p.status) &&
                    (p.turmaId === turma.id ||
                      (!p.turmaId && p.horario === turma.horario))
                ).length;

                return (
                  <button
                    key={turma.id}
                    type="button"
                    onClick={() => handleSelectAulaParaChamada(turma)}
                    className={`w-full text-left p-3.5 rounded-xl border transition-all flex items-center justify-between gap-3 cursor-pointer ${
                      isSelected
                        ? "bg-red-950/25 border-red-600/80 ring-1 ring-amber-500/40"
                        : "bg-zinc-900/40 border-zinc-800/80 hover:border-zinc-700 hover:bg-zinc-900/70"
                    }`}
                  >
                    <div className="flex items-center gap-3 min-w-0">
                      {/* Horário início e término */}
                      <div className="w-16 shrink-0 text-center pr-2 border-r border-zinc-800 font-mono tabular-nums">
                        <span className="block text-sm font-bold text-white leading-tight">
                          {horarioInfo.inicio}
                        </span>
                        <span className="block text-[10px] text-zinc-400">
                          {horarioInfo.fim ? `às ${horarioInfo.fim}` : "Horário"}
                        </span>
                      </div>

                      <ModalidadeIcon modalidade={modalidadeNome} />

                      <div className="min-w-0 space-y-0.5">
                        <h3 className="text-sm font-bold text-white truncate">
                          {modalidadeNome}
                        </h3>
                        <p className="text-[11px] text-zinc-400 truncate">
                          Aula mista · Todos os níveis
                          {turma.instrutorNome ? ` · ${turma.instrutorNome}` : ""}
                        </p>
                        <div className="flex flex-wrap items-center gap-2 text-[10px] font-mono pt-0.5">
                          {isIndisponivel ? (
                            <span className="text-red-400 font-semibold">Indisponível</span>
                          ) : emAndamentoAgora ? (
                            <span className="text-amber-400 font-bold">Em andamento agora</span>
                          ) : (
                            <span className="text-emerald-400 font-semibold">Aula ativa</span>
                          )}
                          <span className="text-zinc-600">·</span>
                          <span className="text-zinc-400 tabular-nums">
                            {presentesNaTurmaHoje} presente(s)
                          </span>
                        </div>
                      </div>
                    </div>

                    <div className="shrink-0 flex items-center gap-1.5">
                      <span
                        className={`text-[11px] font-bold px-2.5 py-1.5 rounded-lg whitespace-nowrap ${
                          isSelected
                            ? "bg-red-700 text-white"
                            : "bg-zinc-900 text-zinc-300 border border-zinc-800"
                        }`}
                      >
                        {isSelected ? "Selecionada" : "Chamada"}
                      </span>
                      <ChevronRight className="w-4 h-4 text-zinc-500 hidden sm:block" />
                    </div>
                  </button>
                );
              })
            )}
          </div>
        </section>

        {/* COLUNA DIREITA: CHAMADA DE PRESENÇA INTELIGENTE */}
        <section
          ref={chamadaSectionRef}
          className="xl:col-span-7 bg-zinc-950 border border-zinc-900 rounded-2xl p-4 sm:p-5 space-y-4"
        >
          {!activeTurma ? (
            <div className="py-16 text-center space-y-2">
              <ClipboardCheck className="w-8 h-8 text-zinc-600 mx-auto" />
              <h3 className="text-sm font-bold text-white">Selecione uma aula na grade</h3>
              <p className="text-xs text-zinc-400 max-w-md mx-auto">
                Escolha um dia da semana e uma aula cadastrada para visualizar os indicadores semanais e realizar a chamada.
              </p>
            </div>
          ) : (
            <>
              {/* Cabeçalho destacado da aula selecionada */}
              <div className="rounded-2xl bg-gradient-to-r from-red-950/60 via-zinc-900 to-zinc-950 border border-red-800/70 p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div className="flex items-center gap-3.5">
                  <ModalidadeIcon modalidade={extrairModalidadeLimpa(activeTurma)} />
                  <div className="space-y-0.5">
                    <div className="flex flex-wrap items-center gap-2">
                      <h3 className="text-base sm:text-lg font-black text-white">
                        {extrairModalidadeLimpa(activeTurma)}
                      </h3>
                      <span className="text-[11px] font-semibold text-amber-400">
                        · Aula mista · Todos os níveis
                      </span>
                    </div>
                    <p className="text-xs text-zinc-300 font-mono tabular-nums">
                      {diaDaDataSelecionada.completo}, {formatarDataBR(selectedDate)} ·{" "}
                      {(() => {
                        const h = extrairInicioFimHorario(activeTurma.horario);
                        return h.fim ? `${h.inicio} às ${h.fim}` : activeTurma.horario;
                      })()}
                    </p>
                  </div>
                </div>

                <div className="flex items-center gap-2 shrink-0">
                  <button
                    type="button"
                    onClick={() => setChamadaIniciada(true)}
                    className={`px-3.5 py-2 rounded-xl text-xs font-bold flex items-center gap-1.5 transition-colors whitespace-nowrap cursor-pointer ${
                      chamadaIniciada
                        ? "bg-emerald-950/80 text-emerald-300 border border-emerald-700/70"
                        : "bg-red-700 hover:bg-red-600 text-white"
                    }`}
                  >
                    <UserCheck className="w-4 h-4" />
                    <span>{chamadaIniciada ? "Chamada ativa" : "Iniciar Chamada"}</span>
                  </button>
                </div>
              </div>

              {/* 3 Indicadores do Topo */}
              <div className="grid grid-cols-3 gap-2.5">
                <div className="bg-zinc-900/70 border border-zinc-800 rounded-xl p-3 text-center">
                  <span className="block text-xl sm:text-2xl font-black text-emerald-400 font-mono tabular-nums">
                    {indicadores.totalAtivos}
                  </span>
                  <span className="block text-[11px] text-zinc-300 font-medium mt-0.5">
                    Alunos ativos
                  </span>
                </div>

                <div className="bg-zinc-900/70 border border-zinc-800 rounded-xl p-3 text-center">
                  <span className="block text-xl sm:text-2xl font-black text-sky-400 font-mono tabular-nums">
                    {indicadores.presentes}
                  </span>
                  <span className="block text-[11px] text-zinc-300 font-medium mt-0.5">
                    Presentes na aula
                  </span>
                </div>

                <div className="bg-zinc-900/70 border border-zinc-800 rounded-xl p-3 text-center">
                  <span className="block text-xl sm:text-2xl font-black text-amber-400 font-mono tabular-nums">
                    {indicadores.pendentesRegistro}
                  </span>
                  <span className="block text-[11px] text-zinc-300 font-medium mt-0.5">
                    Pendentes de registro
                  </span>
                </div>
              </div>

              {/* Aviso de check-ins pelo celular aguardando aprovação (com aprovação em lote na aula) */}
              {indicadores.checkinsMobilePendentes > 0 && (
                <div className="p-3 rounded-xl bg-amber-950/25 border border-amber-800/50 flex flex-col sm:flex-row sm:items-center justify-between gap-2.5 text-xs">
                  <div className="flex items-center gap-2 text-amber-300">
                    <ShieldAlert className="w-4 h-4 text-amber-400 shrink-0" />
                    <span>
                      Há <strong className="font-mono">{indicadores.checkinsMobilePendentes}</strong>{" "}
                      check-in(s) pendente(s) nesta aula.
                    </span>
                  </div>
                  <div className="flex flex-wrap items-center gap-2">
                    {onDecideCheckinBatch && (
                      <button
                        type="button"
                        disabled={approvingBatchAula}
                        onClick={async () => {
                          const pendentesIds = linhasChamada
                            .filter((l) => l.pendenteCheckinNestaAula && l.registroAula)
                            .map((l) => l.registroAula!.id);
                          if (pendentesIds.length === 0) return;
                          setApprovingBatchAula(true);
                          try {
                            const qtd = await onDecideCheckinBatch(pendentesIds, "APPROVED");
                            setAlertaFeedback({
                              tipo: "success",
                              titulo: "Aprovação em lote concluída",
                              mensagem: `${qtd} check-in(s) pendente(s) desta aula aprovado(s) de uma só vez.`,
                            });
                          } catch (err: any) {
                            setAlertaFeedback({
                              tipo: "error",
                              titulo: "Erro na aprovação em lote",
                              mensagem: err?.message || "Falha ao aprovar em lote no Firestore.",
                            });
                          } finally {
                            setApprovingBatchAula(false);
                          }
                        }}
                        className="min-h-[38px] px-3 py-1.5 rounded-xl bg-emerald-700 hover:bg-emerald-600 disabled:opacity-50 text-white text-xs font-black uppercase cursor-pointer"
                      >
                        {approvingBatchAula
                          ? "Aprovando..."
                          : `Aprovar todos (${indicadores.checkinsMobilePendentes})`}
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={() => onIrParaHomologacao("PENDING")}
                      className="text-[11px] font-bold text-amber-400 hover:text-amber-300 underline whitespace-nowrap cursor-pointer"
                    >
                      Abrir Homologação
                    </button>
                  </div>
                </div>
              )}

              {/* Alternador Chamada Rápida (Lote) vs Individual */}
              {onSalvarChamadaEmLote && (
                <div className="grid grid-cols-2 gap-2 p-1 bg-zinc-900 border border-zinc-800 rounded-xl">
                  <button
                    type="button"
                    onClick={() => setModoChamadaGrade("RAPIDA")}
                    className={`min-h-[42px] px-3 py-2 rounded-lg text-xs font-black uppercase tracking-wide cursor-pointer transition-colors ${
                      modoChamadaGrade === "RAPIDA"
                        ? "bg-amber-600 text-black"
                        : "text-zinc-300 hover:text-white"
                    }`}
                  >
                    Chamada Rápida (Lote)
                  </button>
                  <button
                    type="button"
                    onClick={() => setModoChamadaGrade("INDIVIDUAL")}
                    className={`min-h-[42px] px-3 py-2 rounded-lg text-xs font-black uppercase tracking-wide cursor-pointer transition-colors ${
                      modoChamadaGrade === "INDIVIDUAL"
                        ? "bg-red-800 text-white"
                        : "text-zinc-300 hover:text-white"
                    }`}
                  >
                    Chamada Individual
                  </button>
                </div>
              )}

              {onSalvarChamadaEmLote && modoChamadaGrade === "RAPIDA" ? (
                <ChamadaRapida
                  alunos={alunos}
                  turmas={turmas}
                  presencas={presencas}
                  activeRole={activeRole}
                  selectedTurmaId={activeTurma.id}
                  selectedDate={selectedDate}
                  onChangeTurmaId={(id) => setSelectedTurmaId(id)}
                  onChangeDate={(d) => handleChangeDate(d)}
                  onSalvarChamadaEmLote={onSalvarChamadaEmLote}
                  onAbrirFichaAluno={onAbrirFichaAluno}
                  compactHeader
                />
              ) : (
                <>

              {/* Feedback de gravação / Alerta de excedente */}
              {alertaFeedback && (
                <div
                  className={`p-3 rounded-xl border flex items-start justify-between gap-3 text-xs ${
                    alertaFeedback.tipo === "success"
                      ? "bg-emerald-950/40 border-emerald-700/70 text-emerald-200"
                      : alertaFeedback.tipo === "warning"
                      ? "bg-amber-950/40 border-amber-700/80 text-amber-200"
                      : "bg-red-950/50 border-red-700/80 text-red-200"
                  }`}
                >
                  <div className="flex items-start gap-2">
                    {alertaFeedback.tipo === "success" ? (
                      <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0 mt-0.5" />
                    ) : (
                      <AlertTriangle className="w-4 h-4 text-amber-400 shrink-0 mt-0.5" />
                    )}
                    <div>
                      <p className="font-bold">{alertaFeedback.titulo}</p>
                      <p className="text-[11px] opacity-90">{alertaFeedback.mensagem}</p>
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => setAlertaFeedback(null)}
                    className="text-zinc-400 hover:text-white p-0.5"
                    aria-label="Fechar aviso"
                  >
                    <X className="w-4 h-4" />
                  </button>
                </div>
              )}

              {/* Busca e Filtros da Chamada */}
              <div className="flex flex-col sm:flex-row gap-2.5 items-stretch sm:items-center justify-between">
                <div className="relative flex-1">
                  <Search className="w-4 h-4 text-zinc-500 absolute left-3 top-1/2 -translate-y-1/2" />
                  <input
                    type="text"
                    value={searchAluno}
                    onChange={(e) => setSearchAluno(e.target.value)}
                    placeholder="Buscar aluno ativo..."
                    className="w-full bg-zinc-900 border border-zinc-800 rounded-xl pl-9 pr-3 py-2 text-xs text-white placeholder-zinc-500 focus:outline-none focus:border-amber-500"
                  />
                </div>

                <div className="flex items-center gap-2 overflow-x-auto">
                  <div className="flex items-center gap-1 p-1 bg-zinc-900 border border-zinc-800 rounded-xl text-[11px] font-semibold overflow-x-auto">
                    {(
                      [
                        { id: "TODOS", label: "Todos" },
                        { id: "PENDENTES", label: "Pendentes" },
                        { id: "PRESENTES", label: "Presentes" },
                        { id: "EXCEDENTES", label: `Excedentes (${indicadores.excedentesCount})` },
                      ] as const
                    ).map((f) => (
                      <button
                        key={f.id}
                        type="button"
                        onClick={() => setFiltroChamada(f.id)}
                        className={`px-2.5 py-1 rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                          filtroChamada === f.id
                            ? "bg-red-800 text-white"
                            : "text-zinc-400 hover:text-white"
                        }`}
                      >
                        {f.label}
                      </button>
                    ))}
                  </div>
                  <div className="flex items-center gap-1 bg-zinc-900 border border-zinc-800 rounded-xl p-1 text-[11px] font-semibold shrink-0">
                    <span className="text-zinc-400 px-1 font-mono text-[10px]">Ordem:</span>
                    <button
                      type="button"
                      onClick={() => setOrdemGrade("AZ")}
                      className={`px-2 py-1 rounded-lg transition-colors cursor-pointer ${ordemGrade === "AZ" ? "bg-red-800 text-white" : "text-zinc-400 hover:text-white"}`}
                    >
                      A–Z
                    </button>
                    <button
                      type="button"
                      onClick={() => setOrdemGrade("ZA")}
                      className={`px-2 py-1 rounded-lg transition-colors cursor-pointer ${ordemGrade === "ZA" ? "bg-red-800 text-white" : "text-zinc-400 hover:text-white"}`}
                    >
                      Z–A
                    </button>
                  </div>
                </div>
              </div>

              {/* Lista de Alunos da Chamada: Tabela limpa em md+ e Cards empilhados em mobile (zero scroll horizontal) */}
              {linhasFiltradas.length === 0 ? (
                <div className="py-10 text-center bg-zinc-900/30 border border-zinc-900 rounded-xl text-xs text-zinc-400 space-y-1">
                  <Users className="w-6 h-6 text-zinc-600 mx-auto" />
                  <p>Nenhum aluno encontrado com o filtro atual.</p>
                </div>
              ) : (
                <>
                  {/* Visão Tabela para Computador e Tablet (md+) */}
                  <div className="hidden md:block border border-zinc-900 rounded-xl overflow-hidden">
                    <table className="w-full text-left border-collapse text-xs">
                      <thead>
                        <tr className="bg-zinc-900/90 border-b border-zinc-800 text-zinc-400 text-[11px] font-semibold">
                          <th className="py-2.5 px-3">Aluno</th>
                          <th className="py-2.5 px-3">Plano</th>
                          <th className="py-2.5 px-3">Frequência na semana</th>
                          <th className="py-2.5 px-3 text-right">Situação / Registrar</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-zinc-900">
                        {linhasFiltradas.map(
                          ({
                            aluno,
                            resumoSemana,
                            registroAula,
                            presenteNestaAula,
                            pendenteCheckinNestaAula,
                          }) => {
                            const isSaving = savingStudentId === aluno.id;
                            const limiteAtingidoSemPlano =
                              resumoSemana.contratadas !== null &&
                              resumoSemana.realizadas >= resumoSemana.contratadas &&
                              !presenteNestaAula;

                            return (
                              <tr
                                key={aluno.id}
                                className="hover:bg-zinc-900/40 transition-colors"
                              >
                                <td className="py-2.5 px-3">
                                  <div className="flex items-center gap-2.5">
                                    <div className="w-8 h-8 rounded-full bg-zinc-900 border border-zinc-700 flex items-center justify-center text-[11px] font-bold text-amber-400 shrink-0 font-mono">
                                      {obterIniciais(aluno.nome)}
                                    </div>
                                    <div className="min-w-0">
                                      {onAbrirFichaAluno ? (
                                        <button
                                          type="button"
                                          onClick={() => onAbrirFichaAluno(aluno)}
                                          title="Abrir Ficha 360 do aluno"
                                          className="font-semibold text-white hover:text-amber-400 hover:underline truncate max-w-[180px] block text-left cursor-pointer"
                                        >
                                          {aluno.nome}
                                        </button>
                                      ) : (
                                        <p className="font-semibold text-white truncate max-w-[180px]">
                                          {aluno.nome}
                                        </p>
                                      )}
                                      {resumoSemana.excedeu && (
                                        <span className="text-[10px] font-semibold text-amber-400 flex items-center gap-1">
                                          <AlertTriangle className="w-3 h-3" />
                                          Excedente (+{resumoSemana.excedentes})
                                        </span>
                                      )}
                                    </div>
                                  </div>
                                </td>

                                <td className="py-2.5 px-3 font-mono text-[11px] tabular-nums">
                                  {resumoSemana.plano.definido ? (
                                    <span className="text-zinc-200">{resumoSemana.plano.label}</span>
                                  ) : (
                                    <span className="text-zinc-500 italic">Plano não definido</span>
                                  )}
                                </td>

                                <td className="py-2.5 px-3 font-mono text-[11px] tabular-nums">
                                  {resumoSemana.contratadas !== null ? (
                                    <div className="space-y-0.5">
                                      <div className="flex items-center gap-1.5">
                                        <span
                                          className={`font-bold ${
                                            resumoSemana.excedeu
                                              ? "text-red-400"
                                              : resumoSemana.restantes === 0
                                              ? "text-amber-400"
                                              : "text-emerald-400"
                                          }`}
                                        >
                                          {resumoSemana.realizadas} de {resumoSemana.contratadas}
                                        </span>
                                        <span className="text-zinc-500">·</span>
                                        {resumoSemana.excedeu ? (
                                          <span className="text-red-400">
                                            +{resumoSemana.excedentes} além do plano
                                          </span>
                                        ) : (
                                          <span className="text-zinc-400">
                                            {resumoSemana.restantes} restante(s)
                                          </span>
                                        )}
                                      </div>
                                      {resumoSemana.pendentesNaSemana > 0 && (
                                        <span className="block text-[10px] text-amber-400/90">
                                          +{resumoSemana.pendentesNaSemana} solicitação pendente
                                        </span>
                                      )}
                                    </div>
                                  ) : (
                                    <div className="space-y-0.5">
                                      <span className="text-zinc-300 font-bold">
                                        {resumoSemana.realizadas} na semana
                                      </span>
                                      {resumoSemana.pendentesNaSemana > 0 && (
                                        <span className="block text-[10px] text-amber-400/90">
                                          +{resumoSemana.pendentesNaSemana} pendente
                                        </span>
                                      )}
                                    </div>
                                  )}
                                </td>

                                <td className="py-2.5 px-3 text-right">
                                  {registroAula ? (
                                    pendenteCheckinNestaAula ? (
                                      <div className="inline-flex items-center gap-1.5 justify-end">
                                        <span className="text-[10px] font-mono text-amber-400 mr-1">
                                          Pendente
                                        </span>
                                        <button
                                          type="button"
                                          disabled={isSaving}
                                          onClick={() => handleAprovarCheckinNaChamada(aluno, registroAula)}
                                          className="px-2.5 py-1.5 rounded-lg bg-emerald-700 hover:bg-emerald-600 text-white text-[11px] font-bold flex items-center gap-1 cursor-pointer disabled:opacity-50 whitespace-nowrap"
                                        >
                                          <Check className="w-3.5 h-3.5" />
                                          <span>{isSaving ? "Salvando..." : "Aprovar"}</span>
                                        </button>
                                        <button
                                          type="button"
                                          onClick={() => onIrParaHomologacao("PENDING")}
                                          className="p-1.5 rounded-lg bg-zinc-900 hover:bg-zinc-800 border border-zinc-800 text-zinc-300"
                                          title="Abrir na Homologação de Presenças"
                                        >
                                          <FileEdit className="w-3.5 h-3.5" />
                                        </button>
                                      </div>
                                    ) : (
                                      <div className="inline-flex items-center gap-1.5 justify-end">
                                        <span
                                          className={`px-2.5 py-1 rounded-lg text-[11px] font-bold border inline-flex items-center gap-1 whitespace-nowrap ${
                                            presenteNestaAula
                                              ? "bg-emerald-950/60 text-emerald-300 border-emerald-700/70"
                                              : registroAula.status === "Justificado"
                                              ? "bg-amber-950/50 text-amber-300 border-amber-800/70"
                                              : "bg-red-950/50 text-red-300 border-red-800/70"
                                          }`}
                                        >
                                          {presenteNestaAula ? (
                                            <Check className="w-3.5 h-3.5" />
                                          ) : (
                                            <Ban className="w-3 h-3" />
                                          )}
                                          <span>
                                            {registroAula.status === "APPROVED"
                                              ? "Aprovada"
                                              : registroAula.status}
                                          </span>
                                        </span>
                                        <button
                                          type="button"
                                          onClick={() =>
                                            onIrParaHomologacao(
                                              presenteNestaAula ? "APPROVED" : "REJECTED"
                                            )
                                          }
                                          className="p-1.5 rounded-lg bg-zinc-900 hover:bg-zinc-800 border border-zinc-800 text-zinc-400 hover:text-white"
                                          title="Editar ou ver histórico na Homologação"
                                        >
                                          <FileEdit className="w-3.5 h-3.5" />
                                        </button>
                                      </div>
                                    )
                                  ) : (
                                    <div className="inline-flex items-center gap-1.5 justify-end">
                                      <button
                                        type="button"
                                        disabled={isSaving}
                                        onClick={() => handleMarcarPresenca(aluno, "Presente")}
                                        title={
                                          limiteAtingidoSemPlano
                                            ? "Atenção: limite semanal do aluno atingido. O registro gerará presença excedente."
                                            : "Registrar presença nesta aula"
                                        }
                                        className={`px-2.5 py-1.5 rounded-lg text-[11px] font-bold flex items-center gap-1 cursor-pointer disabled:opacity-50 whitespace-nowrap transition-colors ${
                                          limiteAtingidoSemPlano
                                            ? "bg-amber-700 hover:bg-amber-600 text-white"
                                            : "bg-emerald-700 hover:bg-emerald-600 text-white"
                                        }`}
                                      >
                                        <Check className="w-3.5 h-3.5" />
                                        <span>
                                          {isSaving
                                            ? "Gravando..."
                                            : limiteAtingidoSemPlano
                                            ? "Presente (Excedente)"
                                            : "Presente"}
                                        </span>
                                      </button>
                                      <button
                                        type="button"
                                        disabled={isSaving}
                                        onClick={() => handleMarcarPresenca(aluno, "Faltou")}
                                        className="px-2 py-1.5 rounded-lg bg-zinc-900 hover:bg-red-950/60 border border-zinc-800 hover:border-red-800 text-zinc-300 hover:text-red-300 text-[11px] font-semibold cursor-pointer disabled:opacity-50"
                                      >
                                        Falta
                                      </button>
                                      <button
                                        type="button"
                                        disabled={isSaving}
                                        onClick={() => handleMarcarPresenca(aluno, "Justificado")}
                                        className="px-2 py-1.5 rounded-lg bg-zinc-900 hover:bg-amber-950/50 border border-zinc-800 hover:border-amber-800 text-zinc-300 hover:text-amber-300 text-[11px] font-semibold cursor-pointer disabled:opacity-50"
                                      >
                                        Justif.
                                      </button>
                                    </div>
                                  )}
                                </td>
                              </tr>
                            );
                          }
                        )}
                      </tbody>
                    </table>
                  </div>

                  {/* Visão Cards Empilhados para Celular (< md) — Zero rolagem horizontal */}
                  <div className="md:hidden space-y-2.5">
                    {linhasFiltradas.map(
                      ({
                        aluno,
                        resumoSemana,
                        registroAula,
                        presenteNestaAula,
                        pendenteCheckinNestaAula,
                      }) => {
                        const isSaving = savingStudentId === aluno.id;
                        const limiteAtingidoSemPlano =
                          resumoSemana.contratadas !== null &&
                          resumoSemana.realizadas >= resumoSemana.contratadas &&
                          !presenteNestaAula;

                        return (
                          <div
                            key={aluno.id}
                            className="bg-zinc-900/50 border border-zinc-800 rounded-xl p-3 space-y-2.5"
                          >
                            <div className="flex items-start justify-between gap-2">
                              <div className="flex items-center gap-2.5 min-w-0">
                                <div className="w-8 h-8 rounded-full bg-zinc-950 border border-zinc-700 flex items-center justify-center text-[11px] font-bold text-amber-400 shrink-0 font-mono">
                                  {obterIniciais(aluno.nome)}
                                </div>
                                <div className="min-w-0">
                                  {onAbrirFichaAluno ? (
                                    <button
                                      type="button"
                                      onClick={() => onAbrirFichaAluno(aluno)}
                                      title="Abrir Ficha 360 do aluno"
                                      className="text-xs font-bold text-white hover:text-amber-400 hover:underline truncate block text-left cursor-pointer"
                                    >
                                      {aluno.nome}
                                    </button>
                                  ) : (
                                    <p className="text-xs font-bold text-white truncate">
                                      {aluno.nome}
                                    </p>
                                  )}
                                  <p className="text-[11px] font-mono text-zinc-400">
                                    {resumoSemana.plano.label}
                                  </p>
                                </div>
                              </div>

                              <div className="text-right font-mono tabular-nums shrink-0">
                                {resumoSemana.contratadas !== null ? (
                                  <>
                                    <span
                                      className={`text-xs font-bold block ${
                                        resumoSemana.excedeu
                                          ? "text-red-400"
                                          : resumoSemana.restantes === 0
                                          ? "text-amber-400"
                                          : "text-emerald-400"
                                      }`}
                                    >
                                      {resumoSemana.realizadas} de {resumoSemana.contratadas}
                                    </span>
                                    <span className="text-[10px] text-zinc-400 block">
                                      {resumoSemana.excedeu
                                        ? `Excedente (+${resumoSemana.excedentes})`
                                        : `${resumoSemana.restantes} restante(s)`}
                                    </span>
                                  </>
                                ) : (
                                  <span className="text-[11px] text-zinc-300 font-bold">
                                    {resumoSemana.realizadas} na sem.
                                  </span>
                                )}
                              </div>
                            </div>

                            {resumoSemana.pendentesNaSemana > 0 && (
                              <p className="text-[10px] font-mono text-amber-400">
                                +{resumoSemana.pendentesNaSemana} solicitação pendente na semana
                              </p>
                            )}

                            {/* Ações Mobile */}
                            {registroAula ? (
                              pendenteCheckinNestaAula ? (
                                <div className="flex items-center gap-2 pt-1 border-t border-zinc-800/80">
                                  <span className="text-[11px] font-mono text-amber-400 flex-1">
                                    Check-in pendente
                                  </span>
                                  <button
                                    type="button"
                                    disabled={isSaving}
                                    onClick={() => handleAprovarCheckinNaChamada(aluno, registroAula)}
                                    className="px-3 py-2 rounded-lg bg-emerald-700 text-white text-xs font-bold flex items-center gap-1"
                                  >
                                    <Check className="w-3.5 h-3.5" />
                                    <span>{isSaving ? "Salvando..." : "Aprovar"}</span>
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() => onIrParaHomologacao("PENDING")}
                                    className="px-2.5 py-2 rounded-lg bg-zinc-950 border border-zinc-800 text-zinc-300 text-xs"
                                  >
                                    Homologar
                                  </button>
                                </div>
                              ) : (
                                <div className="flex items-center justify-between gap-2 pt-1 border-t border-zinc-800/80">
                                  <span
                                    className={`px-2.5 py-1 rounded-lg text-[11px] font-bold border inline-flex items-center gap-1 ${
                                      presenteNestaAula
                                        ? "bg-emerald-950/60 text-emerald-300 border-emerald-700/70"
                                        : registroAula.status === "Justificado"
                                        ? "bg-amber-950/50 text-amber-300 border-amber-800/70"
                                        : "bg-red-950/50 text-red-300 border-red-800/70"
                                    }`}
                                  >
                                    {presenteNestaAula ? (
                                      <Check className="w-3.5 h-3.5" />
                                    ) : (
                                      <Ban className="w-3 h-3" />
                                    )}
                                    <span>
                                      {registroAula.status === "APPROVED"
                                        ? "Aprovada"
                                        : registroAula.status}
                                    </span>
                                  </span>
                                  <button
                                    type="button"
                                    onClick={() =>
                                      onIrParaHomologacao(
                                        presenteNestaAula ? "APPROVED" : "REJECTED"
                                      )
                                    }
                                    className="px-2.5 py-1.5 rounded-lg bg-zinc-950 border border-zinc-800 text-zinc-300 text-[11px] font-semibold"
                                  >
                                    Ver na Homologação
                                  </button>
                                </div>
                              )
                            ) : (
                              <div className="grid grid-cols-3 gap-1.5 pt-1 border-t border-zinc-800/80">
                                <button
                                  type="button"
                                  disabled={isSaving}
                                  onClick={() => handleMarcarPresenca(aluno, "Presente")}
                                  className={`py-2 px-2 rounded-lg text-xs font-bold flex items-center justify-center gap-1 cursor-pointer disabled:opacity-50 ${
                                    limiteAtingidoSemPlano
                                      ? "bg-amber-700 text-white"
                                      : "bg-emerald-700 text-white"
                                  }`}
                                >
                                  <Check className="w-3.5 h-3.5" />
                                  <span>{isSaving ? "..." : "Presente"}</span>
                                </button>
                                <button
                                  type="button"
                                  disabled={isSaving}
                                  onClick={() => handleMarcarPresenca(aluno, "Faltou")}
                                  className="py-2 px-2 rounded-lg bg-zinc-950 border border-zinc-800 text-zinc-300 text-xs font-semibold"
                                >
                                  Falta
                                </button>
                                <button
                                  type="button"
                                  disabled={isSaving}
                                  onClick={() => handleMarcarPresenca(aluno, "Justificado")}
                                  className="py-2 px-2 rounded-lg bg-zinc-950 border border-zinc-800 text-zinc-300 text-xs font-semibold"
                                >
                                  Justif.
                                </button>
                              </div>
                            )}
                          </div>
                        );
                      }
                    )}
                  </div>
                </>
              )}
                </>
              )}
            </>
          )}
        </section>
      </div>
    </div>
  );
}
