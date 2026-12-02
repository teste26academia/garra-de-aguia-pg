import React, { useState } from "react";
import { 
  Smartphone, 
  Calendar, 
  Clock, 
  Edit3, 
  Check, 
  X, 
  Save, 
  AlertCircle,
  Tag,
  History,
  ShieldCheck,
  CheckCircle2,
  ChevronRight,
  Info,
  CalendarDays
} from "lucide-react";
import InstructorPanel from "./InstructorPanel";
import StudentPanel from "./StudentPanel";
import { Aluno, Turma, Presenca, Pagamento, HistoricoCorrecaoPresenca } from "../types";

interface PresencasProps {
  activeRole: string;
  presenceFilter: string;
  setPresenceFilter: (filter: string) => void;
  presencas: Presenca[];
  alunos: Aluno[];
  turmas: Turma[];
  graduacoes: any[];
  selectedCheckinDate: string;
  setSelectedCheckinDate: (date: string) => void;
  studentStatusMsg: string;
  handleStudentCheckin: () => void;
  handleDecideCheckin: (id: string, status: "APPROVED" | "REJECTED") => Promise<void> | void;
  onUpdatePresenca?: (presId: string, updates: Partial<Presenca>, isAutoApprove?: boolean) => Promise<void> | void;
  handleAddPresenca: (p: any) => void;
  handleUpdateGraduacao: (gradId: string, notaTec: number, notaPhil: number, status: "A provado" | "Aprovado" | "Pendente") => void;
  defaultStudent?: Aluno;
  defaultStudentTurma?: Turma;
  pagamentos: Pagamento[];
  handleSolicitarPresenca: (turmaId: string, data: string) => void;
  onAbrirAulasGrade?: () => void;
}

// Auxiliar: Formatação de data brasileira por extenso com dia da semana
function formatarDataCompletaBR(dataIso: string) {
  if (!dataIso) return { dataFormatada: "Data não registrada", diaSemana: "", isHoje: false, isOntem: false };
  try {
    const parts = dataIso.split("-");
    if (parts.length !== 3) return { dataFormatada: dataIso, diaSemana: "", isHoje: false, isOntem: false };
    const ano = Number(parts[0]);
    const mes = Number(parts[1]);
    const dia = Number(parts[2]);

    const dataObj = new Date(ano, mes - 1, dia, 12, 0, 0);
    const diasSemana = ["Domingo", "Segunda-feira", "Terça-feira", "Quarta-feira", "Quinta-feira", "Sexta-feira", "Sábado"];
    const diaSemana = diasSemana[dataObj.getDay()] || "";

    const hoje = new Date();
    const hojeStr = `${hoje.getFullYear()}-${String(hoje.getMonth() + 1).padStart(2, "0")}-${String(hoje.getDate()).padStart(2, "0")}`;
    const ontem = new Date();
    ontem.setDate(ontem.getDate() - 1);
    const ontemStr = `${ontem.getFullYear()}-${String(ontem.getMonth() + 1).padStart(2, "0")}-${String(ontem.getDate()).padStart(2, "0")}`;

    const diaStr = String(dia).padStart(2, "0");
    const mesStr = String(mes).padStart(2, "0");

    return {
      dataFormatada: `${diaStr}/${mesStr}/${ano}`,
      diaSemana,
      isHoje: dataIso === hojeStr,
      isOntem: dataIso === ontemStr
    };
  } catch {
    return { dataFormatada: dataIso, diaSemana: "", isHoje: false, isOntem: false };
  }
}

// Auxiliar: Extrai de forma diferenciada o horário de envio do check-in vs horário do treino
function extrairDadosTemporais(p: Presenca, turmaRelacionada?: Turma) {
  let horarioEnvio = "";
  if (p.horaSolicitacao && p.horaSolicitacao.trim() !== "") {
    horarioEnvio = p.horaSolicitacao;
  } else if (p.createdAt) {
    try {
      const dt = new Date(p.createdAt);
      if (!isNaN(dt.getTime())) {
        horarioEnvio = dt.toLocaleTimeString("pt-BR", { hour: "2-digit", minute: "2-digit" });
      }
    } catch {}
  } else if (p.id && p.id.startsWith("pres_req_")) {
    const rawTs = p.id.replace("pres_req_", "");
    const tsNum = Number(rawTs);
    if (!isNaN(tsNum) && tsNum > 1600000000000) {
      try {
        const dt = new Date(tsNum);
        horarioEnvio = dt.toLocaleTimeString("pt-BR", { hour: "2-digit", minute: "2-digit" });
      } catch {}
    }
  }

  const horarioTreino = p.horario || turmaRelacionada?.horario || "Horário da Turma";

  return {
    horarioEnvio: horarioEnvio || "Não registrado",
    horarioTreino,
    temHorarioEnvio: Boolean(horarioEnvio)
  };
}

// Auxiliar: Validação rigorosa de horário de aula (HH:MM às HH:MM ou HH:MM - HH:MM)
export function validarHorarioTreino(horario: string): { 
  valido: boolean; 
  mensagem?: string; 
  horarioNormalizado?: string 
} {
  if (!horario || !horario.trim()) {
    return { 
      valido: false, 
      mensagem: "O horário da aula é obrigatório." 
    };
  }

  const raw = horario.trim();
  // Aceita formatos com "às", "as" ou "-" entre os dois horários (ex: 15:00 às 16:00 ou 19:00 - 20:30)
  const regex = /^([0-1]?[0-9]|2[0-3]):([0-5][0-9])\s*(?:às|as|-)\s*([0-1]?[0-9]|2[0-3]):([0-5][0-9])$/i;
  const match = raw.match(regex);

  if (!match) {
    return {
      valido: false,
      mensagem: "Formato de horário inválido. Utilize o padrão 'HH:MM às HH:MM' ou 'HH:MM - HH:MM' (ex: 15:00 às 16:00 ou 19:00 - 20:30), com horas de 00 a 23 e minutos de 00 a 59."
    };
  }

  const hIni = parseInt(match[1], 10);
  const mIni = parseInt(match[2], 10);
  const hFim = parseInt(match[3], 10);
  const mFim = parseInt(match[4], 10);

  const minutosInicio = hIni * 60 + mIni;
  const minutosFim = hFim * 60 + mFim;

  if (minutosFim <= minutosInicio) {
    const inicioStr = `${String(hIni).padStart(2, "0")}:${String(mIni).padStart(2, "0")}`;
    const fimStr = `${String(hFim).padStart(2, "0")}:${String(mFim).padStart(2, "0")}`;
    return {
      valido: false,
      mensagem: `Horário de término inválido (${fimStr}). O horário final deve ser posterior ao horário de início (${inicioStr}).`
    };
  }

  const separador = raw.toLowerCase().includes("às") || raw.toLowerCase().includes("as") ? "às" : "-";
  const horarioNormalizado = `${String(hIni).padStart(2, "0")}:${String(mIni).padStart(2, "0")} ${separador} ${String(hFim).padStart(2, "0")}:${String(mFim).padStart(2, "0")}`;

  return { 
    valido: true, 
    horarioNormalizado 
  };
}

export function Presencas({
  activeRole,
  presenceFilter,
  setPresenceFilter,
  presencas,
  alunos,
  turmas,
  graduacoes,
  selectedCheckinDate,
  setSelectedCheckinDate,
  studentStatusMsg,
  handleStudentCheckin,
  handleDecideCheckin,
  onUpdatePresenca,
  handleAddPresenca,
  handleUpdateGraduacao,
  defaultStudent,
  defaultStudentTurma,
  pagamentos,
  handleSolicitarPresenca,
  onAbrirAulasGrade
}: PresencasProps) {
  // Estado para Modal de Correção de Presença
  const [editingPresenca, setEditingPresenca] = useState<Presenca | null>(null);
  const [editData, setEditData] = useState<string>("");
  const [editTurmaId, setEditTurmaId] = useState<string>("");
  const [editHorario, setEditHorario] = useState<string>("");
  const [editObservacao, setEditObservacao] = useState<string>("");
  const [isSavingEdit, setIsSavingEdit] = useState<boolean>(false);
  const [modalError, setModalError] = useState<string | null>(null);

  // Estado para Visualização de Histórico de Auditoria
  const [viewHistoryPresenca, setViewHistoryPresenca] = useState<Presenca | null>(null);

  // Estado para Feedback e Bloqueio de cliques duplos em ações diretas
  const [processingId, setProcessingId] = useState<string | null>(null);
  const [globalFeedback, setGlobalFeedback] = useState<{ type: "success" | "error"; text: string } | null>(null);

  // Abrir modal de edição com os dados da presença carregados
  const handleOpenEdit = (p: Presenca) => {
    setEditingPresenca(p);
    setEditData(p.data || new Date().toISOString().split("T")[0]);
    setEditTurmaId(p.turmaId || (turmas.length > 0 ? turmas[0].id : ""));
    const turmaObj = turmas.find(t => t.id === p.turmaId);
    setEditHorario(p.horario || turmaObj?.horario || "15:00 - 16:00");
    setEditObservacao(p.observacao || "");
    setModalError(null);
  };

  // Salvar correções ou Salvar & Aprovar com garantia de integridade
  const handleSaveEdit = async (autoApprove: boolean = false) => {
    if (!editingPresenca) return;

    // 1. Validação estrita dos dados
    if (!editData || editData.trim() === "") {
      setModalError("A data do treino é obrigatória. Selecione uma data válida.");
      return;
    }

    const validacaoHorario = validarHorarioTreino(editHorario);
    if (!validacaoHorario.valido) {
      setModalError(validacaoHorario.mensagem || "Horário inválido.");
      return;
    }

    // 2. Verificar se a função de atualização está disponível (sem simular salvamento ou fallback inseguro)
    if (!onUpdatePresenca) {
      setModalError("A função de atualização de presença não está disponível no sistema. A operação foi cancelada e a presença não foi alterada nem aprovada.");
      return;
    }

    setModalError(null);
    setIsSavingEdit(true);

    try {
      const selectedTurma = turmas.find(t => t.id === editTurmaId);
      const updates: Partial<Presenca> = {
        data: editData,
        turmaId: editTurmaId,
        modalidade: selectedTurma?.nomeEstilo || editingPresenca.modalidade || "Kung Fu",
        horario: validacaoHorario.horarioNormalizado || editHorario,
        observacao: editObservacao
      };

      if (autoApprove) {
        updates.status = "APPROVED";
      }

      await onUpdatePresenca(editingPresenca.id, updates, autoApprove);

      // SOMENTE fecha o modal e emite sucesso se a gravação no Firestore foi confirmada!
      setEditingPresenca(null);
      setGlobalFeedback({
        type: "success",
        text: autoApprove
          ? "Check-in corrigido e APROVADO com sucesso no banco de dados!"
          : "Correção gravada no banco de dados com histórico de auditoria registrado!"
      });
      setTimeout(() => setGlobalFeedback(null), 5000);
    } catch (err: any) {
      console.error("Falha ao salvar correção no Firestore:", err);
      // REQUISITO: O modal de correção somente poderá fechar após confirmação de sucesso.
      // Se ocorrer erro no Firestore, manter o modal aberto e exibir mensagem clara.
      setModalError(
        `A operação não foi concluída no Firestore: ${err?.message || "Erro de conexão ao gravar no banco de dados."}. O modal foi mantido aberto para que você não perca os dados inseridos. Tente novamente.`
      );
    } finally {
      setIsSavingEdit(false);
    }
  };

  // Aprovação ou recusa direta com proteção contra cliques duplos
  const handleDirectDecision = async (presId: string, status: "APPROVED" | "REJECTED") => {
    if (processingId) return;
    setProcessingId(presId);
    try {
      await handleDecideCheckin(presId, status);
      setGlobalFeedback({
        type: "success",
        text: status === "APPROVED" ? "Presença homologada com sucesso!" : "Presença recusada."
      });
      setTimeout(() => setGlobalFeedback(null), 4000);
    } catch (err: any) {
      setGlobalFeedback({
        type: "error",
        text: `Erro ao homologar presença: ${err?.message || "Falha de conexão com o Firestore."}`
      });
      setTimeout(() => setGlobalFeedback(null), 6000);
    } finally {
      setProcessingId(null);
    }
  };

  // Atalhos rápidos para data
  const setQuickDate = (diasAtras: number) => {
    const d = new Date();
    d.setDate(d.getDate() - diasAtras);
    const ano = d.getFullYear();
    const mes = String(d.getMonth() + 1).padStart(2, "0");
    const dia = String(d.getDate()).padStart(2, "0");
    setEditData(`${ano}-${mes}-${dia}`);
  };

  return (
    <div className="space-y-4 animate-fadeIn" id="presencas-tab-content">
      {/* Toast de Feedback Global */}
      {globalFeedback && (
        <div className={`p-3 rounded-2xl flex items-center justify-between gap-3 text-xs font-bold transition-all shadow-xl animate-fadeIn ${
          globalFeedback.type === "success" 
            ? "bg-emerald-950/90 text-emerald-300 border border-emerald-700" 
            : "bg-red-950/90 text-red-300 border border-red-700"
        }`}>
          <div className="flex items-center gap-2">
            {globalFeedback.type === "success" ? (
              <CheckCircle2 className="w-4 h-4 text-emerald-400 flex-shrink-0" />
            ) : (
              <AlertCircle className="w-4 h-4 text-red-400 flex-shrink-0" />
            )}
            <span>{globalFeedback.text}</span>
          </div>
          <button 
            onClick={() => setGlobalFeedback(null)}
            className="text-zinc-400 hover:text-white p-1 rounded-lg"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      )}

      {/* Se perfil ADMIN ou INSTRUTOR: Gestão e Homologação. Se ALUNO: Envio de check-in */}
      {activeRole !== "ALUNO" ? (
        /* INSTRUCTOR/ADMIN PRESENÇAS DIRECTORY */
        <div className="space-y-4">
          <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 pb-2 border-b border-zinc-900">
            <div className="text-left">
              <h2 className="text-base font-black font-sans text-white uppercase tracking-wider">Homologação de Presenças</h2>
              <p className="text-[10px] text-zinc-400">Aprovação, auditoria regulamentar de check-ins digitais e rastreabilidade marcial</p>
            </div>
            {onAbrirAulasGrade && (
              <button
                type="button"
                onClick={onAbrirAulasGrade}
                className="inline-flex items-center justify-center gap-2 px-3.5 py-2 rounded-xl bg-zinc-900 hover:bg-zinc-800 border border-amber-500/40 text-amber-400 text-xs font-bold transition-colors shrink-0"
              >
                <CalendarDays className="w-4 h-4 text-amber-400" />
                <span>Abrir Grade &amp; Chamada</span>
              </button>
            )}
          </div>

          {/* Filter Pills with Counters */}
          <div className="flex justify-between p-1 bg-[#141414] border border-zinc-900 rounded-xl text-[9px] font-black uppercase font-mono">
            <button
              onClick={() => setPresenceFilter("PENDING")}
              className={`flex-1 py-2 rounded-lg flex items-center justify-center gap-1.5 transition-all ${presenceFilter === "PENDING" ? "bg-red-800 text-white shadow-md shadow-red-950/50" : "text-zinc-500 hover:text-zinc-300"}`}
            >
              Pendentes <span className="bg-red-950 text-red-400 px-1.5 py-0.5 rounded-full text-[8.5px] font-bold font-mono">{presencas.filter(p => p.status === "PENDING").length}</span>
            </button>
            <button
              onClick={() => setPresenceFilter("APPROVED")}
              className={`flex-1 py-2 rounded-lg flex items-center justify-center gap-1.5 transition-all ${presenceFilter === "APPROVED" ? "bg-red-800 text-white shadow-md shadow-red-950/50" : "text-zinc-500 hover:text-zinc-300"}`}
            >
              Aprovadas <span className="bg-emerald-950 text-emerald-400 px-1.5 py-0.5 rounded-full text-[8.5px] font-bold font-mono">{presencas.filter(p => p.status === "APPROVED" || p.status === "Presente").length}</span>
            </button>
            <button
              onClick={() => setPresenceFilter("REJECTED")}
              className={`flex-1 py-2 rounded-lg flex items-center justify-center gap-1.5 transition-all ${presenceFilter === "REJECTED" ? "bg-red-800 text-white shadow-md shadow-red-950/50" : "text-zinc-500 hover:text-zinc-300"}`}
            >
              Rejeitadas <span className="bg-red-950 text-red-500 px-1.5 py-0.5 rounded-full text-[8.5px] font-bold font-mono">{presencas.filter(p => p.status === "REJECTED" || p.status === "Faltou").length}</span>
            </button>
          </div>

          {/* Check-ins lists */}
          <div className="space-y-3">
            {presencas
              .filter(p => {
                if (presenceFilter === "PENDING") return p.status === "PENDING";
                if (presenceFilter === "APPROVED") return p.status === "APPROVED" || p.status === "Presente";
                return p.status === "REJECTED" || p.status === "Faltou";
              })
              .length === 0 ? (
                <div className="p-8 bg-zinc-950/60 border border-zinc-900 rounded-2xl text-center space-y-1">
                  <p className="text-xs text-zinc-400 font-mono">Nenhuma solicitação de presença encontrada nesta aba.</p>
                  <p className="text-[10px] text-zinc-600">Novos check-ins enviados pelos alunos aparecerão automaticamente aqui.</p>
                </div>
              ) : (
                presencas
                  .filter(p => {
                    if (presenceFilter === "PENDING") return p.status === "PENDING";
                    if (presenceFilter === "APPROVED") return p.status === "APPROVED" || p.status === "Presente";
                    return p.status === "REJECTED" || p.status === "Faltou";
                  })
                  .map(p => {
                    const dataInfo = formatarDataCompletaBR(p.data);
                    const turmaRel = turmas.find(t => t.id === p.turmaId);
                    const alunoRel = alunos.find(a => a.id === p.alunoId);
                    const temporais = extrairDadosTemporais(p, turmaRel);
                    const modalidadeNome = p.modalidade || turmaRel?.nomeEstilo || alunoRel?.modalidade || "Kung Fu";
                    const temHistorico = Array.isArray(p.historicoCorrecoes) && p.historicoCorrecoes.length > 0;
                    const foiCorrigido = temHistorico || (p.dataOriginal && p.dataOriginal !== p.data);

                    return (
                      <div 
                        key={p.id}
                        className="bg-zinc-950 border border-zinc-850 hover:border-zinc-700 transition-colors rounded-2xl p-4 text-left flex flex-col md:flex-row md:items-center justify-between gap-3 shadow-lg relative overflow-hidden"
                      >
                        {/* Indicador de auditoria lateral se foi corrigido */}
                        {foiCorrigido && (
                          <div className="absolute top-0 left-0 bottom-0 w-1 bg-amber-500" title="Registro auditado com histórico de correções" />
                        )}

                        {/* Identificação do Aluno e Dados de Treino */}
                        <div className="flex items-start sm:items-center gap-3.5 pl-1.5">
                          {/* Avatar do Aluno */}
                          <div className="w-11 h-11 rounded-2xl bg-zinc-900 border border-amber-500/40 flex items-center justify-center text-sm font-black text-amber-400 uppercase flex-shrink-0 overflow-hidden shadow-inner">
                            {alunoRel?.foto ? (
                              <img src={alunoRel.foto} alt={p.alunoNome} className="w-full h-full object-cover" />
                            ) : (
                              <span>🥋</span>
                            )}
                          </div>

                          {/* Textos Informativos */}
                          <div className="text-left space-y-1">
                            <div className="flex flex-wrap items-center gap-2">
                              <h4 className="text-xs sm:text-sm font-bold text-white uppercase tracking-wide">{p.alunoNome}</h4>
                              {alunoRel?.matricula && (
                                <span className="px-1.5 py-0.2 rounded bg-zinc-900 border border-zinc-800 text-[8.5px] font-mono font-bold text-amber-400">
                                  {alunoRel.matricula}
                                </span>
                              )}
                              <span className="px-2 py-0.5 rounded-full bg-zinc-900 text-zinc-300 border border-zinc-800 text-[9px] font-mono font-bold">
                                {modalidadeNome}
                              </span>

                              {/* Badge de Histórico de Auditoria */}
                              {temHistorico && (
                                <button
                                  type="button"
                                  onClick={() => setViewHistoryPresenca(p)}
                                  className="px-2 py-0.5 rounded-full bg-amber-950/60 text-amber-400 border border-amber-800 text-[8.5px] font-mono font-black flex items-center gap-1 hover:bg-amber-900/60 transition-colors"
                                  title="Clique para ver o histórico detalhado de alterações"
                                >
                                  <History className="w-3 h-3 text-amber-400" />
                                  <span>{p.historicoCorrecoes!.length} correção(ões)</span>
                                </button>
                              )}
                            </div>

                            {/* Informações de DATA e HORÁRIO em destaque com grande legibilidade */}
                            <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-[11px] font-sans">
                              {/* Data do Treino Homologada/Solicitada */}
                              <div className="flex items-center gap-1.5 text-zinc-200">
                                <Calendar className="w-3.5 h-3.5 text-amber-500 flex-shrink-0" />
                                <span>
                                  Treino de: <strong className="text-white font-mono">{dataInfo.dataFormatada}</strong>
                                  <span className="text-zinc-400 text-[10px] ml-1">({dataInfo.diaSemana})</span>
                                </span>
                                {dataInfo.isHoje && (
                                  <span className="px-1.5 py-0.2 rounded bg-emerald-950 text-emerald-400 border border-emerald-800 text-[8px] font-black uppercase font-mono">
                                    Hoje
                                  </span>
                                )}
                                {dataInfo.isOntem && (
                                  <span className="px-1.5 py-0.2 rounded bg-amber-950 text-amber-400 border border-amber-800 text-[8px] font-black uppercase font-mono">
                                    Ontem
                                  </span>
                                )}
                              </div>

                              {/* Horário do Treino */}
                              <div className="flex items-center gap-1 text-zinc-300 font-mono text-[10px]">
                                <Clock className="w-3 h-3 text-amber-400 flex-shrink-0" />
                                <span>Aula: <strong className="text-zinc-100">{temporais.horarioTreino}</strong></span>
                              </div>

                              {/* Horário do Envio do Check-in pelo Aluno */}
                              <div className="flex items-center gap-1 text-[9.5px] font-mono text-zinc-400 bg-zinc-900/80 px-2 py-0.5 rounded border border-zinc-800">
                                <Smartphone className="w-3 h-3 text-red-400 flex-shrink-0" />
                                <span>Check-in enviado às <strong className="text-zinc-200">{temporais.horarioEnvio}</strong></span>
                              </div>
                            </div>

                            {/* Detalhes de preservação histórica original se houve correção */}
                            {p.dataOriginal && p.dataOriginal !== p.data && (
                              <div className="text-[9.5px] font-mono text-zinc-400 flex items-center gap-1 pt-0.5">
                                <Info className="w-3 h-3 text-amber-400 flex-shrink-0" />
                                <span>Solicitação original do aluno: <strong className="text-zinc-300">{formatarDataCompletaBR(p.dataOriginal).dataFormatada}</strong> ({p.horarioOriginal || "sem horário"})</span>
                              </div>
                            )}

                            {/* Observação anexada se houver */}
                            {p.observacao && (
                              <p className="text-[10px] text-amber-400/90 italic font-mono bg-amber-950/20 px-2 py-0.5 rounded border border-amber-900/40 inline-block">
                                💬 {p.observacao}
                              </p>
                            )}
                          </div>
                        </div>

                        {/* Botões de Ação: CORRIGIR, APROVAR e RECUSAR */}
                        <div className="flex items-center justify-end gap-2 pt-2 md:pt-0 border-t md:border-t-0 border-zinc-900 flex-shrink-0">
                          {/* Botão de Histórico rápido se houver */}
                          {temHistorico && (
                            <button
                              type="button"
                              onClick={() => setViewHistoryPresenca(p)}
                              className="py-1.5 px-2 bg-zinc-900 hover:bg-zinc-850 text-zinc-400 hover:text-white rounded-xl text-[10px] font-bold uppercase transition-all"
                              title="Ver histórico de alterações"
                            >
                              <History className="w-3.5 h-3.5" />
                            </button>
                          )}

                          {/* Botão de Correção de Data e Horário (sempre disponível para o professor) */}
                          <button
                            type="button"
                            onClick={() => handleOpenEdit(p)}
                            disabled={processingId === p.id}
                            className="py-1.5 px-2.5 bg-zinc-900 hover:bg-zinc-800 text-amber-400 hover:text-amber-300 ring-1 ring-zinc-800 hover:ring-amber-500/50 rounded-xl text-[10px] font-bold uppercase tracking-wider flex items-center gap-1 transition-all cursor-pointer active:scale-95 disabled:opacity-50"
                            title="Corrigir a data ou horário deste check-in"
                          >
                            <Edit3 className="w-3.5 h-3.5" />
                            <span>Corrigir</span>
                          </button>

                          {/* Se for Pendente, exibe Aprovar / Recusar */}
                          {p.status === "PENDING" ? (
                            <>
                              <button
                                type="button"
                                onClick={() => handleDirectDecision(p.id, "APPROVED")}
                                disabled={processingId === p.id}
                                className="py-1.5 px-3 bg-emerald-950 text-emerald-300 ring-1 ring-emerald-700 hover:bg-emerald-900 hover:text-emerald-100 rounded-xl text-[10px] font-black uppercase tracking-wider flex items-center gap-1 transition-all cursor-pointer shadow-md active:scale-95 disabled:opacity-50"
                              >
                                <Check className="w-3.5 h-3.5" />
                                <span>{processingId === p.id ? "Gravando..." : "Aprovar"}</span>
                              </button>
                              <button
                                type="button"
                                onClick={() => handleDirectDecision(p.id, "REJECTED")}
                                disabled={processingId === p.id}
                                className="py-1.5 px-2.5 bg-red-950 text-red-400 ring-1 ring-red-800 hover:bg-red-900 hover:text-red-200 rounded-xl text-[10px] font-black uppercase tracking-wider flex items-center gap-1 transition-all cursor-pointer active:scale-95 disabled:opacity-50"
                              >
                                <X className="w-3.5 h-3.5" />
                                <span>Recusar</span>
                              </button>
                            </>
                          ) : (
                            <span className={`px-2.5 py-1 rounded-lg text-[9px] font-black uppercase font-mono border ${
                              p.status === "APPROVED" || p.status === "Presente" 
                                ? "bg-emerald-950/60 text-emerald-400 border-emerald-900" 
                                : "bg-red-950/60 text-red-400 border-red-900"
                            }`}>
                              {p.status === "APPROVED" || p.status === "Presente" ? "✓ Aprovada" : "✕ Rejeitada"}
                            </span>
                          )}
                        </div>
                      </div>
                    );
                  })
              )}
          </div>

          {/* Modal de Correção de Data, Horário e Turma de Presença */}
          {editingPresenca && (
            <div className="fixed inset-0 bg-black/85 backdrop-blur-sm z-50 flex items-center justify-center p-4 animate-fadeIn">
              <div className="bg-zinc-950 border border-zinc-800 rounded-3xl p-5 sm:p-6 w-full max-w-lg text-left space-y-4 shadow-2xl max-h-[90vh] overflow-y-auto">
                {/* Cabeçalho do Modal */}
                <div className="flex items-center justify-between border-b border-zinc-850 pb-3">
                  <div className="flex items-center gap-2">
                    <Edit3 className="w-5 h-5 text-amber-500" />
                    <div>
                      <h3 className="text-sm font-black text-white uppercase tracking-wider font-sans">Corrigir Check-in de Aluno</h3>
                      <p className="text-[10px] text-zinc-400 font-mono">Ajuste os dados com rastreabilidade e gravação atômica</p>
                    </div>
                  </div>
                  <button 
                    type="button"
                    onClick={() => !isSavingEdit && setEditingPresenca(null)}
                    disabled={isSavingEdit}
                    className="p-1 rounded-lg text-zinc-400 hover:text-white hover:bg-zinc-900 transition-colors disabled:opacity-40"
                  >
                    <X className="w-5 h-5" />
                  </button>
                </div>

                {/* Banner de Erro em Destaque (Mantém o modal aberto e orienta o usuário) */}
                {modalError && (
                  <div className="p-3 bg-red-950/40 border border-red-700/80 rounded-2xl flex items-start gap-2.5 text-xs text-red-200 animate-fadeIn">
                    <AlertCircle className="w-5 h-5 text-red-400 flex-shrink-0 mt-0.5" />
                    <div className="space-y-1">
                      <p className="font-bold text-red-300 uppercase text-[10px] tracking-wider">Falha na Gravação do Firestore</p>
                      <p className="leading-relaxed">{modalError}</p>
                    </div>
                  </div>
                )}

                {/* Identificação do Aluno e Dados Originais para Auditoria */}
                <div className="p-3 bg-zinc-900/60 border border-zinc-800 rounded-2xl space-y-2">
                  <div className="flex items-center gap-3">
                    <span className="text-2xl">🥋</span>
                    <div>
                      <span className="text-[9px] uppercase font-bold text-zinc-500 font-mono">Aluno Solicitante:</span>
                      <h4 className="text-xs font-bold text-white uppercase">{editingPresenca.alunoNome}</h4>
                    </div>
                  </div>

                  {/* Comparativo de Horários Separados */}
                  <div className="pt-2 border-t border-zinc-800/80 grid grid-cols-1 sm:grid-cols-2 gap-2 text-[10px] font-mono">
                    <div className="bg-black/50 p-2 rounded-xl border border-zinc-800">
                      <span className="text-zinc-500 block text-[9px] uppercase">Envio pelo Celular:</span>
                      <strong className="text-amber-400">
                        {extrairDadosTemporais(editingPresenca).horarioEnvio}
                      </strong>
                    </div>
                    <div className="bg-black/50 p-2 rounded-xl border border-zinc-800">
                      <span className="text-zinc-500 block text-[9px] uppercase">Data/Hora Original Pedida:</span>
                      <strong className="text-zinc-200">
                        {formatarDataCompletaBR(editingPresenca.dataOriginal || editingPresenca.data).dataFormatada}
                      </strong>
                    </div>
                  </div>
                </div>

                {/* Formulário de Correção */}
                <div className="space-y-3.5 text-xs">
                  {/* Campo de Data */}
                  <div className="space-y-1.5">
                    <div className="flex items-center justify-between">
                      <label className="text-[10px] font-mono font-bold text-zinc-400 uppercase flex items-center gap-1.5">
                        <Calendar className="w-3.5 h-3.5 text-amber-500" /> Data Correta do Treino *
                      </label>
                      {/* Botões de atalho rápido */}
                      <div className="flex gap-1 text-[9px] font-mono">
                        <button
                          type="button"
                          disabled={isSavingEdit}
                          onClick={() => setQuickDate(0)}
                          className="px-2 py-0.5 rounded bg-zinc-900 border border-zinc-700 text-zinc-300 hover:bg-zinc-800 hover:text-white transition-colors disabled:opacity-40"
                        >
                          Hoje
                        </button>
                        <button
                          type="button"
                          disabled={isSavingEdit}
                          onClick={() => setQuickDate(1)}
                          className="px-2 py-0.5 rounded bg-zinc-900 border border-zinc-700 text-zinc-300 hover:bg-zinc-800 hover:text-white transition-colors disabled:opacity-40"
                        >
                          Ontem
                        </button>
                        <button
                          type="button"
                          disabled={isSavingEdit}
                          onClick={() => setQuickDate(2)}
                          className="px-2 py-0.5 rounded bg-zinc-900 border border-zinc-700 text-zinc-300 hover:bg-zinc-800 hover:text-white transition-colors disabled:opacity-40"
                        >
                          Anteontem
                        </button>
                      </div>
                    </div>
                    <input
                      type="date"
                      disabled={isSavingEdit}
                      value={editData}
                      onChange={(e) => setEditData(e.target.value)}
                      className="w-full bg-zinc-900 border border-zinc-800 rounded-xl p-2.5 text-xs text-white focus:outline-none focus:border-amber-500 font-mono disabled:opacity-50"
                    />
                    <p className="text-[10px] text-zinc-500 font-sans">
                      Visualização formatada: <strong className="text-zinc-300">{formatarDataCompletaBR(editData).dataFormatada} ({formatarDataCompletaBR(editData).diaSemana})</strong>
                    </p>
                  </div>

                  {/* Campo de Turma / Modalidade */}
                  <div className="space-y-1">
                    <label className="text-[10px] font-mono font-bold text-zinc-400 uppercase flex items-center gap-1.5">
                      <Tag className="w-3.5 h-3.5 text-red-500" /> Turma / Modalidade de Treino
                    </label>
                    <select
                      disabled={isSavingEdit}
                      value={editTurmaId}
                      onChange={(e) => {
                        setEditTurmaId(e.target.value);
                        const sel = turmas.find(t => t.id === e.target.value);
                        if (sel?.horario) setEditHorario(sel.horario);
                      }}
                      className="w-full bg-zinc-900 border border-zinc-800 rounded-xl p-2.5 text-xs text-white focus:outline-none focus:border-amber-500 disabled:opacity-50"
                    >
                      {turmas.map(t => (
                        <option key={t.id} value={t.id}>
                          {t.nomeEstilo} ({t.diasSemana?.join(", ") || "Sem dias"} - {t.horario})
                        </option>
                      ))}
                    </select>
                  </div>

                  {/* Campo de Horário da Aula */}
                  <div className="space-y-1">
                    <label className="text-[10px] font-mono font-bold text-zinc-400 uppercase flex items-center gap-1.5">
                      <Clock className="w-3.5 h-3.5 text-amber-500" /> Horário da Aula de Treino *
                    </label>
                    <input
                      type="text"
                      disabled={isSavingEdit}
                      value={editHorario}
                      onChange={(e) => {
                        setEditHorario(e.target.value);
                        if (modalError) setModalError(null);
                      }}
                      placeholder="Ex: 15:00 às 16:00 ou 19:00 - 20:30"
                      className="w-full bg-zinc-900 border border-zinc-800 rounded-xl p-2.5 text-xs text-white focus:outline-none focus:border-amber-500 font-mono disabled:opacity-50"
                    />
                    <p className="text-[9.5px] text-zinc-500 font-mono">
                      Formatos aceitos: <strong className="text-zinc-400">HH:MM às HH:MM</strong> ou <strong className="text-zinc-400">HH:MM - HH:MM</strong> (o término deve ser posterior ao início).
                    </p>
                  </div>

                  {/* Observação / Justificativa da Alteração */}
                  <div className="space-y-1">
                    <label className="text-[10px] font-mono font-bold text-zinc-400 uppercase">
                      Observação / Justificativa da Correção
                    </label>
                    <input
                      type="text"
                      disabled={isSavingEdit}
                      value={editObservacao}
                      onChange={(e) => setEditObservacao(e.target.value)}
                      placeholder="Ex: Data ajustada a pedido do aluno / treino de reposição"
                      className="w-full bg-zinc-900 border border-zinc-800 rounded-xl p-2.5 text-xs text-white focus:outline-none focus:border-amber-500 disabled:opacity-50"
                    />
                  </div>
                </div>

                {/* Botões do Rodapé com Trava contra Cliques Múltiplos */}
                <div className="flex flex-col sm:flex-row gap-2 pt-2 border-t border-zinc-850">
                  <button
                    type="button"
                    onClick={() => setEditingPresenca(null)}
                    disabled={isSavingEdit}
                    className="py-2.5 px-4 rounded-xl border border-zinc-800 hover:bg-zinc-900 text-zinc-400 text-xs font-bold uppercase tracking-wider transition-colors disabled:opacity-50"
                  >
                    Cancelar
                  </button>
                  <button
                    type="button"
                    onClick={() => handleSaveEdit(false)}
                    disabled={isSavingEdit}
                    className="flex-1 py-2.5 px-4 rounded-xl bg-zinc-800 hover:bg-zinc-700 text-white text-xs font-bold uppercase tracking-wider transition-colors flex items-center justify-center gap-1.5 disabled:opacity-50 cursor-pointer"
                  >
                    <Save className="w-4 h-4" />
                    <span>{isSavingEdit ? "Gravando no Firestore..." : "Salvar Alterações"}</span>
                  </button>
                  {editingPresenca.status === "PENDING" && (
                    <button
                      type="button"
                      onClick={() => handleSaveEdit(true)}
                      disabled={isSavingEdit}
                      className="flex-1 py-2.5 px-4 rounded-xl bg-gradient-to-r from-emerald-800 to-emerald-600 hover:from-emerald-700 hover:to-emerald-500 text-white text-xs font-black uppercase tracking-wider shadow-md transition-all flex items-center justify-center gap-1.5 disabled:opacity-50 cursor-pointer"
                    >
                      <Check className="w-4 h-4" />
                      <span>{isSavingEdit ? "Gravando & Aprovando..." : "Salvar & Aprovar"}</span>
                    </button>
                  )}
                </div>
              </div>
            </div>
          )}

          {/* Modal de Histórico de Auditoria */}
          {viewHistoryPresenca && (
            <div className="fixed inset-0 bg-black/85 backdrop-blur-sm z-50 flex items-center justify-center p-4 animate-fadeIn">
              <div className="bg-zinc-950 border border-zinc-800 rounded-3xl p-5 sm:p-6 w-full max-w-lg text-left space-y-4 shadow-2xl max-h-[85vh] overflow-y-auto">
                <div className="flex items-center justify-between border-b border-zinc-850 pb-3">
                  <div className="flex items-center gap-2">
                    <History className="w-5 h-5 text-amber-500" />
                    <div>
                      <h3 className="text-sm font-black text-white uppercase tracking-wider font-sans">Histórico de Alterações</h3>
                      <p className="text-[10px] text-zinc-400 font-mono">Rastreabilidade completa de correções e homologações</p>
                    </div>
                  </div>
                  <button 
                    type="button"
                    onClick={() => setViewHistoryPresenca(null)}
                    className="p-1 rounded-lg text-zinc-400 hover:text-white hover:bg-zinc-900 transition-colors"
                  >
                    <X className="w-5 h-5" />
                  </button>
                </div>

                <div className="p-3 bg-zinc-900/60 border border-zinc-800 rounded-2xl flex items-center justify-between text-xs">
                  <div>
                    <span className="text-[9px] uppercase font-bold text-zinc-500 font-mono">Aluno:</span>
                    <h4 className="font-bold text-white uppercase">{viewHistoryPresenca.alunoNome}</h4>
                  </div>
                  <div className="text-right">
                    <span className="text-[9px] uppercase font-bold text-zinc-500 font-mono">Status Atual:</span>
                    <span className="block font-mono font-bold text-amber-400">{viewHistoryPresenca.status}</span>
                  </div>
                </div>

                <div className="space-y-3">
                  <h4 className="text-[10px] font-black uppercase tracking-wider text-zinc-400 font-mono">
                    Registros de Auditoria ({viewHistoryPresenca.historicoCorrecoes?.length || 0})
                  </h4>

                  {!viewHistoryPresenca.historicoCorrecoes || viewHistoryPresenca.historicoCorrecoes.length === 0 ? (
                    <p className="text-xs text-zinc-500 font-mono p-4 text-center">Nenhuma alteração registrada até o momento.</p>
                  ) : (
                    viewHistoryPresenca.historicoCorrecoes.map((h: HistoricoCorrecaoPresenca, idx: number) => (
                      <div key={h.id || idx} className="p-3 bg-zinc-900/50 border border-zinc-800/80 rounded-2xl space-y-2 text-xs">
                        <div className="flex items-center justify-between border-b border-zinc-800 pb-1.5 text-[10px] font-mono">
                          <span className="text-amber-400 font-bold">{h.dataHoraFormatada || h.timestamp}</span>
                          <span className={`px-1.5 py-0.2 rounded font-bold ${
                            h.acao === "APROVACAO_DIRETA"
                              ? "bg-emerald-950 text-emerald-400 border border-emerald-800"
                              : h.acao === "CORRECAO_E_APROVACAO"
                              ? "bg-blue-950 text-blue-300 border border-blue-800"
                              : "bg-zinc-800 text-zinc-300"
                          }`}>
                            {h.acao === "APROVACAO_DIRETA" 
                              ? "Aprovação Direta" 
                              : h.acao === "CORRECAO_E_APROVACAO" 
                              ? "Salvar & Aprovar" 
                              : "Correção"}
                          </span>
                        </div>

                        <div className="text-[11px] space-y-1">
                          <div className="flex items-center gap-1.5 text-zinc-300">
                            <span className="text-zinc-500">Responsável:</span>
                            <strong className="text-white">{h.corrigidoPorNome}</strong>
                            <span className="text-[9.5px] text-zinc-400">({h.corrigidoPorRole})</span>
                          </div>

                          {h.acao === "APROVACAO_DIRETA" ? (
                            <div className="bg-emerald-950/20 p-2 rounded-xl border border-emerald-900/40 text-[10px] font-mono text-emerald-300">
                              <span>Presença homologada sem alterações: <strong>{formatarDataCompletaBR(h.dataNova).dataFormatada} ({h.horarioNovo || "Horário da Turma"})</strong></span>
                            </div>
                          ) : (
                            <>
                              <div className="grid grid-cols-2 gap-2 pt-1 font-mono text-[10px]">
                                <div className="bg-black/40 p-1.5 rounded border border-zinc-850">
                                  <span className="text-zinc-500 block text-[9px]">Data Anterior:</span>
                                  <span className="text-zinc-300 line-through">{h.dataAnterior}</span>
                                </div>
                                <div className="bg-emerald-950/20 p-1.5 rounded border border-emerald-900/40">
                                  <span className="text-emerald-500 block text-[9px]">Data Corrigida:</span>
                                  <strong className="text-emerald-300">{h.dataNova}</strong>
                                </div>
                              </div>

                              {h.horarioAnterior !== h.horarioNovo && (
                                <div className="text-[10px] font-mono text-zinc-400 pt-0.5">
                                  Horário: <span className="line-through">{h.horarioAnterior || "N/A"}</span> ➔ <strong className="text-white">{h.horarioNovo}</strong>
                                </div>
                              )}
                            </>
                          )}

                          {h.observacao && (
                            <p className="text-[10px] text-amber-300 italic pt-1 border-t border-zinc-800/50">
                              💬 &quot;{h.observacao}&quot;
                            </p>
                          )}
                        </div>
                      </div>
                    ))
                  )}
                </div>

                <div className="pt-2">
                  <button
                    type="button"
                    onClick={() => setViewHistoryPresenca(null)}
                    className="w-full py-2.5 rounded-xl bg-zinc-800 hover:bg-zinc-700 text-white text-xs font-bold uppercase tracking-wider transition-colors"
                  >
                    Fechar Histórico
                  </button>
                </div>
              </div>
            </div>
          )}

          {/* Class Call sheets inline embedding */}
          <div className="pt-4 border-t border-zinc-900 text-left">
            <h3 className="text-xs font-black uppercase tracking-wider text-amber-500 mb-2">Chamada Rápida da Academia</h3>
            <InstructorPanel
              alunos={alunos}
              turmas={turmas}
              presencas={presencas}
              graduacoes={graduacoes}
              onAddPresenca={handleAddPresenca}
              onUpdateGraduacao={handleUpdateGraduacao}
              onDecideCheckin={handleDecideCheckin}
            />
          </div>
        </div>
      ) : (
        /* ALUNO CHECK-IN INTERFACE */
        <div className="space-y-4 text-left">
          <div className="pb-1 border-b border-zinc-900">
            <h2 className="text-base font-black font-sans text-white uppercase">Minha Frequência de Treino</h2>
            <p className="text-[10px] text-zinc-500">Solicite check-in de treino para validação do Professor</p>
          </div>

          <div className="bg-zinc-950 border border-zinc-900 rounded-2xl p-4.5 space-y-4">
            <div className="flex items-center gap-2">
              <Smartphone className="w-5 h-5 text-red-500" />
              <span className="text-xs font-black text-amber-500 uppercase tracking-wide">Solicitação de Presença Remota</span>
            </div>

            <div className="space-y-3 font-sans text-xs">
              <div className="space-y-1">
                <label className="text-[10px] text-zinc-400 uppercase font-bold font-mono">SELECIONE A DATA DO SEU TREINO:</label>
                <input
                  id="student-checkin-date-input"
                  type="date"
                  value={selectedCheckinDate}
                  onChange={(e) => setSelectedCheckinDate(e.target.value)}
                  className="w-full bg-black border border-zinc-900 p-2 text-xs rounded text-white focus:outline-none focus:border-red-600"
                />
              </div>

              <div className="p-3 bg-red-950/20 rounded border border-red-950 text-[10.5px] text-red-300 leading-normal">
                O check-in inicia como PENDENTE. O Professor avaliará sua assiduidade e dedicação em aula para aprovação.
              </div>

              {studentStatusMsg && (
                <div className="p-3 border border-amber-500/30 rounded text-[10.5px] text-amber-400 font-mono">
                  {studentStatusMsg}
                </div>
              )}

              <button
                id="btn-aluno-checkin-submit"
                onClick={handleStudentCheckin}
                disabled={(defaultStudent?.status || "").toUpperCase().trim() === "INATIVO"}
                className={`w-full text-white font-black text-xs uppercase py-3.5 rounded-xl transition-all ${
                  (defaultStudent?.status || "").toUpperCase().trim() === "INATIVO"
                    ? "bg-zinc-800 border border-zinc-700 text-zinc-500 opacity-60 cursor-not-allowed"
                    : "bg-red-700 hover:bg-red-650 cursor-pointer shadow-md"
                }`}
              >
                SOLICITAR CHECK-IN 🥋
              </button>
            </div>
          </div>

          {/* Student presence history */}
          <StudentPanel
            aluno={defaultStudent!}
            turma={defaultStudentTurma!}
            presencas={presencas}
            pagamentos={pagamentos}
            onSolicitarPresenca={handleSolicitarPresenca}
          />
        </div>
      )}
    </div>
  );
}
