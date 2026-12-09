import React, { useState } from "react";
import { 
  Calendar, 
  Clock, 
  FileText, 
  CreditCard, 
  Award, 
  Flame,
  Users,
  AlertTriangle,
  TrendingUp,
  TrendingDown,
  ChevronRight,
  Sparkles,
  UserPlus,
  ClipboardCheck,
  DollarSign,
  UserCheck,
  Check,
  X,
  CheckCircle2,
  Eye,
  BookOpen,
  MessageSquare,
  CalendarDays
} from "lucide-react";
import { EagleClawLogo } from "./BrasaoOficial";
import { Presenca, Aluno, Pagamento, GlobalConfigs, Turma, Exame, Produto, Venda, Familia } from "../types";
import { ModalCheckinAluno, TipoAcessoCheckin } from "./ModalCheckinAluno";
import { INITIAL_TURMAS } from "../data/mockData";
import {
  buscarPresencaNaAula,
  extrairInicioFimHorario,
  extrairModalidadeLimpa,
  getDataHojeSaoPaulo,
  getDiaSemanaPorData,
  getMinutosAgoraSaoPaulo,
  isPresencaPendente,
  isPresencaValidaRealizada,
} from "../utils/frequenciaSemanal";
import {
  formatarDataBR,
  getCompetenciaAtualSaoPaulo,
  isMensalidadeIsenta,
  isMensalidadePaga,
  isMensalidadeVencida,
  jaPossuiLembrete3Dias,
  normalizarDataIso,
  obterCompetencia,
  obterDataPagamento,
  obterDataVencimento,
  obterDiasParaVencimento,
  obterValorPago,
  obterValorPrevisto,
} from "../utils/financeiroMensalidades";

export type AppTabId =
  | "inicio"
  | "alunos"
  | "aulas"
  | "presencas"
  | "financeiro"
  | "graduacoes"
  | "relatorios"
  | "eventos"
  | "configuracoes"
  | "menu";

interface DashboardProps {
  activeRole: string;
  presencas: Presenca[];
  alunos: Aluno[];
  turmas?: Turma[];
  pagamentos: Pagamento[];
  config: GlobalConfigs;
  defaultStudent?: Aluno;
  defaultStudentTurma?: Turma;
  setActiveBottomTab: (tab: AppTabId) => void;
  handleStudentCheckin?: () => void;
  onSolicitarPresencaComAula?: (dados: {
    turmaId: string;
    data: string;
    modalidade: string;
    horario: string;
    tipoAcesso: TipoAcessoCheckin;
    observacao?: string;
  }) => Promise<void> | void;
  studentStatusMsg?: string;
  graduacoes?: any[]; // Historico de graduacoes real do Firestore
  exames?: Exame[];
  produtos?: Produto[];
  vendas?: Venda[];
  familias?: Familia[];
  isAdminUser?: boolean;
  onAbrirCadastroAluno?: () => void;
  onAbrirPagamentos?: () => void;
  onAbrirPortalAluno?: () => void;
  onAprovarPresenca?: (presId: string) => Promise<void> | void;
  onDarBaixaMensalidade?: (pagamento: Pagamento) => Promise<void> | void;
  onAbrirFichaAluno?: (aluno: Aluno) => void;
  onIrParaPresencas?: (filtro?: "PENDING" | "APPROVED" | "REJECTED") => void;
  onIrParaFinanceiro?: (filtro?: "TODAS" | "PENDENTES" | "VENCIDAS" | "PAGAS") => void;
  onIrParaAulas?: (turmaId?: string) => void;
}

function subtrairDiasIso(dataIso: string, dias: number): string {
  const [ano, mes, dia] = dataIso.split("-").map(Number);
  const dt = new Date(Date.UTC(ano, mes - 1, dia - dias, 12, 0, 0));
  const y = dt.getUTCFullYear();
  const m = String(dt.getUTCMonth() + 1).padStart(2, "0");
  const d = String(dt.getUTCDate()).padStart(2, "0");
  return `${y}-${m}-${d}`;
}

export function Dashboard({
  activeRole,
  presencas,
  alunos,
  turmas = [],
  pagamentos,
  config,
  defaultStudent,
  defaultStudentTurma,
  setActiveBottomTab,
  handleStudentCheckin,
  onSolicitarPresencaComAula,
  studentStatusMsg,
  graduacoes = [],
  exames = [],
  produtos = [],
  vendas = [],
  familias = [],
  isAdminUser = false,
  onAbrirCadastroAluno,
  onAbrirPagamentos,
  onAbrirPortalAluno,
  onAprovarPresenca,
  onDarBaixaMensalidade,
  onAbrirFichaAluno,
  onIrParaPresencas,
  onIrParaFinanceiro,
  onIrParaAulas
}: DashboardProps) {
  const [approvingId, setApprovingId] = useState<string | null>(null);
  const [settlingPayId, setSettlingPayId] = useState<string | null>(null);
  const [turmaModalHoje, setTurmaModalHoje] = useState<Turma | null>(null);
  const [centralFeedback, setCentralFeedback] = useState<{ type: "success" | "error"; text: string } | null>(null);
  const [modalCheckinAlunoAberto, setModalCheckinAlunoAberto] = useState<boolean>(false);
  const [turmaPreSelecionadaCheckin, setTurmaPreSelecionadaCheckin] = useState<string | undefined>(undefined);

  // Data atual no fuso oficial da academia (America/Sao_Paulo)
  const hojeIso = getDataHojeSaoPaulo();
  const currentMonthPrefix = hojeIso.substring(0, 7); // Ex: "2026-12"
  const currentMonthYearRef = getCompetenciaAtualSaoPaulo(); // Ex: "12/2026"

  // 1. Total de alunos
  const totalAlunos = alunos.length;

  // 2. Alunos ativos
  const alunosAtivos = alunos.filter(a => {
    const s = (a.status || "").toUpperCase().trim();
    return s === "ATIVO" || s === "" || !a.status;
  }).length;

  // 3. Alunos inativos
  const alunosInativos = alunos.filter(a => {
    const s = (a.status || "").toUpperCase().trim();
    return s === "INATIVO";
  }).length;

  // 4. Presenças do mês (Filtrando as presenças na modalidade realizadas no mês atual)
  const presencasDoMes = presencas.filter(p => 
    p.data && p.data.startsWith(currentMonthPrefix) && 
    (p.status === "APPROVED" || p.status === "Presente")
  ).length;

  // 5. Receita mensal (soma do valor pago nas mensalidades da competência atual ou sem competência mas com vencimento/pagamento no mês)
  const receitaMensal = pagamentos
    .filter(p => {
      if (!isMensalidadePaga(p)) return false;
      const comp = obterCompetencia(p);
      if (comp) return comp === currentMonthYearRef;
      const venc = obterDataVencimento(p);
      if (venc) return venc.startsWith(currentMonthPrefix);
      return obterDataPagamento(p).startsWith(currentMonthPrefix);
    })
    .reduce((acc, p) => acc + obterValorPago(p), 0);

  // 6. Mensalidades Pendentes a vencer (exclui pagas, isentas e já vencidas)
  const mensalidadesPendentesList = pagamentos.filter(
    p => !isMensalidadePaga(p) && !isMensalidadeIsenta(p) && !isMensalidadeVencida(p, hojeIso)
  );
  const mensalidadesPendentesValor = mensalidadesPendentesList.reduce((acc, p) => acc + obterValorPrevisto(p), 0);
  const mensalidadesPendentesCount = mensalidadesPendentesList.length;

  // 7. Mensalidades Vencidas / Atrasadas (não pagas após o vencimento original)
  const mensalidadesAtrasadasList = pagamentos.filter(p => isMensalidadeVencida(p, hojeIso));
  const mensalidadesAtrasadasValor = mensalidadesAtrasadasList.reduce((acc, p) => acc + obterValorPrevisto(p), 0);
  const mensalidadesAtrasadasCount = mensalidadesAtrasadasList.length;

  // 8. Próximos exames (quantidade de exames de faixas marcados como PENDENTE)
  const proximosExamesValor = exames.filter(e => e.resultado === "PENDENTE" || e.resultado === "Pendente").length;

  // 9. Últimas graduações (quantidade de históricos de graduações aprovados no mês atual ou total acumulado)
  const ultimasGraduacoesValor = graduacoes.filter(g => g.resultado === "APROVADO" || g.resultado === "Aprovado" || g.resultado === "aprovado").length;
  
  // Student active view calculations
  const studentId = defaultStudent?.id;
  const studentPresRef = presencas.filter(p => p.alunoId === studentId);
  const studentPresApproved = studentPresRef.filter(p => p.status === "APPROVED" || p.status === "Presente");
  const sortedPresences = [...studentPresRef].sort((a, b) => b.data.localeCompare(a.data));
  const lastPresence = sortedPresences.length > 0 ? sortedPresences[0].data : "Nenhuma registrada";
  const attendanceRate = studentPresRef.length > 0
    ? Math.min(100, Math.round((studentPresApproved.length / studentPresRef.length) * 100))
    : 100;

  const currentCheckinStatus = sortedPresences.length > 0 && sortedPresences[0].data === hojeIso
    ? (sortedPresences[0].status === "PENDING" ? "Solicitado (Pendente)" : "Confirmado")
    : "Não solicitado hoje";

  // Agenda Inteligente de Hoje (America/Sao_Paulo)
  const diaHojeInfo = getDiaSemanaPorData(hojeIso);
  const minutosAgora = getMinutosAgoraSaoPaulo();
  const aulasDeHoje = turmas
    .filter((t) => Array.isArray(t.diasSemana) && t.diasSemana.includes(diaHojeInfo.curto))
    .sort((a, b) => extrairInicioFimHorario(a.horario).inicioMin - extrairInicioFimHorario(b.horario).inicioMin);

  const aulaEmAndamentoHoje = aulasDeHoje.find((t) => {
    const h = extrairInicioFimHorario(t.horario);
    return h.valido && minutosAgora >= h.inicioMin && minutosAgora <= h.fimMin;
  });

  const aulasJaRealizadasHoje = aulasDeHoje.filter((t) => {
    const h = extrairInicioFimHorario(t.horario);
    return h.valido && h.fimMin < minutosAgora;
  });
  const ultimaAulaHoje = aulasJaRealizadasHoje.length > 0 ? aulasJaRealizadasHoje[aulasJaRealizadasHoje.length - 1] : null;

  const proximaAulaHoje = aulasDeHoje.find((t) => {
    const h = extrairInicioFimHorario(t.horario);
    return h.valido && h.inicioMin > minutosAgora;
  });

  // Dados da Central do Dia (Admin)
  const presencasPendentesHoje = [...presencas]
    .filter((p) => isPresencaPendente(p.status))
    .sort((a, b) => (b.data || "").localeCompare(a.data || ""));

  const mensalidadesVencendoOuVencidas = pagamentos
    .filter((p) => {
      if (isMensalidadePaga(p) || isMensalidadeIsenta(p)) return false;
      const venc = obterDataVencimento(p);
      return venc === hojeIso || isMensalidadeVencida(p, hojeIso);
    })
    .sort((a, b) => {
      const va = obterDataVencimento(a);
      const vb = obterDataVencimento(b);
      const aHoje = va === hojeIso ? 0 : 1;
      const bHoje = vb === hojeIso ? 0 : 1;
      if (aHoje !== bHoje) return aHoje - bHoje;
      return va.localeCompare(vb);
    });

  const mensalidadesVencendoHojeCount = mensalidadesVencendoOuVencidas.filter(
    (p) => obterDataVencimento(p) === hojeIso
  ).length;
  const mensalidadesVencidasCriticasCount = mensalidadesVencendoOuVencidas.filter(
    (p) => isMensalidadeVencida(p, hojeIso)
  ).length;

  const lembretes3DiasPendentesCount = pagamentos.filter((p) => {
    const dias = obterDiasParaVencimento(p, hojeIso);
    if (dias === null || dias < 0 || dias > 3) return false;
    const al = alunos.find((a) => a.id === p.alunoId);
    return !jaPossuiLembrete3Dias(p, al);
  }).length;

  const dataLimite7Dias = subtrairDiasIso(hojeIso, 7);
  const alunosNovosOuRecentes = [...alunos]
    .filter((a) => {
      const st = (a.status || "").toUpperCase().trim();
      const matIso = normalizarDataIso(a.dataMatricula);
      return st === "PENDENTE" || (matIso !== "" && matIso >= dataLimite7Dias);
    })
    .sort((a, b) => {
      const da = normalizarDataIso(a.dataMatricula);
      const db = normalizarDataIso(b.dataMatricula);
      if (da !== db) return db.localeCompare(da);
      return (b.id || "").localeCompare(a.id || "");
    });

  const alunosParaExibirNoBloco =
    alunosNovosOuRecentes.length > 0
      ? alunosNovosOuRecentes
      : [...alunos]
          .sort((a, b) => {
            const da = normalizarDataIso(a.dataMatricula);
            const db = normalizarDataIso(b.dataMatricula);
            if (da !== db) return db.localeCompare(da);
            return (b.id || "").localeCompare(a.id || "");
          })
          .slice(0, 5);

  const handleQuickApprovePresenca = async (presId: string, alunoNome?: string) => {
    if (!onAprovarPresenca || approvingId) return;
    setApprovingId(presId);
    try {
      await onAprovarPresenca(presId);
      setCentralFeedback({
        type: "success",
        text: `Presença de ${alunoNome || "aluno"} aprovada com sucesso!`,
      });
      setTimeout(() => setCentralFeedback(null), 4000);
    } catch (err: any) {
      setCentralFeedback({
        type: "error",
        text: err?.message || "Erro ao aprovar presença.",
      });
    } finally {
      setApprovingId(null);
    }
  };

  const handleQuickBaixaMensalidade = async (pag: Pagamento) => {
    if (!onDarBaixaMensalidade || settlingPayId) return;
    setSettlingPayId(pag.id);
    try {
      await onDarBaixaMensalidade(pag);
      setCentralFeedback({
        type: "success",
        text: `Baixa registrada para ${pag.alunoNome || "aluno"} (Comp. ${obterCompetencia(pag) || "-"}) mantendo o vencimento original.`,
      });
      setTimeout(() => setCentralFeedback(null), 4500);
    } catch (err: any) {
      setCentralFeedback({
        type: "error",
        text: err?.message || "Erro ao registrar baixa da mensalidade.",
      });
    } finally {
      setSettlingPayId(null);
    }
  };

  return (
    <div className="space-y-4 animate-fadeIn" id="dashboard-tab-content">
      
      {/* 1. SE FOR ADMIN - PAINEL DO ADMINISTRADOR (INALTERADO) */}
      {activeRole === "ADMIN" ? (
        <div className="space-y-4 font-sans text-left">
          {/* CENTRAL DO DIA (EXCLUSIVO ADMIN) NO TOPO DO DASHBOARD */}
          {activeRole === "ADMIN" && (
            <section
              id="central-do-dia-admin"
              className="bg-zinc-950 border border-red-900/50 rounded-2xl p-4 space-y-3.5 shadow-xl"
            >
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 border-b border-zinc-900 pb-2.5">
                <div className="flex items-center gap-2">
                  <span className="w-2.5 h-2.5 rounded-full bg-red-500 animate-pulse" />
                  <div>
                    <h3 className="text-xs sm:text-sm font-black uppercase tracking-wider text-white">
                      Central do Dia
                    </h3>
                    <p className="text-[10px] font-mono text-zinc-400">
                      Operação rápida de hoje ({formatarDataBR(hojeIso)} · {diaHojeInfo.curto}) sem sair do Dashboard
                    </p>
                  </div>
                </div>
                <span className="text-[10px] font-mono text-amber-400 bg-amber-950/30 border border-amber-900/50 px-2.5 py-1 rounded-lg self-start sm:self-auto">
                  Ações em 1 clique
                </span>
              </div>

              {centralFeedback && (
                <div
                  className={`p-2.5 rounded-xl border text-xs font-mono flex items-center justify-between gap-2 animate-fadeIn ${
                    centralFeedback.type === "success"
                      ? "bg-emerald-950/60 border-emerald-800 text-emerald-300"
                      : "bg-red-950/60 border-red-800 text-red-300"
                  }`}
                >
                  <span className="flex items-center gap-1.5">
                    <CheckCircle2 className="w-4 h-4 shrink-0" />
                    {centralFeedback.text}
                  </span>
                  <button
                    type="button"
                    onClick={() => setCentralFeedback(null)}
                    className="text-zinc-400 hover:text-white"
                  >
                    <X className="w-3.5 h-3.5" />
                  </button>
                </div>
              )}

              <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5">
                {/* BLOCO 1: AULAS DE HOJE */}
                <div className="bg-black/60 border border-zinc-900 rounded-xl p-3.5 space-y-2.5 flex flex-col">
                  <div className="flex items-center justify-between gap-2 border-b border-zinc-900 pb-2">
                    <div className="flex items-center gap-1.5">
                      <Calendar className="w-4 h-4 text-amber-500" />
                      <h4 className="text-[11px] font-black uppercase tracking-wider text-amber-400 font-mono">
                        1. Aulas de Hoje
                      </h4>
                    </div>
                    <button
                      type="button"
                      onClick={() => (onIrParaAulas ? onIrParaAulas() : setActiveBottomTab("aulas"))}
                      className="px-2 py-0.5 rounded-full bg-amber-950/60 hover:bg-amber-900/60 border border-amber-800/70 text-[10px] font-mono font-black text-amber-300 transition-colors cursor-pointer"
                      title="Abrir lista completa da Grade de Aulas"
                    >
                      {aulasDeHoje.length} {aulasDeHoje.length === 1 ? "aula" : "aulas"} ↗
                    </button>
                  </div>

                  <div className="space-y-1.5 max-h-56 overflow-y-auto pr-0.5 flex-1">
                    {aulasDeHoje.length === 0 ? (
                      <p className="text-[11px] text-zinc-500 py-4 text-center font-mono">
                        Nenhuma aula programada para {diaHojeInfo.curto}.
                      </p>
                    ) : (
                      aulasDeHoje.map((t) => {
                        const h = extrairInicioFimHorario(t.horario);
                        const emAndamento = h.valido && minutosAgora >= h.inicioMin && minutosAgora <= h.fimMin;
                        const encerrada = h.valido && h.fimMin < minutosAgora;

                        return (
                          <div
                            key={t.id}
                            className={`p-2.5 rounded-xl border flex items-center justify-between gap-2 ${
                              emAndamento
                                ? "bg-emerald-950/20 border-emerald-800/60"
                                : "bg-zinc-950 border-zinc-900"
                            }`}
                          >
                            <div className="min-w-0">
                              <div className="flex items-center gap-1.5 flex-wrap">
                                <span className="text-[11px] font-bold text-white truncate">
                                  {extrairModalidadeLimpa(t)}
                                </span>
                                {emAndamento && (
                                  <span className="px-1.5 py-0.5 rounded bg-emerald-950 text-emerald-400 border border-emerald-800 text-[8px] font-mono font-black uppercase">
                                    Agora
                                  </span>
                                )}
                                {encerrada && (
                                  <span className="px-1.5 py-0.5 rounded bg-zinc-900 text-zinc-500 border border-zinc-800 text-[8px] font-mono uppercase">
                                    Encerrada
                                  </span>
                                )}
                              </div>
                              <p className="text-[10px] font-mono text-zinc-400 truncate">
                                {t.horario} · {t.instrutorNome || "Instrutor"}
                              </p>
                            </div>
                            <button
                              type="button"
                              onClick={() => setTurmaModalHoje(t)}
                              className="px-2.5 py-1.5 rounded-lg bg-red-800 hover:bg-red-700 text-white text-[10px] font-black uppercase tracking-wider shrink-0 cursor-pointer transition-colors flex items-center gap-1"
                            >
                              <BookOpen className="w-3 h-3" />
                              Abrir aula
                            </button>
                          </div>
                        );
                      })
                    )}
                  </div>
                </div>

                {/* BLOCO 2: PRESENÇAS PENDENTES PARA APROVAR */}
                <div className="bg-black/60 border border-zinc-900 rounded-xl p-3.5 space-y-2.5 flex flex-col">
                  <div className="flex items-center justify-between gap-2 border-b border-zinc-900 pb-2">
                    <div className="flex items-center gap-1.5">
                      <ClipboardCheck className="w-4 h-4 text-emerald-400" />
                      <h4 className="text-[11px] font-black uppercase tracking-wider text-emerald-400 font-mono">
                        2. Presenças Pendentes
                      </h4>
                    </div>
                    <button
                      type="button"
                      onClick={() => (onIrParaPresencas ? onIrParaPresencas("PENDING") : setActiveBottomTab("presencas"))}
                      className="px-2 py-0.5 rounded-full bg-red-950/70 hover:bg-red-900/70 border border-red-800/70 text-[10px] font-mono font-black text-red-300 transition-colors cursor-pointer"
                      title="Abrir lista completa de Presenças Pendentes"
                    >
                      {presencasPendentesHoje.length} {presencasPendentesHoje.length === 1 ? "pendente" : "pendentes"} ↗
                    </button>
                  </div>

                  <div className="space-y-1.5 max-h-56 overflow-y-auto pr-0.5 flex-1">
                    {presencasPendentesHoje.length === 0 ? (
                      <p className="text-[11px] text-emerald-400/90 py-4 text-center font-mono">
                        Nenhuma presença pendente de aprovação.
                      </p>
                    ) : (
                      presencasPendentesHoje.map((p) => {
                        const alunoRel = alunos.find((a) => a.id === p.alunoId);
                        const turmaRel = turmas.find((t) => t.id === p.turmaId);
                        const isHoje = p.data === hojeIso;
                        return (
                          <div
                            key={p.id}
                            className="p-2.5 rounded-xl bg-zinc-950 border border-zinc-900 flex items-center justify-between gap-2"
                          >
                            <div className="min-w-0">
                              <div className="flex items-center gap-1.5 flex-wrap">
                                {alunoRel && onAbrirFichaAluno ? (
                                  <button
                                    type="button"
                                    onClick={() => onAbrirFichaAluno(alunoRel)}
                                    title="Abrir Ficha 360 do aluno"
                                    className="text-[11px] font-bold text-white hover:text-amber-400 hover:underline truncate text-left cursor-pointer"
                                  >
                                    {p.alunoNome || alunoRel.nome}
                                  </button>
                                ) : (
                                  <span className="text-[11px] font-bold text-white truncate">
                                    {p.alunoNome || alunoRel?.nome || "Aluno"}
                                  </span>
                                )}
                                {isHoje && (
                                  <span className="px-1.5 py-0.5 rounded bg-emerald-950 text-emerald-400 border border-emerald-800 text-[8px] font-mono font-black uppercase">
                                    Hoje
                                  </span>
                                )}
                              </div>
                              <p className="text-[10px] font-mono text-zinc-400 truncate">
                                {formatarDataBR(p.data)} · {p.modalidade || turmaRel?.nomeEstilo || "Aula"}
                                {p.horario ? ` (${p.horario})` : ""}
                              </p>
                            </div>
                            <div className="flex items-center gap-1 shrink-0">
                              {alunoRel && onAbrirFichaAluno && (
                                <button
                                  type="button"
                                  onClick={() => onAbrirFichaAluno(alunoRel)}
                                  className="p-1.5 rounded-lg bg-zinc-900 hover:bg-zinc-800 border border-zinc-800 text-zinc-300 hover:text-white cursor-pointer"
                                  title="Abrir ficha do aluno"
                                >
                                  <Eye className="w-3.5 h-3.5" />
                                </button>
                              )}
                              <button
                                type="button"
                                disabled={approvingId === p.id || !onAprovarPresenca}
                                onClick={() => handleQuickApprovePresenca(p.id, p.alunoNome || alunoRel?.nome)}
                                className="px-2.5 py-1.5 rounded-lg bg-emerald-800 hover:bg-emerald-700 disabled:opacity-50 text-white text-[10px] font-black uppercase tracking-wider cursor-pointer transition-colors flex items-center gap-1"
                              >
                                <Check className="w-3 h-3" />
                                {approvingId === p.id ? "Gravando..." : "Aprovar"}
                              </button>
                            </div>
                          </div>
                        );
                      })
                    )}
                  </div>
                </div>

                {/* BLOCO 3: MENSALIDADES VENCENDO HOJE E VENCIDAS */}
                <div className="bg-black/60 border border-zinc-900 rounded-xl p-3.5 space-y-2.5 flex flex-col">
                  <div className="flex items-center justify-between gap-2 border-b border-zinc-900 pb-2 flex-wrap">
                    <div className="flex items-center gap-1.5">
                      <DollarSign className="w-4 h-4 text-rose-400" />
                      <h4 className="text-[11px] font-black uppercase tracking-wider text-rose-400 font-mono">
                        3. Mensalidades Hoje &amp; Vencidas
                      </h4>
                    </div>
                    <div className="flex items-center gap-1">
                      <button
                        type="button"
                        onClick={() => (onIrParaFinanceiro ? onIrParaFinanceiro("PENDENTES") : setActiveBottomTab("financeiro"))}
                        className="px-2 py-0.5 rounded-full bg-amber-950/60 hover:bg-amber-900/60 border border-amber-800/70 text-[9.5px] font-mono font-black text-amber-300 transition-colors cursor-pointer"
                        title="Abrir Pendentes no Financeiro"
                      >
                        {mensalidadesVencendoHojeCount} hoje
                      </button>
                      <button
                        type="button"
                        onClick={() => (onIrParaFinanceiro ? onIrParaFinanceiro("VENCIDAS") : setActiveBottomTab("financeiro"))}
                        className="px-2 py-0.5 rounded-full bg-rose-950/70 hover:bg-rose-900/70 border border-rose-800/70 text-[9.5px] font-mono font-black text-rose-300 transition-colors cursor-pointer"
                        title="Abrir Vencidas no Financeiro"
                      >
                        {mensalidadesVencidasCriticasCount} vencidas ↗
                      </button>
                    </div>
                  </div>

                  <div className="space-y-1.5 max-h-56 overflow-y-auto pr-0.5 flex-1">
                    {mensalidadesVencendoOuVencidas.length === 0 ? (
                      <p className="text-[11px] text-emerald-400/90 py-4 text-center font-mono">
                        Nenhuma mensalidade vencendo hoje ou em atraso.
                      </p>
                    ) : (
                      mensalidadesVencendoOuVencidas.map((pag) => {
                        const venc = obterDataVencimento(pag);
                        const comp = obterCompetencia(pag);
                        const prev = obterValorPrevisto(pag);
                        const venceHoje = venc === hojeIso;
                        const alunoRel = alunos.find((a) => a.id === pag.alunoId);
                        return (
                          <div
                            key={pag.id}
                            className="p-2.5 rounded-xl bg-zinc-950 border border-zinc-900 flex items-center justify-between gap-2"
                          >
                            <div className="min-w-0">
                              <div className="flex items-center gap-1.5 flex-wrap">
                                {alunoRel && onAbrirFichaAluno ? (
                                  <button
                                    type="button"
                                    onClick={() => onAbrirFichaAluno(alunoRel)}
                                    title="Abrir Ficha 360 do aluno"
                                    className="text-[11px] font-bold text-white hover:text-amber-400 hover:underline truncate text-left cursor-pointer"
                                  >
                                    {pag.alunoNome || alunoRel.nome}
                                  </button>
                                ) : (
                                  <span className="text-[11px] font-bold text-white truncate">
                                    {pag.alunoNome || alunoRel?.nome || "Aluno"}
                                  </span>
                                )}
                                <span
                                  className={`px-1.5 py-0.5 rounded text-[8px] font-mono font-black uppercase border ${
                                    venceHoje
                                      ? "bg-amber-950 text-amber-300 border-amber-800"
                                      : "bg-rose-950 text-rose-300 border-rose-800"
                                  }`}
                                >
                                  {venceHoje ? "Vence hoje" : "Vencida"}
                                </span>
                              </div>
                              <p className="text-[10px] font-mono text-zinc-400 truncate">
                                Comp: {comp || "-"} · Venc: {venc ? formatarDataBR(venc) : "-"} ·{" "}
                                <strong className="text-zinc-200">R$ {prev.toFixed(2)}</strong>
                              </p>
                            </div>
                            <div className="flex items-center gap-1 shrink-0">
                              {alunoRel && onAbrirFichaAluno && (
                                <button
                                  type="button"
                                  onClick={() => onAbrirFichaAluno(alunoRel)}
                                  className="p-1.5 rounded-lg bg-zinc-900 hover:bg-zinc-800 border border-zinc-800 text-zinc-300 hover:text-white cursor-pointer"
                                  title="Abrir ficha do aluno"
                                >
                                  <Eye className="w-3.5 h-3.5" />
                                </button>
                              )}
                              <button
                                type="button"
                                disabled={settlingPayId === pag.id || !onDarBaixaMensalidade}
                                onClick={() => handleQuickBaixaMensalidade(pag)}
                                className="px-2.5 py-1.5 rounded-lg bg-emerald-700 hover:bg-emerald-600 disabled:opacity-50 text-white text-[10px] font-black uppercase tracking-wider cursor-pointer transition-colors shrink-0"
                                title="Baixa em 1 clique com data de pagamento de hoje mantendo competência e vencimento originais (para baixa detalhada, abra a ficha)"
                              >
                                {settlingPayId === pag.id ? "Baixando..." : "Baixa 1 clique"}
                              </button>
                            </div>
                          </div>
                        );
                      })
                    )}
                  </div>
                  {lembretes3DiasPendentesCount > 0 && (
                    <button
                      type="button"
                      onClick={() => (onIrParaFinanceiro ? onIrParaFinanceiro("PENDENTES") : setActiveBottomTab("financeiro"))}
                      className="w-full text-left px-2.5 py-1.5 rounded-lg bg-sky-950/40 hover:bg-sky-950/70 border border-sky-800/60 text-[10px] font-mono text-sky-300 flex items-center justify-between gap-2 cursor-pointer transition-colors"
                    >
                      <span>
                        🔔 {lembretes3DiasPendentesCount} mensalidade(s) vencendo em até 3 dias sem lembrete
                      </span>
                      <span className="font-bold underline shrink-0">Gerar avisos ↗</span>
                    </button>
                  )}
                </div>

                {/* BLOCO 4: ALUNOS NOVOS / CADASTROS RECENTES */}
                <div className="bg-black/60 border border-zinc-900 rounded-xl p-3.5 space-y-2.5 flex flex-col">
                  <div className="flex items-center justify-between gap-2 border-b border-zinc-900 pb-2">
                    <div className="flex items-center gap-1.5">
                      <UserPlus className="w-4 h-4 text-sky-400" />
                      <h4 className="text-[11px] font-black uppercase tracking-wider text-sky-400 font-mono">
                        4. Alunos Novos / Recentes
                      </h4>
                    </div>
                    <button
                      type="button"
                      onClick={() => setActiveBottomTab("alunos")}
                      className="px-2 py-0.5 rounded-full bg-sky-950/60 hover:bg-sky-900/60 border border-sky-800/70 text-[10px] font-mono font-black text-sky-300 transition-colors cursor-pointer"
                      title="Abrir Quadro de Alunos"
                    >
                      {alunosNovosOuRecentes.length} recentes ↗
                    </button>
                  </div>

                  <div className="space-y-1.5 max-h-56 overflow-y-auto pr-0.5 flex-1">
                    {alunosParaExibirNoBloco.length === 0 ? (
                      <p className="text-[11px] text-zinc-500 py-4 text-center font-mono">
                        Nenhum aluno cadastrado ainda.
                      </p>
                    ) : (
                      <>
                        {alunosNovosOuRecentes.length === 0 && (
                          <p className="text-[9.5px] font-mono text-zinc-500 px-1">
                            Sem novos nos últimos 7 dias — últimos cadastros:
                          </p>
                        )}
                        {alunosParaExibirNoBloco.map((al) => {
                          const matIso = normalizarDataIso(al.dataMatricula);
                          const isHoje = matIso === hojeIso;
                          const isPendente = (al.status || "").toUpperCase().trim() === "PENDENTE";
                          return (
                            <div
                              key={al.id}
                              className="p-2.5 rounded-xl bg-zinc-950 border border-zinc-900 flex items-center justify-between gap-2"
                            >
                              <div className="min-w-0">
                                <div className="flex items-center gap-1.5 flex-wrap">
                                  {onAbrirFichaAluno ? (
                                    <button
                                      type="button"
                                      onClick={() => onAbrirFichaAluno(al)}
                                      title="Abrir Ficha 360 do aluno"
                                      className="text-[11px] font-bold text-white hover:text-amber-400 hover:underline truncate text-left cursor-pointer"
                                    >
                                      {al.nome}
                                    </button>
                                  ) : (
                                    <span className="text-[11px] font-bold text-white truncate">
                                      {al.nome}
                                    </span>
                                  )}
                                  {isHoje && (
                                    <span className="px-1.5 py-0.5 rounded bg-sky-950 text-sky-300 border border-sky-800 text-[8px] font-mono font-black uppercase">
                                      Hoje
                                    </span>
                                  )}
                                  {isPendente && (
                                    <span className="px-1.5 py-0.5 rounded bg-amber-950 text-amber-300 border border-amber-800 text-[8px] font-mono font-black uppercase">
                                      Pendente
                                    </span>
                                  )}
                                </div>
                                <p className="text-[10px] font-mono text-zinc-400 truncate">
                                  Matrícula: {matIso ? formatarDataBR(matIso) : "---"} · {al.modalidade || "Kung Fu"}
                                </p>
                              </div>
                              <button
                                type="button"
                                onClick={() => (onAbrirFichaAluno ? onAbrirFichaAluno(al) : setActiveBottomTab("alunos"))}
                                className="px-2.5 py-1.5 rounded-lg bg-zinc-800 hover:bg-zinc-700 text-white text-[10px] font-black uppercase tracking-wider shrink-0 cursor-pointer transition-colors flex items-center gap-1"
                              >
                                <Eye className="w-3 h-3" />
                                Abrir ficha
                              </button>
                            </div>
                          );
                        })}
                      </>
                    )}
                  </div>
                </div>
              </div>
            </section>
          )}

          {/* AGENDA INTELIGENTE DE HOJE + GRADE DO DIA + PAINEL DE AÇÕES (ATALHOS) */}
          <div className="bg-zinc-950 border border-zinc-900 rounded-2xl p-4 space-y-3" id="agenda-inteligente-hoje">
            <div className="flex items-center justify-between border-b border-zinc-900 pb-2">
              <div className="flex items-center gap-2">
                <Calendar className="w-4 h-4 text-amber-500" />
                <h3 className="text-xs font-black uppercase tracking-wider text-amber-500 font-mono">
                  Agenda Inteligente de Hoje
                </h3>
              </div>
              <button
                type="button"
                onClick={() => setActiveBottomTab("aulas")}
                className="text-[10px] font-mono font-bold text-zinc-400 hover:text-white border border-zinc-800 bg-zinc-900 px-2.5 py-1 rounded-lg transition-colors cursor-pointer"
              >
                Ver Grade Completa
              </button>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
              <div className="bg-black/50 border border-zinc-900 rounded-xl p-3 space-y-1">
                <span className="text-[9px] font-mono uppercase text-zinc-500 block">Última aula realizada</span>
                {ultimaAulaHoje ? (
                  <>
                    <p className="text-xs font-bold text-white uppercase">{extrairModalidadeLimpa(ultimaAulaHoje)}</p>
                    <p className="text-[10px] font-mono text-zinc-400">{ultimaAulaHoje.horario}</p>
                  </>
                ) : (
                  <p className="text-[11px] text-zinc-400 italic">Nenhum treino encerrado antes de agora.</p>
                )}
              </div>

              <div className={`border rounded-xl p-3 space-y-1 ${aulaEmAndamentoHoje ? "bg-emerald-950/20 border-emerald-800/60" : "bg-black/50 border-zinc-900"}`}>
                <span className="text-[9px] font-mono uppercase text-zinc-500 block">Aula em andamento</span>
                {aulaEmAndamentoHoje ? (
                  <>
                    <p className="text-xs font-bold text-emerald-400 uppercase">{extrairModalidadeLimpa(aulaEmAndamentoHoje)}</p>
                    <p className="text-[10px] font-mono text-zinc-300">{aulaEmAndamentoHoje.horario}</p>
                  </>
                ) : (
                  <p className="text-[11px] text-zinc-400 italic">Intervalo de treinos no momento.</p>
                )}
              </div>

              <div className="bg-black/50 border border-zinc-900 rounded-xl p-3 space-y-1">
                <span className="text-[9px] font-mono uppercase text-zinc-500 block">Próxima aula</span>
                {proximaAulaHoje ? (
                  <>
                    <p className="text-xs font-bold text-amber-400 uppercase">{extrairModalidadeLimpa(proximaAulaHoje)}</p>
                    <p className="text-[10px] font-mono text-zinc-300">{proximaAulaHoje.horario}</p>
                  </>
                ) : (
                  <p className="text-[11px] text-zinc-400 italic">Sem novas aulas programadas hoje.</p>
                )}
              </div>
            </div>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
            {/* GRADE DO DIA */}
            <div className="lg:col-span-6 bg-zinc-950 border border-zinc-900 rounded-2xl p-4 space-y-3">
              <div className="flex items-center justify-between border-b border-zinc-900 pb-2">
                <span className="text-xs font-black uppercase tracking-wider text-amber-500 font-mono">
                  Grade do Dia ({diaHojeInfo.curto})
                </span>
                <span className="text-[10px] font-mono text-zinc-400">
                  {aulasDeHoje.length} {aulasDeHoje.length === 1 ? "aula" : "aulas"}
                </span>
              </div>
              {aulasDeHoje.length === 0 ? (
                <p className="text-xs text-zinc-500 py-4 text-center">Nenhuma aula cadastrada para hoje.</p>
              ) : (
                <div className="space-y-2 max-h-56 overflow-y-auto pr-1">
                  {aulasDeHoje.map((t) => (
                    <button
                      key={t.id}
                      type="button"
                      onClick={() => setActiveBottomTab("aulas")}
                      className="w-full text-left bg-black/50 hover:bg-zinc-900/70 border border-zinc-900 hover:border-zinc-700 rounded-xl p-2.5 flex items-center justify-between gap-2 transition-colors cursor-pointer"
                    >
                      <div className="min-w-0">
                        <span className="inline-block px-1.5 py-0.5 rounded bg-red-950/60 border border-red-900/50 text-[9px] font-mono font-bold text-red-400 mb-0.5">
                          {extrairModalidadeLimpa(t)}
                        </span>
                        <p className="text-xs font-bold text-white truncate">{t.nomeEstilo}</p>
                        <p className="text-[10px] text-zinc-400 truncate">
                          Aula mista · {t.instrutorNome || "Instrutor"}
                        </p>
                      </div>
                      <span className="text-xs font-mono font-bold text-amber-400 shrink-0">
                        {extrairInicioFimHorario(t.horario).inicio}
                      </span>
                    </button>
                  ))}
                </div>
              )}
            </div>

            {/* PAINEL DE AÇÕES (6 ATALHOS RÁPIDOS) */}
            <div className="lg:col-span-6 bg-zinc-950 border border-zinc-900 rounded-2xl p-4 space-y-3" id="painel-acoes-atalhos">
              <div className="flex items-center justify-between border-b border-zinc-900 pb-2">
                <span className="text-xs font-black uppercase tracking-wider text-amber-500 font-mono">
                  Painel de Ações (Atalhos)
                </span>
                <span className="text-[10px] font-mono text-zinc-500">Acesso direto</span>
              </div>

              <div className="grid grid-cols-2 sm:grid-cols-3 gap-2.5">
                <button
                  type="button"
                  onClick={() => setActiveBottomTab("aulas")}
                  className="bg-zinc-900/80 hover:bg-red-950/40 border border-zinc-800 hover:border-red-700 rounded-xl p-3 flex flex-col items-center justify-center gap-1.5 text-center transition-colors cursor-pointer"
                >
                  <ClipboardCheck className="w-5 h-5 text-amber-400" />
                  <span className="text-[10px] font-black uppercase tracking-wide text-white">Chamada Rápida</span>
                </button>

                {activeRole === "ADMIN" && (
                  <button
                    type="button"
                    onClick={() => {
                      if (onAbrirCadastroAluno) onAbrirCadastroAluno();
                      else setActiveBottomTab("alunos");
                    }}
                    className="bg-zinc-900/80 hover:bg-red-950/40 border border-red-900/60 hover:border-red-600 rounded-xl p-3 flex flex-col items-center justify-center gap-1.5 text-center transition-colors cursor-pointer"
                  >
                    <UserPlus className="w-5 h-5 text-red-400" />
                    <span className="text-[10px] font-black uppercase tracking-wide text-white">Cadastrar Aluno</span>
                  </button>
                )}

                <button
                  type="button"
                  onClick={() => {
                    if (onAbrirPagamentos) onAbrirPagamentos();
                    else setActiveBottomTab("financeiro");
                  }}
                  className="bg-zinc-900/80 hover:bg-zinc-800 border border-zinc-800 hover:border-amber-500/60 rounded-xl p-3 flex flex-col items-center justify-center gap-1.5 text-center transition-colors cursor-pointer"
                >
                  <DollarSign className="w-5 h-5 text-emerald-400" />
                  <span className="text-[10px] font-black uppercase tracking-wide text-white">Pagamentos</span>
                </button>

                <button
                  type="button"
                  onClick={() => setActiveBottomTab("financeiro")}
                  className="bg-zinc-900/80 hover:bg-zinc-800 border border-zinc-800 hover:border-amber-500/60 rounded-xl p-3 flex flex-col items-center justify-center gap-1.5 text-center transition-colors cursor-pointer"
                >
                  <CreditCard className="w-5 h-5 text-amber-400" />
                  <span className="text-[10px] font-black uppercase tracking-wide text-white">Financeiro</span>
                </button>

                <button
                  type="button"
                  onClick={() => setActiveBottomTab("graduacoes")}
                  className="bg-zinc-900/80 hover:bg-zinc-800 border border-zinc-800 hover:border-amber-500/60 rounded-xl p-3 flex flex-col items-center justify-center gap-1.5 text-center transition-colors cursor-pointer"
                >
                  <Award className="w-5 h-5 text-amber-400" />
                  <span className="text-[10px] font-black uppercase tracking-wide text-white">Graduações</span>
                </button>

                {(isAdminUser || activeRole === "ADMIN") && onAbrirPortalAluno && (
                  <button
                    type="button"
                    onClick={onAbrirPortalAluno}
                    className="bg-zinc-900/80 hover:bg-zinc-800 border border-zinc-800 hover:border-sky-500/60 rounded-xl p-3 flex flex-col items-center justify-center gap-1.5 text-center transition-colors cursor-pointer"
                  >
                    <UserCheck className="w-5 h-5 text-sky-400" />
                    <span className="text-[10px] font-black uppercase tracking-wide text-white">Portal Aluno</span>
                  </button>
                )}
              </div>
            </div>
          </div>

          <div className="text-left pb-1 border-b border-zinc-900 flex justify-between items-center bg-black/40 p-3.5 rounded-2xl">
            <div>
              <span className="text-[9px] font-black tracking-widest text-red-500 uppercase font-mono">Controle da Associação</span>
              <h3 className="text-xs font-black uppercase text-zinc-100 tracking-wider">Metas e Saúde da Academia</h3>
            </div>
            <div className="text-right">
              <span className="text-[10px] font-mono text-zinc-400">Ref: {currentMonthYearRef}</span>
            </div>
          </div>

          {/* Grid de Bento-Style Estatísticas */}
          <div className="grid grid-cols-2 lg:grid-cols-3 gap-3.5" id="admin-bento-dashboard-grid">
            
            {/* KPI 1: Total de Alunos */}
            <div 
              onClick={() => setActiveBottomTab("alunos")}
              className="bg-zinc-950 border border-zinc-900 rounded-2xl p-4 cursor-pointer hover:border-red-850 hover:bg-zinc-900/30 transition-all shadow-xl space-y-3"
            >
              <div className="flex justify-between items-center">
                <span className="p-2 bg-red-950/30 rounded-xl text-red-500 border border-red-900/20">
                  <Users className="w-4 h-4" />
                </span>
                <span className="text-[9px] text-zinc-500 font-mono">Geral</span>
              </div>
              <div className="leading-none pt-1">
                <p className="text-2xl font-black font-mono text-white">{totalAlunos}</p>
                <p className="text-[10px] font-black text-zinc-400 uppercase tracking-widest mt-1">Total de Alunos</p>
              </div>
            </div>

            {/* KPI 2: Alunos Ativos */}
            <div 
              onClick={() => setActiveBottomTab("alunos")}
              className="bg-zinc-950 border border-zinc-900 rounded-2xl p-4 cursor-pointer hover:border-emerald-850 hover:bg-zinc-900/30 transition-all shadow-xl space-y-3"
            >
              <div className="flex justify-between items-center">
                <span className="p-2 bg-emerald-950/30 rounded-xl text-emerald-400 border border-emerald-900/20">
                  <Award className="w-4 h-4" />
                </span>
                <span className="text-[8px] bg-emerald-950/80 text-emerald-400 px-1.5 rounded-full font-mono font-bold">Ativo</span>
              </div>
              <div className="leading-none pt-1">
                <p className="text-2xl font-black font-mono text-emerald-450">{alunosAtivos}</p>
                <p className="text-[10px] font-black text-zinc-400 uppercase tracking-widest mt-1">Alunos Ativos</p>
              </div>
            </div>

            {/* KPI 3: Alunos Inativos */}
            <div 
              onClick={() => setActiveBottomTab("alunos")}
              className="bg-zinc-950 border border-zinc-900 rounded-2xl p-4 cursor-pointer hover:border-zinc-800 hover:bg-zinc-900/30 transition-all shadow-xl space-y-3"
            >
              <div className="flex justify-between items-center">
                <span className="p-2 bg-zinc-900 rounded-xl text-zinc-400 border border-zinc-800/60">
                  <AlertTriangle className="w-4 h-4" />
                </span>
                <span className="text-[8px] bg-zinc-900 text-zinc-400 px-1.5 rounded-full font-mono font-bold">Inativo</span>
              </div>
              <div className="leading-none pt-1">
                <p className="text-2xl font-black font-mono text-zinc-400">{alunosInativos}</p>
                <p className="text-[10px] font-black text-zinc-400 uppercase tracking-widest mt-1">Alunos Inativos</p>
              </div>
            </div>

            {/* KPI 4: Presenças no Mês */}
            <div 
              onClick={() => setActiveBottomTab("presencas")}
              className="bg-zinc-950 border border-zinc-900 rounded-2xl p-4 cursor-pointer hover:border-amber-850 hover:bg-zinc-900/30 transition-all shadow-xl space-y-3"
            >
              <div className="flex justify-between items-center">
                <span className="p-2 bg-amber-950/20 rounded-xl text-amber-500 border border-amber-900/20">
                  <Calendar className="w-4 h-4" />
                </span>
                <span className="text-[9px] text-amber-400 font-mono">{currentMonthYearRef.split("/")[0]}</span>
              </div>
              <div className="leading-none pt-1">
                <p className="text-2xl font-black font-mono text-amber-450">{presencasDoMes}</p>
                <p className="text-[10px] font-black text-zinc-400 uppercase tracking-widest mt-1">Presenças no Mês</p>
              </div>
            </div>

            {/* KPI 5: Receita Mensal */}
            <div 
              onClick={() => setActiveBottomTab("financeiro")}
              className="bg-zinc-950 border border-zinc-900 rounded-2xl p-4 cursor-pointer hover:border-teal-850 hover:bg-zinc-900/30 transition-all shadow-xl space-y-3"
            >
              <div className="flex justify-between items-center">
                <span className="p-2 bg-teal-950/20 rounded-xl text-teal-400 border border-teal-900/20">
                  <CreditCard className="w-4 h-4" />
                </span>
                <span className="text-[9px] text-teal-400 font-mono">Faturamento</span>
              </div>
              <div className="leading-none pt-1">
                <p className="text-2xl font-black font-mono text-teal-400">R$ {receitaMensal.toLocaleString("pt-BR", { minimumFractionDigits: 0 })}</p>
                <p className="text-[10px] font-black text-zinc-400 uppercase tracking-widest mt-1">Receita Mensal</p>
              </div>
            </div>

            {/* KPI 6: Mensalidades Pendentes */}
            <div 
              onClick={() => setActiveBottomTab("financeiro")}
              className="bg-zinc-950 border border-zinc-900 rounded-2xl p-4 cursor-pointer hover:border-amber-500 hover:bg-zinc-900/30 transition-all shadow-xl space-y-3"
            >
              <div className="flex justify-between items-center">
                <span className="p-2 bg-amber-950/30 rounded-xl text-amber-400 border border-amber-900/20">
                  <CreditCard className="w-4 h-4" />
                </span>
                <span className="text-[8px] bg-amber-950 text-amber-450 px-1.5 rounded-full font-mono font-bold">{mensalidadesPendentesCount} refs</span>
              </div>
              <div className="leading-none pt-1">
                <p className="text-2xl font-black font-mono text-amber-400">R$ {mensalidadesPendentesValor.toLocaleString("pt-BR", { minimumFractionDigits: 0 })}</p>
                <p className="text-[10px] font-black text-zinc-400 uppercase tracking-widest mt-1">Mensalidades Pendentes</p>
              </div>
            </div>

            {/* KPI 7: Mensalidades Atrasadas */}
            <div 
              onClick={() => setActiveBottomTab("financeiro")}
              className="bg-zinc-950 border border-zinc-900 rounded-2xl p-4 cursor-pointer hover:border-rose-850 hover:bg-zinc-900/30 transition-all shadow-xl space-y-3"
            >
              <div className="flex justify-between items-center">
                <span className="p-2 bg-rose-950/30 rounded-xl text-rose-500 border border-rose-900/20">
                  <AlertTriangle className="w-4 h-4" />
                </span>
                <span className="text-[8px] bg-rose-950 text-rose-400 px-1.5 rounded-full font-mono font-bold">{mensalidadesAtrasadasCount} atrasos</span>
              </div>
              <div className="leading-none pt-1">
                <p className="text-2xl font-black font-mono text-rose-500 font-bold">R$ {mensalidadesAtrasadasValor.toLocaleString("pt-BR", { minimumFractionDigits: 0 })}</p>
                <p className="text-[10px] font-black text-zinc-400 uppercase tracking-widest mt-1">Mensalidades Atrasadas</p>
              </div>
            </div>

            {/* KPI 8: Próximos Exames */}
            <div 
              onClick={() => setActiveBottomTab("graduacoes")}
              className="bg-zinc-950 border border-zinc-900 rounded-2xl p-4 cursor-pointer hover:border-indigo-850 hover:bg-zinc-900/30 transition-all shadow-xl space-y-3"
            >
              <div className="flex justify-between items-center">
                <span className="p-2 bg-indigo-950/20 rounded-xl text-indigo-400 border border-indigo-900/20">
                  <Award className="w-4 h-4" />
                </span>
                <span className="text-[9px] text-indigo-400 font-mono">Agendados</span>
              </div>
              <div className="leading-none pt-1">
                <p className="text-2xl font-black font-mono text-purple-400">{proximosExamesValor}</p>
                <p className="text-[10px] font-black text-zinc-400 uppercase tracking-widest mt-1">Próximos Exames</p>
              </div>
            </div>

            {/* KPI 9: Últimas Graduações */}
            <div 
              onClick={() => setActiveBottomTab("graduacoes")}
              className="bg-zinc-950 border border-zinc-900 rounded-2xl p-4 cursor-pointer hover:border-violet-850 hover:bg-zinc-900/30 transition-all shadow-xl space-y-3"
            >
              <div className="flex justify-between items-center">
                <span className="p-2 bg-violet-950/20 rounded-xl text-violet-400 border border-violet-900/20">
                  <Award className="w-4 h-4" />
                </span>
                <span className="text-[9px] text-violet-400 font-mono">Associação</span>
              </div>
              <div className="leading-none pt-1">
                <p className="text-2xl font-black font-mono text-amber-500">{ultimasGraduacoesValor}</p>
                <p className="text-[10px] font-black text-zinc-400 uppercase tracking-widest mt-1">Últimas Graduações</p>
              </div>
            </div>

          </div>

          {/* List of upcoming belt examinations */}
          <div className="bg-zinc-950 border border-zinc-900 p-4 rounded-2xl space-y-3">
            <div className="flex justify-between items-center border-b border-zinc-900 pb-2">
              <h4 className="text-xs font-black uppercase text-amber-500 tracking-wider font-mono">Cronograma de Exames e Promoções Técnicas</h4>
              <span className="text-[9px] font-mono text-zinc-500">{exames.length} registros totais</span>
            </div>
            {exames.length === 0 ? (
              <p className="text-[11px] text-zinc-550 py-2 font-mono">Sem exames de faixas cadastrados no Firestore.</p>
            ) : (
              <div className="space-y-1.5 max-h-[160px] overflow-y-auto">
                {exames.map((ex) => {
                  const s = alunos.find(a => a.id === ex.alunoId);
                  return (
                    <div key={ex.id} className="flex justify-between items-center p-2 bg-[#101011] border border-zinc-900 rounded-xl text-xs font-mono">
                      <div>
                        <p className="font-bold text-white uppercase">{s?.nome || ex.alunoNome || "Ficha Registrada"}</p>
                        <p className="text-[9px] text-zinc-500">Nota Téc: {ex.notaTecnica} • Nota Teor: {ex.notaTeorica} • Aval: {ex.avaliador || "Décio"}</p>
                      </div>
                      <div className="text-right">
                        <span className="inline-block px-2 py-0.5 rounded-full bg-violet-950/60 border border-violet-900 text-purple-400 text-[9px] font-bold">
                          {ex.graduacaoPretendida}
                        </span>
                        <p className="text-[9px] text-zinc-400 mt-0.5 font-bold">{ex.dataExame}</p>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>

        </div>
      ) : activeRole === "INSTRUTOR" ? (

        /* 2. SE FOR INSTRUTOR - PAINEL SIMPLIFICADO (APENAS TURMAS DE HOJE, CHAMADA RÁPIDA E ALUNOS DAS TURMAS) */
        <div className="space-y-4 font-sans text-left" id="painel-instrutor-hoje">
          <section className="bg-zinc-950 border border-red-900/50 rounded-2xl p-4 sm:p-5 space-y-4 shadow-xl">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-zinc-900 pb-3">
              <div>
                <span className="text-[10px] font-mono uppercase tracking-widest text-amber-500 font-bold block">
                  Painel do Instrutor · Hoje
                </span>
                <h3 className="text-base sm:text-lg font-black text-white tracking-tight">
                  Minhas Turmas de Hoje ({formatarDataBR(hojeIso)} · {diaHojeInfo.curto})
                </h3>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={() => (onIrParaAulas ? onIrParaAulas() : setActiveBottomTab("aulas"))}
                  className="min-h-[40px] px-4 py-2 rounded-xl bg-amber-500 hover:bg-amber-400 text-black text-xs font-black uppercase tracking-wider flex items-center gap-1.5 cursor-pointer transition-colors"
                >
                  <ClipboardCheck className="w-4 h-4" />
                  Fazer Chamada Rápida
                </button>
                <button
                  type="button"
                  onClick={() => setActiveBottomTab("alunos")}
                  className="min-h-[40px] px-3.5 py-2 rounded-xl bg-zinc-900 hover:bg-zinc-800 border border-zinc-800 text-zinc-200 text-xs font-bold flex items-center gap-1.5 cursor-pointer transition-colors"
                >
                  <Users className="w-4 h-4 text-sky-400" />
                  Meus Alunos ({alunos.length})
                </button>
              </div>
            </div>

            {centralFeedback && (
              <div
                className={`p-2.5 rounded-xl border text-xs font-mono flex items-center justify-between gap-2 animate-fadeIn ${
                  centralFeedback.type === "success"
                    ? "bg-emerald-950/60 border-emerald-800 text-emerald-300"
                    : "bg-red-950/60 border-red-800 text-red-300"
                }`}
              >
                <span className="flex items-center gap-1.5">
                  <CheckCircle2 className="w-4 h-4 shrink-0" />
                  {centralFeedback.text}
                </span>
                <button
                  type="button"
                  onClick={() => setCentralFeedback(null)}
                  className="text-zinc-400 hover:text-white"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              </div>
            )}

            <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
              {/* BLOCO 1: TURMAS DE HOJE DO INSTRUTOR */}
              <div className="lg:col-span-6 bg-black/60 border border-zinc-900 rounded-xl p-3.5 space-y-2.5">
                <div className="flex items-center justify-between gap-2 border-b border-zinc-900 pb-2">
                  <div className="flex items-center gap-1.5">
                    <Calendar className="w-4 h-4 text-amber-500" />
                    <h4 className="text-[11px] font-black uppercase tracking-wider text-amber-400 font-mono">
                      Turmas de Hoje
                    </h4>
                  </div>
                  <span className="px-2 py-0.5 rounded-full bg-amber-950/60 border border-amber-800/70 text-[10px] font-mono font-black text-amber-300">
                    {aulasDeHoje.length} {aulasDeHoje.length === 1 ? "turma" : "turmas"}
                  </span>
                </div>

                {aulasDeHoje.length === 0 ? (
                  <p className="text-xs text-zinc-400 py-6 text-center font-mono">
                    Você não possui turmas programadas para hoje ({diaHojeInfo.completo}).
                  </p>
                ) : (
                  <div className="space-y-2 max-h-64 overflow-y-auto pr-0.5">
                    {aulasDeHoje.map((t) => {
                      const h = extrairInicioFimHorario(t.horario);
                      const emAndamento = h.valido && minutosAgora >= h.inicioMin && minutosAgora <= h.fimMin;
                      const encerrada = h.valido && h.fimMin < minutosAgora;
                      const confirmadosNaAula = presencas.filter(
                        (p) =>
                          p.data === hojeIso &&
                          isPresencaValidaRealizada(p.status) &&
                          (p.turmaId === t.id || (!p.turmaId && p.horario === t.horario))
                      ).length;

                      return (
                        <div
                          key={t.id}
                          className={`p-3 rounded-xl border flex flex-col sm:flex-row sm:items-center justify-between gap-2.5 ${
                            emAndamento
                              ? "bg-emerald-950/20 border-emerald-800/60"
                              : "bg-zinc-950 border-zinc-900"
                          }`}
                        >
                          <div className="min-w-0 space-y-0.5">
                            <div className="flex items-center gap-1.5 flex-wrap">
                              <span className="text-xs font-bold text-white truncate">
                                {extrairModalidadeLimpa(t)}
                              </span>
                              {emAndamento && (
                                <span className="px-1.5 py-0.5 rounded bg-emerald-950 text-emerald-400 border border-emerald-800 text-[9px] font-mono font-black uppercase">
                                  Agora
                                </span>
                              )}
                              {encerrada && (
                                <span className="px-1.5 py-0.5 rounded bg-zinc-900 text-zinc-400 border border-zinc-800 text-[9px] font-mono uppercase">
                                  Encerrada
                                </span>
                              )}
                            </div>
                            <p className="text-[11px] font-mono text-zinc-400 truncate">
                              {t.horario} · {confirmadosNaAula} presente(s) hoje
                            </p>
                          </div>
                          <div className="flex items-center gap-1.5 shrink-0">
                            <button
                              type="button"
                              onClick={() => setTurmaModalHoje(t)}
                              className="px-2.5 py-1.5 rounded-lg bg-zinc-900 hover:bg-zinc-800 border border-zinc-800 text-zinc-200 text-[10px] font-bold cursor-pointer"
                            >
                              Ver aula
                            </button>
                            <button
                              type="button"
                              onClick={() => (onIrParaAulas ? onIrParaAulas(t.id) : setActiveBottomTab("aulas"))}
                              className="px-3 py-1.5 rounded-lg bg-red-800 hover:bg-red-700 text-white text-[10px] font-black uppercase tracking-wider cursor-pointer"
                            >
                              Chamada
                            </button>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>

              {/* BLOCO 2: PRESENÇAS PENDENTES E CHAMADA RÁPIDA */}
              <div className="lg:col-span-6 bg-black/60 border border-zinc-900 rounded-xl p-3.5 space-y-2.5">
                <div className="flex items-center justify-between gap-2 border-b border-zinc-900 pb-2">
                  <div className="flex items-center gap-1.5">
                    <ClipboardCheck className="w-4 h-4 text-emerald-400" />
                    <h4 className="text-[11px] font-black uppercase tracking-wider text-emerald-400 font-mono">
                      Check-ins Pendentes
                    </h4>
                  </div>
                  <button
                    type="button"
                    onClick={() => (onIrParaPresencas ? onIrParaPresencas("PENDING") : setActiveBottomTab("presencas"))}
                    className="px-2 py-0.5 rounded-full bg-red-950/70 hover:bg-red-900/70 border border-red-800/70 text-[10px] font-mono font-black text-red-300 cursor-pointer"
                  >
                    {presencasPendentesHoje.length} {presencasPendentesHoje.length === 1 ? "pendente" : "pendentes"} ↗
                  </button>
                </div>

                {presencasPendentesHoje.length === 0 ? (
                  <div className="py-6 text-center space-y-2">
                    <p className="text-xs text-emerald-400/90 font-mono">
                      Nenhum check-in pendente das suas turmas.
                    </p>
                    <button
                      type="button"
                      onClick={() => setActiveBottomTab("presencas")}
                      className="px-3 py-1.5 rounded-lg bg-zinc-900 hover:bg-zinc-800 border border-zinc-800 text-[11px] font-bold text-amber-400 cursor-pointer"
                    >
                      Abrir Chamada Rápida
                    </button>
                  </div>
                ) : (
                  <div className="space-y-2 max-h-64 overflow-y-auto pr-0.5">
                    {presencasPendentesHoje.map((p) => {
                      const alunoRel = alunos.find((a) => a.id === p.alunoId);
                      const turmaRel = turmas.find((t) => t.id === p.turmaId);
                      return (
                        <div
                          key={p.id}
                          className="p-2.5 rounded-xl bg-zinc-950 border border-zinc-900 flex items-center justify-between gap-2"
                        >
                          <div className="min-w-0">
                            {alunoRel && onAbrirFichaAluno ? (
                              <button
                                type="button"
                                onClick={() => onAbrirFichaAluno(alunoRel)}
                                className="text-xs font-bold text-white hover:text-amber-400 hover:underline truncate text-left cursor-pointer block"
                              >
                                {p.alunoNome || alunoRel.nome}
                              </button>
                            ) : (
                              <span className="text-xs font-bold text-white truncate block">
                                {p.alunoNome || alunoRel?.nome || "Aluno"}
                              </span>
                            )}
                            <p className="text-[10px] font-mono text-zinc-400 truncate">
                              {formatarDataBR(p.data)} · {p.modalidade || turmaRel?.nomeEstilo || "Aula"}
                            </p>
                          </div>
                          <button
                            type="button"
                            disabled={approvingId === p.id || !onAprovarPresenca}
                            onClick={() => handleQuickApprovePresenca(p.id, p.alunoNome || alunoRel?.nome)}
                            className="px-3 py-1.5 rounded-lg bg-emerald-800 hover:bg-emerald-700 disabled:opacity-50 text-white text-[10px] font-black uppercase tracking-wider cursor-pointer shrink-0 flex items-center gap-1"
                          >
                            <Check className="w-3 h-3" />
                            {approvingId === p.id ? "Salvando..." : "Aprovar"}
                          </button>
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>
            </div>

            {/* BLOCO 3: ALUNOS DAS TURMAS DO INSTRUTOR */}
            <div className="bg-black/60 border border-zinc-900 rounded-xl p-3.5 space-y-2.5">
              <div className="flex items-center justify-between gap-2 border-b border-zinc-900 pb-2">
                <div className="flex items-center gap-1.5">
                  <Users className="w-4 h-4 text-sky-400" />
                  <h4 className="text-[11px] font-black uppercase tracking-wider text-sky-400 font-mono">
                    Alunos das Minhas Turmas ({alunos.length})
                  </h4>
                </div>
                <button
                  type="button"
                  onClick={() => setActiveBottomTab("alunos")}
                  className="text-[10px] font-mono font-bold text-sky-300 hover:underline cursor-pointer"
                >
                  Ver todos ↗
                </button>
              </div>

              {alunos.length === 0 ? (
                <p className="text-xs text-zinc-500 py-4 text-center font-mono">
                  Nenhum aluno vinculado às suas turmas no momento.
                </p>
              ) : (
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2 max-h-60 overflow-y-auto pr-0.5">
                  {alunos.slice(0, 12).map((al) => (
                    <button
                      key={al.id}
                      type="button"
                      onClick={() => onAbrirFichaAluno && onAbrirFichaAluno(al)}
                      className="p-2.5 rounded-xl bg-zinc-950 hover:bg-zinc-900 border border-zinc-900 hover:border-zinc-700 flex items-center justify-between gap-2 text-left cursor-pointer transition-colors"
                    >
                      <div className="min-w-0">
                        <p className="text-xs font-bold text-white truncate">{al.nome}</p>
                        <p className="text-[10px] font-mono text-zinc-400 truncate">
                          {al.modalidade || "Kung Fu"} · {al.graduacao || "Branca"}
                        </p>
                      </div>
                      <Eye className="w-3.5 h-3.5 text-zinc-400 shrink-0" />
                    </button>
                  ))}
                </div>
              )}
            </div>
          </section>
        </div>
      ) : (
        
        /* 3. SE FOR ALUNO REGULAR - PAINEL DO ALUNO */
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4" id="student-dashboard-panels">
          <div className="col-span-1 md:col-span-2 bg-[#0d0d0e]/60 border border-zinc-900 rounded-3xl p-5.5 text-left space-y-4">
            <div className="space-y-1">
              <span className="text-[9px] font-black tracking-widest text-amber-500 uppercase font-mono bg-amber-950/20 border border-amber-900/40 px-2.5 py-0.5 rounded-full inline-block">
                Área Geral do Aluno
              </span>
              <h2 className="text-xl font-black text-white mt-1">
                Olá, <span className="text-red-500 uppercase">{defaultStudent?.nome || "Membro"}</span>!
              </h2>
              <p className="text-xs text-zinc-400 leading-normal">
                Graduação <strong className="text-amber-400">{defaultStudent?.graduacao || "Preparatória - Branca"}</strong> na modalidade <strong className="text-zinc-200">{defaultStudent?.modalidade || "Kung Fu"}</strong>. Seu status financeiro:{" "}
                <span className={`font-black uppercase text-[10px] ${defaultStudent?.statusFinanceiro && defaultStudent.statusFinanceiro.toUpperCase() === "EM DIA" ? "text-emerald-400" : "text-rose-500"}`}>
                  {defaultStudent?.statusFinanceiro || "Regular"}
                </span>
              </p>
            </div>

            <div className="grid grid-cols-3 gap-3">
              <div className="bg-zinc-950/50 p-3 rounded-2xl border border-zinc-900">
                <p className="text-[8px] text-zinc-500 font-mono uppercase tracking-wider">Status Check-in</p>
                <p className="text-[10px] font-black font-sans text-zinc-200 mt-1 truncate">{currentCheckinStatus}</p>
              </div>
              <div className="bg-zinc-950/50 p-3 rounded-2xl border border-zinc-900">
                <p className="text-[8px] text-zinc-500 font-mono uppercase tracking-wider">Último Treino</p>
                <p className="text-[10px] font-mono font-bold text-amber-500 mt-1">{lastPresence}</p>
              </div>
              <div className="bg-zinc-950/50 p-3 rounded-2xl border border-zinc-900">
                <p className="text-[8px] text-zinc-500 font-mono uppercase tracking-wider">Frequência Mensal</p>
                <p className="text-[10px] font-mono font-black text-emerald-400 mt-1">{attendanceRate}%</p>
              </div>
            </div>

            {handleStudentCheckin && (
              <div className="pt-2.5 space-y-2">
                <button
                  onClick={() => {
                    setTurmaPreSelecionadaCheckin(undefined);
                    setModalCheckinAlunoAberto(true);
                  }}
                  disabled={(defaultStudent?.status || "").toUpperCase().trim() === "INATIVO"}
                  className={`w-full text-white font-black text-xs tracking-wider uppercase py-3 rounded-2xl transition-all flex items-center justify-center gap-2 border cursor-pointer ${
                    (defaultStudent?.status || "").toUpperCase().trim() === "INATIVO"
                      ? "bg-zinc-800 border-zinc-700 text-zinc-500 opacity-60 cursor-not-allowed shadow-none"
                      : "bg-red-850 hover:bg-red-800 border-red-750/30 shadow-[0_4px_12px_rgba(153,27,27,0.3)]"
                  }`}
                >
                  ⚡ Solicitar Presença de Hoje
                </button>
                {studentStatusMsg && (
                  <p className="text-[10px] text-teal-400 font-bold font-mono text-center bg-teal-950/15 p-2 rounded-xl border border-teal-900/30 animate-fadeIn leading-snug">
                    {studentStatusMsg}
                  </p>
                )}
              </div>
            )}
          </div>

          {/* Carteirinha Digital */}
          <div className="bg-gradient-to-br from-red-900 via-red-950 to-black border-2 border-amber-500/30 p-5 rounded-3xl text-left relative overflow-hidden shadow-2xl space-y-4" id="digital-membership-card">
            <div className="absolute top-0 right-0 w-32 h-32 bg-amber-500/10 rounded-full filter blur-xl pointer-events-none"></div>
            
            <div className="flex justify-between items-start">
              <div className="flex items-center gap-2">
                <EagleClawLogo className="w-12 h-12" />
                <div className="leading-tight">
                  <span className="text-[11px] font-black tracking-widest text-amber-400 uppercase font-sans">GARRA DE ÁGUIA</span>
                  <p className="text-[8px] text-zinc-400 font-mono tracking-widest leading-none">MEMBRO ACADEMIA</p>
                </div>
              </div>
              <span className="px-2 py-0.5 rounded bg-amber-500 text-black text-[7px] uppercase font-black tracking-widest">
                ATIVO
              </span>
            </div>

            <div className="grid grid-cols-3 gap-2 pt-2 items-center">
              <div className="col-span-2 space-y-2">
                <div>
                  <p className="text-[9px] text-zinc-400 font-mono uppercase tracking-wider leading-none">Aluno</p>
                  <p className="text-sm font-black text-white">{defaultStudent?.nome}</p>
                </div>
                <div className="grid grid-cols-2 gap-1.5">
                  <div>
                    <p className="text-[8px] text-zinc-400 font-mono uppercase leading-none">Matrícula</p>
                    <p className="text-[11px] font-mono font-bold text-zinc-100">{defaultStudent?.id}</p>
                  </div>
                  <div>
                    <p className="text-[8px] text-zinc-400 font-mono uppercase leading-none">Graduação</p>
                    <p className="text-[11px] font-bold text-amber-400">{defaultStudent?.graduacao || "Preparatória - Branca"}</p>
                  </div>
                </div>
              </div>

              {/* simulated qr */}
              <div className="col-span-1 bg-zinc-950 p-2 border border-zinc-800 rounded-xl flex items-center justify-center">
                <svg className="w-14 h-14 text-white" viewBox="0 0 24 24" fill="currentColor">
                  <path d="M2 2h6v6H2V2zm2 2v2h2V4H4zm1 1h1v1H5V5zM16 2h6v6h-6V2zm2 2v2h2V4h-2zm-1 4h1v1h-1V8zm-2-6h1v1h-1V2zM2 16h6v6H2v-6zm2 2v2h2v-2H4zm14-2h4v6h-4v-6zm2 2v2h-1v-2h1zM11 2h2v2h-2V2zm0 4h2v2h-2V6zm2 5h-2v2h2v-2zm-3-1H8v2h2v-2zm1 4v2h-2v-2h2zm4-3h2v2h-2v-2zm3 1h1v2h-2v-1h1v-1z" />
                </svg>
              </div>
            </div>
          </div>

          {/* Attendance visual progress */}
          <div className="bg-zinc-950 border border-zinc-900 p-5 rounded-3xl text-left space-y-3.5 flex flex-col justify-between" id="student-attendance-progress">
            <div className="flex items-center gap-2">
              <Award className="w-5 h-5 text-red-500" />
              <div className="leading-tight">
                <h4 className="text-xs font-black uppercase text-zinc-200">Frequência de Aulas</h4>
                <p className="text-[10px] text-zinc-500 font-sans">Aprovadas pela Administração</p>
              </div>
            </div>

            <div className="flex items-center gap-4 py-2">
              <div className="relative w-16 h-16 rounded-full border-4 border-zinc-900 border-t-red-650 flex items-center justify-center font-mono text-sm font-black text-white">
                <span>{attendanceRate}%</span>
              </div>
              <div className="text-xs space-y-1 text-zinc-400 leading-normal font-sans">
                <p>Status Financeiro: <span className={`font-bold ${
                  ["EM DIA", "ISENTO"].includes((defaultStudent?.statusFinanceiro || "").toUpperCase())
                    ? "text-emerald-400"
                    : "text-rose-500"
                }`}>{defaultStudent?.statusFinanceiro || "PENDENTE"}</span></p>
                <p>Presenças Confirmadas: <strong className="text-white">{studentPresApproved.length} aulas</strong></p>
                <p className="text-[10px] text-amber-500 font-semibold">Exame de Grau requer frequência ativa.</p>
              </div>
            </div>
          </div>

          {/* Minha Turma & Grade */}
          <div className="bg-zinc-950 border border-zinc-900 p-5 rounded-3xl text-left space-y-3 flex flex-col justify-between" id="student-turma-grade-card">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <CalendarDays className="w-5 h-5 text-amber-500" />
                <div>
                  <h4 className="text-xs font-black uppercase text-zinc-200">Treinos &amp; Grade de Hoje</h4>
                  <p className="text-[10px] text-zinc-500 font-sans">Sem turma fixa · Treino livre em qualquer aula</p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setActiveBottomTab("presencas")}
                className="text-[10px] font-mono font-bold text-amber-400 hover:underline cursor-pointer"
              >
                Ver grade completa ↗
              </button>
            </div>

            {/* Lista das aulas de hoje para o aluno */}
            <div className="space-y-1.5">
              {aulasDeHoje.length === 0 ? (
                <div className="bg-black/50 border border-zinc-900 rounded-2xl p-3.5 text-xs text-zinc-400">
                  Hoje ({diaHojeInfo.completo}) não há aulas regulares na grade. Consulte a grade completa para ver os treinos da semana.
                </div>
              ) : (
                <div className="space-y-1.5">
                  <p className="text-[10px] font-mono font-bold text-zinc-400 uppercase">Aulas de Hoje ({diaHojeInfo.curto}):</p>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                    {aulasDeHoje.map((t) => {
                      const modLimpa = extrairModalidadeLimpa(t);
                      return (
                        <div
                          key={t.id}
                          onClick={() => {
                            setTurmaPreSelecionadaCheckin(t.id);
                            setModalCheckinAlunoAberto(true);
                          }}
                          className="bg-black/60 hover:bg-zinc-900 border border-zinc-900 hover:border-red-900/60 rounded-xl p-2.5 transition-all cursor-pointer flex items-center justify-between gap-2"
                        >
                          <div className="min-w-0">
                            <p className="font-bold text-white text-xs truncate">{modLimpa}</p>
                            <p className="text-[10.5px] font-mono text-amber-400">{t.horario}</p>
                            <p className="text-[9.5px] text-zinc-500 truncate">Instrutor: {t.instrutorNome || "Professor"}</p>
                          </div>
                          <span className="shrink-0 text-[10px] font-mono font-bold px-2 py-1 rounded bg-red-950 text-red-300 border border-red-900/60">
                            Check-in ⚡
                          </span>
                        </div>
                      );
                    })}
                  </div>
                </div>
              )}
            </div>
          </div>

          {/* Minhas Mensalidades (Resumo exclusivo do aluno) */}
          <div className="bg-zinc-950 border border-zinc-900 p-5 rounded-3xl text-left space-y-3 flex flex-col justify-between" id="student-mensalidades-summary">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <CreditCard className="w-5 h-5 text-emerald-400" />
                <div>
                  <h4 className="text-xs font-black uppercase text-zinc-200">Minhas Mensalidades</h4>
                  <p className="text-[10px] text-zinc-500 font-sans">Acompanhamento financeiro pessoal</p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setActiveBottomTab("relatorios")}
                className="text-[10px] font-mono font-bold text-emerald-400 hover:underline cursor-pointer"
              >
                Abrir mensalidades ↗
              </button>
            </div>

            {(() => {
              const minhasMensalidades = pagamentos
                .filter((p) => p.alunoId === studentId)
                .sort((a, b) => obterDataVencimento(b).localeCompare(obterDataVencimento(a)));
              const emAberto = minhasMensalidades.filter((p) => !isMensalidadePaga(p) && !isMensalidadeIsenta(p));
              const vencidas = emAberto.filter((p) => isMensalidadeVencida(p, hojeIso));
              const proxima = emAberto[0] || minhasMensalidades[0];

              return minhasMensalidades.length === 0 ? (
                <p className="text-xs text-zinc-400 bg-black/50 border border-zinc-900 rounded-2xl p-3.5">
                  Nenhuma mensalidade lançada para sua matrícula até o momento.
                </p>
              ) : (
                <div className="bg-black/50 border border-zinc-900 rounded-2xl p-3.5 space-y-1.5 text-xs">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-zinc-400 font-mono text-[11px]">
                      {vencidas.length > 0
                        ? `${vencidas.length} vencida(s)`
                        : emAberto.length > 0
                        ? `${emAberto.length} em aberto`
                        : "Tudo em dia"}
                    </span>
                    <span className="font-mono font-bold text-white">
                      {proxima ? `Comp. ${obterCompetencia(proxima) || "-"}` : ""}
                    </span>
                  </div>
                  {proxima && (
                    <p className="text-[11px] font-mono text-zinc-300">
                      Vencimento: {obterDataVencimento(proxima) ? formatarDataBR(obterDataVencimento(proxima)) : "-"} ·{" "}
                      <strong className="text-amber-400">R$ {obterValorPrevisto(proxima).toFixed(2)}</strong>
                    </p>
                  )}
                </div>
              );
            })()}
          </div>

          {/* Mensagens Recebidas */}
          <div className="col-span-1 md:col-span-2 bg-zinc-950 border border-zinc-900 p-5 rounded-3xl text-left space-y-3" id="student-mensagens-recebidas">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <MessageSquare className="w-4 h-4 text-sky-400" />
                <h4 className="text-xs font-black uppercase text-zinc-200">Mensagens Recebidas</h4>
              </div>
              <span className="text-[10px] font-mono text-zinc-500">
                {(defaultStudent?.mensagensEnviadas || []).length} registro(s)
              </span>
            </div>

            {(!defaultStudent?.mensagensEnviadas || defaultStudent.mensagensEnviadas.length === 0) ? (
              <p className="text-xs text-zinc-500 font-mono py-2">
                Você ainda não recebeu avisos individuais da academia.
              </p>
            ) : (
              <div className="space-y-2 max-h-56 overflow-y-auto pr-0.5">
                {[...(defaultStudent.mensagensEnviadas || [])]
                  .sort((a, b) => (b.enviadoEm || "").localeCompare(a.enviadoEm || ""))
                  .map((msg) => (
                    <div
                      key={msg.id}
                      className="p-3 rounded-2xl bg-black/50 border border-zinc-900 space-y-1 text-xs"
                    >
                      <div className="flex items-center justify-between gap-2">
                        <div className="flex items-center gap-1.5 min-w-0">
                          <span className="font-bold text-sky-300 truncate">{msg.titulo || "Aviso da Academia"}</span>
                          <span className="px-1.5 py-0.5 rounded bg-zinc-900 border border-zinc-800 text-[9px] font-mono text-zinc-400 shrink-0">
                            {msg.canal === "WHATSAPP" ? "WhatsApp" : "Portal"}
                          </span>
                        </div>
                        <span className="text-[10px] font-mono text-zinc-500 shrink-0">
                          {msg.enviadoEm ? formatarDataBR(msg.enviadoEm.slice(0, 10)) : ""}
                        </span>
                      </div>
                      <p className="text-zinc-300 leading-relaxed whitespace-pre-line">{msg.mensagem}</p>
                    </div>
                  ))}
              </div>
            )}
          </div>
        </div>
      )}

      {/* 4. MURAL DE AVISOS GERAL */}
      <div className="bg-[#141414] border border-zinc-900/60 p-4.5 rounded-2xl text-left space-y-2" id="dashboard-bulletin-board">
        <h4 className="text-xs font-black uppercase text-amber-500 tracking-wider flex items-center gap-1.5 font-sans">
          <Flame className="w-4 h-4 text-red-600 animate-pulse fill-red-800" />
          Mural de Avisos - Praia Grande
        </h4>
        <p className="text-xs text-zinc-350 font-sans leading-relaxed">
          {config.avisoMural || "Treino tradicional às segundas e quartas na academia."}
        </p>
      </div>

      {/* MODAL RÁPIDO DA TURMA / AULA DE HOJE (SEM SAIR DO DASHBOARD) */}
      {turmaModalHoje && (
        <div className="fixed inset-0 z-50 bg-black/80 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="bg-zinc-950 border border-zinc-800 rounded-2xl max-w-lg w-full max-h-[85vh] overflow-hidden flex flex-col text-left shadow-2xl animate-fadeIn">
            <div className="p-4 border-b border-zinc-900 bg-[#121212] flex items-center justify-between gap-3">
              <div>
                <span className="text-[9px] font-mono uppercase tracking-wider text-amber-400 font-bold">
                  Turma / Aula de Hoje ({formatarDataBR(hojeIso)})
                </span>
                <h4 className="text-sm font-black text-white uppercase">
                  {extrairModalidadeLimpa(turmaModalHoje)} · {turmaModalHoje.horario}
                </h4>
                <p className="text-[10px] text-zinc-400 font-mono">
                  {turmaModalHoje.nomeEstilo} · Instrutor: {turmaModalHoje.instrutorNome || "Professor"}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setTurmaModalHoje(null)}
                className="p-1.5 rounded-lg bg-zinc-900 hover:bg-zinc-800 text-zinc-400 hover:text-white cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="p-4 overflow-y-auto space-y-3 flex-1">
              {(() => {
                const registrosHojeAula = alunos
                  .map((al) => {
                    const reg = buscarPresencaNaAula(al.id, hojeIso, turmaModalHoje, presencas);
                    return reg ? { aluno: al, reg } : null;
                  })
                  .filter(Boolean) as { aluno: Aluno; reg: Presenca }[];

                const confirmados = registrosHojeAula.filter((r) => isPresencaValidaRealizada(r.reg.status));
                const pendentes = registrosHojeAula.filter((r) => isPresencaPendente(r.reg.status));

                return (
                  <>
                    <div className="grid grid-cols-2 gap-2.5 text-center font-mono">
                      <div className="bg-emerald-950/20 border border-emerald-900/50 rounded-xl p-2.5">
                        <span className="text-[9px] uppercase text-zinc-400 block">Confirmados hoje</span>
                        <span className="text-lg font-black text-emerald-400">{confirmados.length}</span>
                      </div>
                      <div className="bg-amber-950/20 border border-amber-900/50 rounded-xl p-2.5">
                        <span className="text-[9px] uppercase text-zinc-400 block">Pendentes na aula</span>
                        <span className="text-lg font-black text-amber-400">{pendentes.length}</span>
                      </div>
                    </div>

                    {registrosHojeAula.length === 0 ? (
                      <p className="text-xs text-zinc-500 font-mono text-center py-6">
                        Ainda não há presenças registradas nesta aula hoje.
                      </p>
                    ) : (
                      <div className="space-y-1.5">
                        {registrosHojeAula.map(({ aluno, reg }) => {
                          const pendente = isPresencaPendente(reg.status);
                          const presente = isPresencaValidaRealizada(reg.status);
                          return (
                            <div
                              key={reg.id}
                              className="p-2.5 rounded-xl bg-black/50 border border-zinc-900 flex items-center justify-between gap-2 text-xs"
                            >
                              <div className="min-w-0">
                                <p className="font-bold text-white truncate">{aluno.nome}</p>
                                <p className="text-[10px] font-mono text-zinc-400">
                                  {presente ? "Presença confirmada" : pendente ? "Check-in pendente" : reg.status}
                                </p>
                              </div>
                              <div className="flex items-center gap-1.5 shrink-0">
                                {onAbrirFichaAluno && (
                                  <button
                                    type="button"
                                    onClick={() => {
                                      setTurmaModalHoje(null);
                                      onAbrirFichaAluno(aluno);
                                    }}
                                    className="px-2 py-1 rounded-lg bg-zinc-900 hover:bg-zinc-800 border border-zinc-800 text-[10px] text-zinc-200 cursor-pointer"
                                  >
                                    Ficha
                                  </button>
                                )}
                                {pendente && onAprovarPresenca && (
                                  <button
                                    type="button"
                                    disabled={approvingId === reg.id}
                                    onClick={() => handleQuickApprovePresenca(reg.id, aluno.nome)}
                                    className="px-2.5 py-1 rounded-lg bg-emerald-800 hover:bg-emerald-700 text-white text-[10px] font-bold cursor-pointer"
                                  >
                                    {approvingId === reg.id ? "..." : "Aprovar"}
                                  </button>
                                )}
                              </div>
                            </div>
                          );
                        })}
                      </div>
                    )}
                  </>
                );
              })()}
            </div>

            <div className="p-3.5 border-t border-zinc-900 bg-[#121212] flex items-center justify-between gap-2">
              <button
                type="button"
                onClick={() => setTurmaModalHoje(null)}
                className="px-3 py-2 rounded-xl bg-zinc-900 hover:bg-zinc-800 text-zinc-300 text-xs font-bold cursor-pointer"
              >
                Fechar
              </button>
              <button
                type="button"
                onClick={() => {
                  const tId = turmaModalHoje.id;
                  setTurmaModalHoje(null);
                  if (onIrParaAulas) onIrParaAulas(tId);
                  else setActiveBottomTab("aulas");
                }}
                className="px-3.5 py-2 rounded-xl bg-red-800 hover:bg-red-700 text-white text-xs font-black uppercase tracking-wider cursor-pointer"
              >
                Abrir Chamada Completa
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Modal de Escolha de Aula de Hoje para o Aluno (inclusive TotalPass e Avulso) */}
      {activeRole === "ALUNO" && (
        <ModalCheckinAluno
          isOpen={modalCheckinAlunoAberto}
          onClose={() => setModalCheckinAlunoAberto(false)}
          aluno={defaultStudent}
          turmas={turmas && turmas.length > 0 ? turmas : INITIAL_TURMAS}
          presencas={presencas}
          initialTurmaId={turmaPreSelecionadaCheckin}
          onConfirmarCheckin={async (dados) => {
            if (onSolicitarPresencaComAula) {
              await onSolicitarPresencaComAula(dados);
            } else if (handleStudentCheckin) {
              await handleStudentCheckin();
            }
          }}
        />
      )}

    </div>
  );
}
