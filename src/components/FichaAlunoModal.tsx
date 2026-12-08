import React, { useEffect, useState } from "react";
import {
  Aluno,
  AlunoModalidade,
  Exame,
  GlobalConfigs,
  GraduacoesConfig,
  HistoricoGraduacao,
  MensagemAluno,
  Pagamento,
  Presenca,
  Turma,
} from "../types";
import {
  Award,
  BookOpen,
  Calendar,
  Check,
  CheckCircle,
  CheckCircle2,
  Clock,
  DollarSign,
  ExternalLink,
  Mail,
  MapPin,
  Megaphone,
  MessageSquare,
  Phone,
  RefreshCw,
  Send,
  Shield,
  TrendingUp,
  User,
  X,
} from "lucide-react";
import {
  classificarSituacaoMensalidade,
  formatarDataBR,
  getDataHojeSaoPaulo,
  obterCompetencia,
  obterDataPagamento,
  obterDataVencimento,
  obterValorPago,
  obterValorPrevisto,
} from "../utils/financeiroMensalidades";
import {
  calcularFrequenciaSemanalAluno,
  extrairModalidadeLimpa,
  isPresencaPendente,
  isPresencaValidaRealizada,
} from "../utils/frequenciaSemanal";

interface FichaAlunoModalProps {
  aluno: Aluno;
  presencas: Presenca[];
  pagamentos: Pagamento[];
  graduacoes: HistoricoGraduacao[];
  exames: Exame[];
  turmas?: Turma[];
  config?: GlobalConfigs;
  onClose: () => void;
  alunoModalidades?: AlunoModalidade[];
  graduacoesConfig?: GraduacoesConfig[];
  canManage?: boolean;
  onDarBaixaMensalidade?: (
    pagamento: Pagamento,
    dados: {
      dataPagamento: string;
      valorPago: number;
      formaPagamento: string;
      observacoes?: string;
      pixReferencia?: string;
      pixComprovante?: string;
    }
  ) => Promise<void> | void;
  onMudarTurma?: (alunoId: string, novaTurmaId: string) => Promise<void> | void;
  onEnviarMensagemAviso?: (
    alunoId: string,
    payload: {
      titulo: string;
      mensagem: string;
      canal: "AVISO_PORTAL" | "WHATSAPP";
      tipo?: "LEMBRETE_VENCIMENTO" | "COBRANCA_VENCIDA" | "AVISO_GERAL";
      mensalidadeId?: string;
      competencia?: string;
    }
  ) => Promise<void> | void;
  onAprovarPresenca?: (presId: string) => Promise<void> | void;
  hideFinanceiro?: boolean;
}

const KUNG_FU_GRADUATIONS = [
  { ordem: 1, graduacao: "Preparatória", faixa: "Branca" },
  { ordem: 2, graduacao: "1ª Fase", faixa: "Branca Ponta Amarela" },
  { ordem: 3, graduacao: "2ª Fase", faixa: "Branca Ponta Verde" },
  { ordem: 4, graduacao: "3ª Fase", faixa: "Verde" },
  { ordem: 5, graduacao: "4ª Fase", faixa: "Verde Ponta Marrom" },
  { ordem: 6, graduacao: "5ª Fase", faixa: "Marrom" },
  { ordem: 7, graduacao: "6ª Fase", faixa: "Marrom Ponta Preta" },
  { ordem: 8, graduacao: "7ª Fase", faixa: "Preta" },
  { ordem: 9, graduacao: "1º Dhuen", faixa: "Preta" },
  { ordem: 10, graduacao: "2º Dhuen", faixa: "Preta" },
];

const TAI_CHI_GRADUATIONS = [
  { ordem: 1, graduacao: "Preparatória", faixa: "Branca" },
  { ordem: 2, graduacao: "1ª Fase", faixa: "Branca Ponta Amarela" },
  { ordem: 3, graduacao: "2ª Fase", faixa: "Branca Ponta Verde" },
  { ordem: 4, graduacao: "3ª Fase", faixa: "Verde" },
];

const BOXE_CHINES_GRADUATIONS = [
  { ordem: 1, graduacao: "Preparatória", faixa: "Branca" },
  { ordem: 2, graduacao: "1ª Fase", faixa: "Laranja" },
  { ordem: 3, graduacao: "2ª Fase", faixa: "Vermelha" },
  { ordem: 4, graduacao: "3ª Fase", faixa: "Azul" },
  { ordem: 5, graduacao: "4ª Fase", faixa: "Marrom" },
  { ordem: 6, graduacao: "5ª Fase", faixa: "Preta" },
];

function mapLegacyToNewGrad(legacy: string, mod: string): { graduacao: string; faixa: string; ordem: number } {
  const normSymbol = (legacy || "").toLowerCase();

  if (mod === "Kung Fu") {
    if (normSymbol.includes("branca") && normSymbol.includes("amarela")) {
      return { graduacao: "1ª Fase", faixa: "Branca Ponta Amarela", ordem: 2 };
    }
    if (normSymbol.includes("branca") && normSymbol.includes("verde")) {
      return { graduacao: "2ª Fase", faixa: "Branca Ponta Verde", ordem: 3 };
    }
    if (normSymbol.includes("verde") && normSymbol.includes("marrom")) {
      return { graduacao: "4ª Fase", faixa: "Verde Ponta Marrom", ordem: 5 };
    }
    if (normSymbol.includes("verde")) {
      return { graduacao: "3ª Fase", faixa: "Verde", ordem: 4 };
    }
    if (normSymbol.includes("marrom") && normSymbol.includes("preta")) {
      return { graduacao: "6ª Fase", faixa: "Marrom Ponta Preta", ordem: 7 };
    }
    if (normSymbol.includes("marrom")) {
      return { graduacao: "5ª Fase", faixa: "Marrom", ordem: 6 };
    }
    if (normSymbol.includes("dhuen") || normSymbol.includes("duen") || normSymbol.includes("duan")) {
      if (normSymbol.includes("2")) return { graduacao: "2º Dhuen", faixa: "Preta", ordem: 10 };
      return { graduacao: "1º Dhuen", faixa: "Preta", ordem: 9 };
    }
    if (normSymbol.includes("preta")) {
      return { graduacao: "7ª Fase", faixa: "Preta", ordem: 8 };
    }
    return { graduacao: "Preparatória", faixa: "Branca", ordem: 1 };
  }

  if (mod === "Tai Chi Chuan") {
    if (normSymbol.includes("branca") && normSymbol.includes("amarela")) {
      return { graduacao: "1ª Fase", faixa: "Branca Ponta Amarela", ordem: 2 };
    }
    if (normSymbol.includes("branca") && normSymbol.includes("verde")) {
      return { graduacao: "2ª Fase", faixa: "Branca Ponta Verde", ordem: 3 };
    }
    if (normSymbol.includes("verde")) {
      return { graduacao: "3ª Fase", faixa: "Verde", ordem: 4 };
    }
    return { graduacao: "Preparatória", faixa: "Branca", ordem: 1 };
  }

  if (mod === "Boxe Chinês" || mod.includes("Boxe")) {
    if (normSymbol.includes("laranja")) {
      return { graduacao: "1ª Fase", faixa: "Laranja", ordem: 2 };
    }
    if (normSymbol.includes("vermelha")) {
      return { graduacao: "2ª Fase", faixa: "Vermelha", ordem: 3 };
    }
    if (normSymbol.includes("azul")) {
      return { graduacao: "3ª Fase", faixa: "Azul", ordem: 4 };
    }
    if (normSymbol.includes("marrom")) {
      return { graduacao: "4ª Fase", faixa: "Marrom", ordem: 5 };
    }
    if (normSymbol.includes("preta")) {
      return { graduacao: "5ª Fase", faixa: "Preta", ordem: 6 };
    }
    return { graduacao: "Preparatória", faixa: "Branca", ordem: 1 };
  }

  return { graduacao: "Preparatória", faixa: "Branca", ordem: 1 };
}

function normalizarTelefoneWhatsApp(raw?: string): string | null {
  if (!raw) return null;
  const digits = raw.replace(/\D/g, "");
  if (digits.length < 10) return null;
  return digits.startsWith("55") ? digits : `55${digits}`;
}

export default function FichaAlunoModal({
  aluno,
  presencas,
  pagamentos,
  graduacoes,
  exames,
  turmas = [],
  config,
  onClose,
  alunoModalidades = [],
  canManage = true,
  onDarBaixaMensalidade,
  onMudarTurma,
  onEnviarMensagemAviso,
  onAprovarPresenca,
  hideFinanceiro = false,
}: FichaAlunoModalProps) {
  const hojeSp = getDataHojeSaoPaulo();

  // Feedback interno da Ficha 360
  const [feedback, setFeedback] = useState<{
    type: "success" | "error";
    text: string;
    waLink?: string;
  } | null>(null);

  // Estado de mudança de turma
  const [selectedTurmaId, setSelectedTurmaId] = useState<string>(aluno.turmaId || "");
  const [savingTurma, setSavingTurma] = useState<boolean>(false);

  // Estado de baixa inline de mensalidade (detalhada + 1 clique)
  const [baixaPayId, setBaixaPayId] = useState<string | null>(null);
  const [quickBaixaId, setQuickBaixaId] = useState<string | null>(null);
  const [baixaDataPagamento, setBaixaDataPagamento] = useState<string>(hojeSp);
  const [baixaValorPago, setBaixaValorPago] = useState<number>(0);
  const [baixaFormaPagamento, setBaixaFormaPagamento] = useState<string>("PIX");
  const [baixaPixReferencia, setBaixaPixReferencia] = useState<string>("");
  const [baixaObs, setBaixaObs] = useState<string>("");
  const [savingBaixa, setSavingBaixa] = useState<boolean>(false);

  // Estado de aprovação de presença pendente
  const [approvingPresId, setApprovingPresId] = useState<string | null>(null);

  // Estado de envio de mensagem / aviso
  const [msgTitulo, setMsgTitulo] = useState<string>("");
  const [msgTexto, setMsgTexto] = useState<string>("");
  const [msgCanal, setMsgCanal] = useState<"AVISO_PORTAL" | "WHATSAPP">("AVISO_PORTAL");
  const [sendingMsg, setSendingMsg] = useState<boolean>(false);

  useEffect(() => {
    setSelectedTurmaId(aluno.turmaId || "");
  }, [aluno.id, aluno.turmaId]);

  const showToast = (type: "success" | "error", text: string, waLink?: string) => {
    setFeedback({ type, text, waLink });
    if (!waLink) {
      setTimeout(() => setFeedback((prev) => (prev?.text === text ? null : prev)), 5000);
    }
  };

  const formatarData = (dataStr?: string) => {
    if (!dataStr) return "---";
    const formatted = formatarDataBR(dataStr);
    return formatted === "-" ? "---" : formatted;
  };

  // Modalidades do aluno
  const getStudentModalities = () => {
    let raw: string[] = [];
    if (aluno.modalidades && aluno.modalidades.length > 0) {
      raw = aluno.modalidades;
    } else if (aluno.modalidade) {
      raw = aluno.modalidade
        .split(",")
        .map((x) => x.trim())
        .filter(Boolean);
    } else {
      raw = ["Kung Fu"];
    }
    const unique = new Set(
      raw.map((m) => {
        const lowerM = (m || "").toLowerCase();
        if (lowerM.includes("tai chi") || lowerM.includes("taichi")) return "Tai Chi Chuan";
        if (lowerM.includes("boxe") || lowerM.includes("sanda")) return "Boxe Chinês";
        return "Kung Fu";
      })
    );
    return Array.from(unique);
  };

  const studentModsList = getStudentModalities();

  const getGraduationScale = (modName: string) => {
    if (modName === "Tai Chi Chuan") return TAI_CHI_GRADUATIONS;
    if (modName === "Boxe Chinês") return BOXE_CHINES_GRADUATIONS;
    return KUNG_FU_GRADUATIONS;
  };

  const getModalityGraduation = (modName: string) => {
    const studentModalitiesFiltered = alunoModalidades.filter((am) => am.alunoId === aluno.id && am.ativo);
    const found = studentModalitiesFiltered.find((am) => am.modalidade === modName);
    if (found) {
      return {
        graduacaoAtual: found.graduacaoAtual,
        faixaAtual: found.faixaAtual,
        ordemGraduacao: found.ordemGraduacao,
        dataUltimaGraduacao: found.dataUltimaGraduacao,
      };
    }
    const mapped = mapLegacyToNewGrad(aluno.graduacao || aluno.graduacaoAtual || "Preparatória - Branca", modName);
    return {
      graduacaoAtual: mapped.graduacao,
      faixaAtual: mapped.faixa,
      ordemGraduacao: mapped.ordem,
      dataUltimaGraduacao: aluno.dataUltimaGraduacao || "",
    };
  };

  const getNextGraduation = (modName: string, currentOrdem: number) => {
    const list = getGraduationScale(modName);
    const nextItem = list.find((g) => g.ordem === currentOrdem + 1);
    return nextItem ? { graduacao: nextItem.graduacao, faixa: nextItem.faixa } : null;
  };

  // Dados filtrados para este aluno
  const turmaAtual = turmas.find((t) => t.id === aluno.turmaId);
  const filteredPresencas = [...presencas]
    .filter((p) => p.alunoId === aluno.id)
    .sort((a, b) => (b.data || "").localeCompare(a.data || ""));

  const presencasValidasCount = filteredPresencas.filter((p) => isPresencaValidaRealizada(p.status)).length;
  const presencasPendentesCount = filteredPresencas.filter((p) => isPresencaPendente(p.status)).length;
  const presencasProcessadasCount = filteredPresencas.filter((p) => !isPresencaPendente(p.status)).length;
  const taxaFrequencia =
    presencasProcessadasCount > 0 ? Math.round((presencasValidasCount / presencasProcessadasCount) * 100) : 100;
  const resumoSemanal = calcularFrequenciaSemanalAluno(aluno, presencas, hojeSp);

  const filteredPagamentos = [...pagamentos]
    .filter((p) => p.alunoId === aluno.id)
    .sort((a, b) => obterDataVencimento(b).localeCompare(obterDataVencimento(a)));

  const mensalidadesEmAbertoCount = filteredPagamentos.filter((p) => {
    const info = classificarSituacaoMensalidade(p, hojeSp);
    return !info.isPago && !info.isIsento;
  }).length;
  const mensalidadesVencidasCount = filteredPagamentos.filter(
    (p) => classificarSituacaoMensalidade(p, hojeSp).isVencida
  ).length;

  const filteredGraduacoes = [...graduacoes]
    .filter((g) => g.alunoId === aluno.id)
    .sort((a, b) => (b.dataGraduacao || "").localeCompare(a.dataGraduacao || ""));
  const filteredExames = [...exames]
    .filter((e) => e.alunoId === aluno.id)
    .sort((a, b) => (b.dataExame || "").localeCompare(a.dataExame || ""));

  const mensagensEnviadas: MensagemAluno[] = [...(aluno.mensagensEnviadas || [])].sort((a, b) =>
    (b.enviadoEm || "").localeCompare(a.enviadoEm || "")
  );

  const phoneDigits = normalizarTelefoneWhatsApp(aluno.whatsapp || aluno.celular || aluno.telefone);

  const statusColorMap: Record<string, string> = {
    "Em Dia": "bg-emerald-950/70 text-emerald-400 border-emerald-800",
    "EM DIA": "bg-emerald-950/70 text-emerald-400 border-emerald-800",
    Atrasado: "bg-red-950/70 text-red-400 border-red-800",
    ATRASADO: "bg-red-950/70 text-red-400 border-red-800",
    Pendente: "bg-amber-950/70 text-amber-400 border-amber-800",
    PENDENTE: "bg-amber-950/70 text-amber-400 border-amber-800",
    Isento: "bg-blue-950/70 text-blue-400 border-blue-800",
    ISENTO: "bg-blue-950/70 text-blue-400 border-blue-800",
  };

  const scrollToSection = (id: string) => {
    const el = document.getElementById(id);
    if (el) el.scrollIntoView({ behavior: "smooth", block: "start" });
  };

  const handleConfirmarMudarTurma = async () => {
    if (!onMudarTurma || !selectedTurmaId || selectedTurmaId === aluno.turmaId) return;
    setSavingTurma(true);
    try {
      await onMudarTurma(aluno.id, selectedTurmaId);
      const nova = turmas.find((t) => t.id === selectedTurmaId);
      showToast(
        "success",
        `Turma alterada para ${nova ? `${extrairModalidadeLimpa(nova)} (${nova.horario})` : "nova turma"}!`
      );
    } catch (err: any) {
      showToast("error", err?.message || "Erro ao alterar a turma do aluno.");
    } finally {
      setSavingTurma(false);
    }
  };

  const handleOpenBaixa = (pay: Pagamento) => {
    const prev = obterValorPrevisto(pay);
    setBaixaPayId(pay.id);
    setBaixaDataPagamento(hojeSp);
    setBaixaValorPago(prev);
    setBaixaFormaPagamento(pay.formaPagamento || pay.metodo || "PIX");
    setBaixaPixReferencia(pay.pixReferencia || "");
    setBaixaObs(pay.observacoes || "");
  };

  const handleQuickBaixa1Clique = async (pay: Pagamento) => {
    if (!onDarBaixaMensalidade || quickBaixaId || savingBaixa) return;
    setQuickBaixaId(pay.id);
    try {
      await onDarBaixaMensalidade(pay, {
        dataPagamento: hojeSp,
        valorPago: obterValorPrevisto(pay),
        formaPagamento: pay.formaPagamento || pay.metodo || "PIX",
        observacoes: pay.observacoes || "",
      });
      if (baixaPayId === pay.id) setBaixaPayId(null);
      showToast(
        "success",
        `Baixa em 1 clique registrada na competência ${obterCompetencia(pay) || "-"} (vencimento original ${formatarData(
          obterDataVencimento(pay)
        )} preservado).`
      );
    } catch (err: any) {
      showToast("error", err?.message || "Não foi possível registrar a baixa em 1 clique.");
    } finally {
      setQuickBaixaId(null);
    }
  };

  const handleConfirmarBaixa = async (pay: Pagamento) => {
    if (!onDarBaixaMensalidade || savingBaixa || quickBaixaId) return;
    if (!baixaDataPagamento) {
      showToast("error", "Informe a data real de recebimento para dar baixa.");
      return;
    }
    setSavingBaixa(true);
    try {
      await onDarBaixaMensalidade(pay, {
        dataPagamento: baixaDataPagamento,
        valorPago: Number(baixaValorPago) || 0,
        formaPagamento: baixaFormaPagamento,
        observacoes: baixaObs,
        ...(baixaFormaPagamento === "PIX" && baixaPixReferencia.trim()
          ? { pixReferencia: baixaPixReferencia.trim() }
          : {}),
      });
      setBaixaPayId(null);
      showToast(
        "success",
        `Baixa detalhada registrada na competência ${obterCompetencia(pay) || "-"} mantendo o vencimento original (${formatarData(
          obterDataVencimento(pay)
        )}).`
      );
    } catch (err: any) {
      showToast("error", err?.message || "Não foi possível registrar a baixa da mensalidade.");
    } finally {
      setSavingBaixa(false);
    }
  };

  const handleConfirmarEnvioMensagem = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!onEnviarMensagemAviso || sendingMsg) return;
    const textoLimpo = msgTexto.trim();
    const tituloLimpo = msgTitulo.trim() || "Aviso da Academia";
    if (!textoLimpo) {
      showToast("error", "Escreva a mensagem ou selecione um modelo antes de enviar.");
      return;
    }

    setSendingMsg(true);
    try {
      await onEnviarMensagemAviso(aluno.id, {
        titulo: tituloLimpo,
        mensagem: textoLimpo,
        canal: msgCanal,
      });

      const waUrl =
        msgCanal === "WHATSAPP" && phoneDigits
          ? `https://wa.me/${phoneDigits}?text=${encodeURIComponent(
              `*${tituloLimpo}* — Garra de Águia PG\n\nOlá, ${aluno.nome}!\n${textoLimpo}`
            )}`
          : undefined;

      setMsgTitulo("");
      setMsgTexto("");
      showToast(
        "success",
        msgCanal === "WHATSAPP"
          ? waUrl
            ? "Mensagem registrada na ficha! Clique no botão ao lado para abrir no WhatsApp."
            : "Mensagem registrada na ficha (aluno sem número de WhatsApp cadastrado)."
          : "Aviso registrado na ficha e disponível no Portal do Aluno!",
        waUrl
      );
    } catch (err: any) {
      showToast("error", err?.message || "Erro ao salvar mensagem/aviso no Firestore.");
    } finally {
      setSendingMsg(false);
    }
  };

  const handleApprovePresencaInline = async (presId: string) => {
    if (!onAprovarPresenca || approvingPresId) return;
    setApprovingPresId(presId);
    try {
      await onAprovarPresenca(presId);
      showToast("success", "Presença aprovada diretamente pela Ficha 360!");
    } catch (err: any) {
      showToast("error", err?.message || "Erro ao aprovar presença.");
    } finally {
      setApprovingPresId(null);
    }
  };

  return (
    <div
      className="fixed inset-0 bg-black/85 backdrop-blur-sm z-50 flex items-center justify-center p-2 sm:p-4"
      role="dialog"
      aria-modal="true"
      aria-label={`Ficha 360 de ${aluno.nome}`}
    >
      <div className="bg-zinc-950 border border-zinc-800 rounded-3xl max-w-5xl w-full max-h-[94vh] overflow-hidden flex flex-col text-left shadow-2xl animate-fadeIn">
        {/* CABEÇALHO UNIFICADO DA FICHA 360 */}
        <div className="p-4 sm:p-5 border-b border-zinc-900 bg-[#121212] flex flex-col gap-3">
          <div className="flex items-start sm:items-center justify-between gap-3">
            <div className="flex items-center gap-3.5 min-w-0">
              {aluno.foto ? (
                <img
                  src={aluno.foto}
                  alt={aluno.nome}
                  referrerPolicy="no-referrer"
                  className="w-14 h-14 rounded-full object-cover border-2 border-red-800 shrink-0"
                />
              ) : (
                <div className="w-14 h-14 rounded-full bg-zinc-900 border border-zinc-800 flex items-center justify-center text-amber-400 text-lg font-black uppercase shrink-0">
                  {aluno.nome?.substring(0, 2) || "AL"}
                </div>
              )}

              <div className="space-y-1 min-w-0">
                <div className="flex flex-wrap items-center gap-1.5">
                  <span className="px-2 py-0.5 rounded bg-red-950/70 border border-red-800 text-[9px] font-mono font-black uppercase text-red-300 tracking-wider">
                    Ficha 360°
                  </span>
                  <h3 className="text-sm sm:text-base font-black text-white uppercase tracking-wider font-sans truncate">
                    {aluno.nome}
                  </h3>
                  {!hideFinanceiro && (
                    <span
                      className={`px-2 py-0.5 text-[9px] uppercase font-black font-mono rounded border ${
                        statusColorMap[aluno.statusFinanceiro] || statusColorMap["PENDENTE"]
                      }`}
                    >
                      {aluno.statusFinanceiro || "PENDENTE"}
                    </span>
                  )}
                  <span
                    className={`px-2 py-0.5 text-[9px] uppercase font-black font-mono rounded border ${
                      (aluno.status || "").toLowerCase() === "ativo"
                        ? "bg-emerald-950/40 text-emerald-400 border-emerald-900"
                        : "bg-zinc-900 text-zinc-400 border-zinc-800"
                    }`}
                  >
                    {aluno.status || "Ativo"}
                  </span>
                </div>

                <p className="text-[10.5px] text-zinc-400 font-mono flex flex-wrap items-center gap-x-2 gap-y-0.5">
                  <span>Matrícula: {formatarData(aluno.dataMatricula)}</span>
                  <span>•</span>
                  <span className="text-amber-400 font-bold uppercase">
                    {aluno.graduacao || aluno.graduacaoAtual || "Preparatória - Branca"}
                  </span>
                  {turmaAtual && (
                    <>
                      <span>•</span>
                      <span className="text-zinc-300">
                        {extrairModalidadeLimpa(turmaAtual)} ({turmaAtual.horario})
                      </span>
                    </>
                  )}
                </p>
              </div>
            </div>

            <button
              type="button"
              onClick={onClose}
              className="p-2 rounded-xl bg-zinc-900 hover:bg-zinc-800 border border-zinc-800 transition-colors text-zinc-400 hover:text-white font-extrabold text-[10px] uppercase font-mono shrink-0 cursor-pointer flex items-center gap-1"
            >
              <X className="w-3.5 h-3.5" />
              Fechar
            </button>
          </div>

          {/* RESUMO 360 + ATALHOS INTERNOS (TUDO NA MESMA TELA) */}
          <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-2 pt-2 border-t border-zinc-900/90">
            <div className={`grid grid-cols-2 ${hideFinanceiro ? "sm:grid-cols-2" : "sm:grid-cols-4"} gap-2 text-[10px] font-mono`}>
              <div className="bg-black/50 border border-zinc-900 rounded-xl px-2.5 py-1.5">
                <span className="text-zinc-500 block text-[8.5px] uppercase">Frequência Geral</span>
                <strong className="text-emerald-400">{taxaFrequencia}%</strong>{" "}
                <span className="text-zinc-500">({presencasValidasCount} aulas)</span>
              </div>
              {!hideFinanceiro && (
                <div className="bg-black/50 border border-zinc-900 rounded-xl px-2.5 py-1.5">
                  <span className="text-zinc-500 block text-[8.5px] uppercase">Em Aberto</span>
                  <strong className={mensalidadesVencidasCount > 0 ? "text-rose-400" : "text-amber-400"}>
                    {mensalidadesEmAbertoCount} {mensalidadesEmAbertoCount === 1 ? "mensalidade" : "mensalidades"}
                  </strong>
                </div>
              )}
              {!hideFinanceiro && (
                <div className="bg-black/50 border border-zinc-900 rounded-xl px-2.5 py-1.5">
                  <span className="text-zinc-500 block text-[8.5px] uppercase">Mensalidade Base</span>
                  <strong className="text-zinc-200">R$ {(aluno.mensalidade || 0).toFixed(2)}</strong>
                </div>
              )}
              <div className="bg-black/50 border border-zinc-900 rounded-xl px-2.5 py-1.5">
                <span className="text-zinc-500 block text-[8.5px] uppercase">Mensagens</span>
                <strong className="text-sky-400">{mensagensEnviadas.length} enviadas</strong>
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-1 text-[9.5px] font-mono">
              {[
                { id: "ficha360-dados", label: "Dados" },
                { id: "ficha360-turma", label: "Turma" },
                { id: "ficha360-graduacao", label: "Graduação" },
                ...(!hideFinanceiro ? [{ id: "ficha360-financeiro", label: "Financeiro" }] : []),
                { id: "ficha360-presencas", label: "Presenças" },
                { id: "ficha360-mensagens", label: "Avisos" },
              ].map((sec) => (
                <button
                  key={sec.id}
                  type="button"
                  onClick={() => scrollToSection(sec.id)}
                  className="px-2 py-1 rounded-lg bg-zinc-900 hover:bg-zinc-800 border border-zinc-800 text-zinc-300 hover:text-white cursor-pointer transition-colors"
                >
                  {sec.label}
                </button>
              ))}
            </div>
          </div>
        </div>

        {/* FEEDBACK DE AÇÃO */}
        {feedback && (
          <div
            className={`mx-4 mt-3 p-2.5 rounded-xl border text-xs font-mono flex flex-wrap items-center justify-between gap-2 animate-fadeIn ${
              feedback.type === "success"
                ? "bg-emerald-950/60 border-emerald-800 text-emerald-300"
                : "bg-red-950/60 border-red-800 text-red-300"
            }`}
          >
            <span className="flex items-center gap-1.5">
              <CheckCircle2 className="w-4 h-4 shrink-0" />
              {feedback.text}
            </span>
            <div className="flex items-center gap-2">
              {feedback.waLink && (
                <a
                  href={feedback.waLink}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="px-2.5 py-1 rounded-lg bg-emerald-700 hover:bg-emerald-600 text-white text-[10px] font-black uppercase flex items-center gap-1"
                >
                  <ExternalLink className="w-3 h-3" />
                  Abrir WhatsApp
                </a>
              )}
              <button
                type="button"
                onClick={() => setFeedback(null)}
                className="text-zinc-400 hover:text-white cursor-pointer"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            </div>
          </div>
        )}

        {/* CORPO ÚNICO COM TODOS OS BLOCOS DA FICHA 360 */}
        <div className="p-4 sm:p-6 flex-1 overflow-y-auto space-y-5 bg-[#0e0e0e]">
          {/* LINHA 1: DADOS & CONTATO + TURMA & GRADE */}
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
            {/* BLOCO 1: DADOS E CONTATO */}
            <section
              id="ficha360-dados"
              className="bg-zinc-950 border border-zinc-900 rounded-2xl p-4 space-y-3"
            >
              <div className="flex items-center justify-between border-b border-zinc-900 pb-2">
                <h4 className="text-[11px] font-mono text-amber-500 font-black uppercase tracking-wider flex items-center gap-1.5">
                  <User className="w-3.5 h-3.5" />
                  Dados &amp; Contato
                </h4>
                <span className="text-[9.5px] font-mono text-zinc-500">
                  Plano: {aluno.planoTipo ? aluno.planoTipo.replace("_", " ") : "Não definido"}
                </span>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-x-4 gap-y-2 text-[11px] font-mono">
                <div>
                  <span className="text-zinc-500 text-[9.5px] block">CPF / RG</span>
                  <span className="text-zinc-200 font-bold">
                    {aluno.cpf || "---"} {aluno.rg ? `· RG ${aluno.rg}` : ""}
                  </span>
                </div>
                <div>
                  <span className="text-zinc-500 text-[9.5px] block">Nascimento</span>
                  <span className="text-zinc-200 font-bold">{formatarData(aluno.dataNascimento)}</span>
                </div>
                <div>
                  <span className="text-zinc-500 text-[9.5px] block">Responsável</span>
                  <span className="text-zinc-200 font-bold uppercase">{aluno.responsavel || "O próprio"}</span>
                </div>
                {!hideFinanceiro && (
                  <div>
                    <span className="text-zinc-500 text-[9.5px] block">Dia Vencimento</span>
                    <span className="text-zinc-200 font-bold">
                      Dia {aluno.diaVencimento || config?.diaVencimentoPadrao || 5}
                    </span>
                  </div>
                )}
              </div>

              <div className="border-t border-zinc-900 pt-2.5 space-y-2 text-[11px] font-mono">
                <div className="flex items-center justify-between gap-2 flex-wrap">
                  <span className="text-zinc-400 flex items-center gap-1.5">
                    <Phone className="w-3.5 h-3.5 text-emerald-400 shrink-0" />
                    <span>WhatsApp / Tel:</span>
                    <strong className="text-emerald-400">
                      {aluno.whatsapp || aluno.celular || aluno.telefone || "---"}
                    </strong>
                  </span>
                  {phoneDigits && (
                    <a
                      href={`https://wa.me/${phoneDigits}`}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="px-2 py-1 rounded-lg bg-emerald-950/70 hover:bg-emerald-900/70 border border-emerald-800/70 text-emerald-300 text-[9.5px] font-bold flex items-center gap-1"
                    >
                      <ExternalLink className="w-3 h-3" />
                      WhatsApp
                    </a>
                  )}
                </div>

                <div className="flex items-center gap-1.5 text-zinc-300 break-all">
                  <Mail className="w-3.5 h-3.5 text-zinc-500 shrink-0" />
                  <span className="text-zinc-500">E-mail:</span>
                  <strong className="select-all text-zinc-200">{aluno.email || "---"}</strong>
                </div>

                <div className="flex items-start gap-1.5 text-zinc-300">
                  <MapPin className="w-3.5 h-3.5 text-zinc-500 shrink-0 mt-0.5" />
                  <span className="text-zinc-400 text-[10.5px]">
                    {aluno.endereco || "Endereço não cadastrado."}
                  </span>
                </div>

                {aluno.observacoes && (
                  <div className="bg-zinc-900/70 border border-zinc-800 rounded-xl p-2.5 text-[10.5px] text-zinc-300">
                    <span className="text-[9px] uppercase text-amber-400 block font-bold mb-0.5">
                      Observações Marciais / Médicas:
                    </span>
                    {aluno.observacoes}
                  </div>
                )}
              </div>
            </section>

            {/* BLOCO 2: TURMA & GRADE (COM TROCA DE TURMA NA PRÓPRIA FICHA) */}
            <section
              id="ficha360-turma"
              className="bg-zinc-950 border border-zinc-900 rounded-2xl p-4 space-y-3 flex flex-col justify-between"
            >
              <div className="space-y-3">
                <div className="flex items-center justify-between border-b border-zinc-900 pb-2">
                  <h4 className="text-[11px] font-mono text-amber-500 font-black uppercase tracking-wider flex items-center gap-1.5">
                    <BookOpen className="w-3.5 h-3.5" />
                    Turma &amp; Grade Semanal
                  </h4>
                  <span className="text-[9.5px] font-mono text-zinc-400">
                    Semana: {resumoSemanal.realizadas}
                    {resumoSemanal.contratadas ? `/${resumoSemanal.contratadas}` : ""} aulas
                  </span>
                </div>

                {turmaAtual ? (
                  <div className="bg-black/60 border border-zinc-900 rounded-xl p-3 space-y-1.5 text-xs font-mono">
                    <div className="flex items-center justify-between gap-2 flex-wrap">
                      <span className="font-black text-white text-sm uppercase">
                        {extrairModalidadeLimpa(turmaAtual)}
                      </span>
                      <span className="px-2 py-0.5 rounded bg-zinc-900 border border-zinc-800 text-[9px] text-amber-400 uppercase font-bold">
                        {turmaAtual.categoria}
                      </span>
                    </div>
                    <p className="text-zinc-300 text-[11px]">{turmaAtual.nomeEstilo}</p>
                    <div className="flex flex-wrap gap-x-4 gap-y-1 text-[10.5px] text-zinc-400 pt-1">
                      <span className="flex items-center gap-1">
                        <Clock className="w-3 h-3 text-amber-400" />
                        {turmaAtual.horario}
                      </span>
                      <span className="flex items-center gap-1">
                        <Calendar className="w-3 h-3 text-amber-400" />
                        {turmaAtual.diasSemana?.join(" • ") || "Dias não definidos"}
                      </span>
                    </div>
                    <p className="text-[10px] text-zinc-500">
                      Instrutor: <strong className="text-zinc-300">{turmaAtual.instrutorNome || "A definir"}</strong>
                    </p>
                  </div>
                ) : (
                  <div className="bg-black/60 border border-amber-900/40 rounded-xl p-3 text-xs font-mono text-amber-300">
                    Nenhuma turma vinculada atualmente (Modalidade registrada: {aluno.modalidade || "Livre"}).
                  </div>
                )}

                <div className="text-[10.5px] font-mono text-zinc-400">
                  <span className="text-zinc-500">Modalidades ativas: </span>
                  <strong className="text-zinc-200">{studentModsList.join(", ")}</strong>
                </div>
              </div>

              {/* AÇÃO: MUDAR DE TURMA SEM TROCAR DE ABA */}
              {canManage && onMudarTurma && turmas.length > 0 && (
                <div className="border-t border-zinc-900 pt-3 space-y-2">
                  <label className="text-[10px] font-mono font-bold uppercase text-zinc-400 block">
                    Mudar de turma diretamente pela ficha
                  </label>
                  <div className="flex flex-col sm:flex-row gap-2">
                    <select
                      value={selectedTurmaId}
                      onChange={(e) => setSelectedTurmaId(e.target.value)}
                      className="flex-1 bg-zinc-900 border border-zinc-800 rounded-xl px-3 py-2 text-[11px] font-mono text-white focus:outline-none focus:border-amber-500"
                    >
                      <option value="">-- Selecione a nova turma --</option>
                      {turmas.map((t) => (
                        <option key={t.id} value={t.id}>
                          {t.nomeEstilo} · {t.diasSemana?.join("/")} · {t.horario}
                        </option>
                      ))}
                    </select>
                    <button
                      type="button"
                      disabled={savingTurma || !selectedTurmaId || selectedTurmaId === aluno.turmaId}
                      onClick={handleConfirmarMudarTurma}
                      className="px-3.5 py-2 rounded-xl bg-red-800 hover:bg-red-700 disabled:opacity-45 text-white text-[10.5px] font-black uppercase tracking-wider shrink-0 cursor-pointer transition-colors flex items-center justify-center gap-1.5"
                    >
                      <RefreshCw className={`w-3.5 h-3.5 ${savingTurma ? "animate-spin" : ""}`} />
                      {savingTurma ? "Salvando..." : "Mudar de Turma"}
                    </button>
                  </div>
                </div>
              )}
            </section>
          </div>

          {/* BLOCO 3: GRADUAÇÃO / FAIXA & PROGRESSO */}
          <section
            id="ficha360-graduacao"
            className="bg-zinc-950 border border-zinc-900 rounded-2xl p-4 space-y-3"
          >
            <div className="flex items-center justify-between border-b border-zinc-900 pb-2 flex-wrap gap-2">
              <h4 className="text-[11px] font-mono text-amber-500 font-black uppercase tracking-wider flex items-center gap-1.5">
                <Award className="w-3.5 h-3.5" />
                Graduação / Faixa &amp; Progresso
              </h4>
              <span className="text-[10px] font-mono text-zinc-400">
                Última promoção: <strong className="text-zinc-200">{formatarData(aluno.dataUltimaGraduacao)}</strong>
              </span>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
              {studentModsList.map((modName) => {
                const gradInfo = getModalityGraduation(modName);
                const scale = getGraduationScale(modName);
                const totalEtapas = scale.length;
                const pctProgresso = Math.min(100, Math.round((gradInfo.ordemGraduacao / totalEtapas) * 100));
                const nextGrad = getNextGraduation(modName, gradInfo.ordemGraduacao);
                const icon = modName === "Kung Fu" ? "🥋" : modName === "Tai Chi Chuan" ? "☯" : "🥊";

                return (
                  <div
                    key={modName}
                    className="bg-black/60 border border-zinc-900 rounded-xl p-3.5 space-y-2.5 font-mono"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-xs font-black text-white uppercase font-sans">
                        {icon} {modName}
                      </span>
                      <span className="text-[10px] text-amber-400 font-bold">
                        Etapa {gradInfo.ordemGraduacao}/{totalEtapas} ({pctProgresso}%)
                      </span>
                    </div>

                    <div className="w-full h-2 bg-zinc-900 rounded-full overflow-hidden border border-zinc-800">
                      <div
                        className="h-full bg-gradient-to-r from-red-700 to-amber-500 transition-all"
                        style={{ width: `${pctProgresso}%` }}
                      />
                    </div>

                    <div className="grid grid-cols-2 gap-2 text-[10.5px]">
                      <div>
                        <span className="text-zinc-500 text-[9px] uppercase block">Atual</span>
                        <strong className="text-zinc-100">
                          {gradInfo.graduacaoAtual} · {gradInfo.faixaAtual}
                        </strong>
                      </div>
                      <div className="text-right">
                        <span className="text-zinc-500 text-[9px] uppercase block">Próxima</span>
                        {nextGrad ? (
                          <strong className="text-emerald-400">
                            {nextGrad.graduacao} · {nextGrad.faixa}
                          </strong>
                        ) : (
                          <strong className="text-indigo-400">Grau máximo</strong>
                        )}
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>

            {(filteredExames.length > 0 || filteredGraduacoes.length > 0) && (
              <div className="space-y-1.5 pt-1">
                <span className="text-[10px] font-mono uppercase text-zinc-400 font-bold flex items-center gap-1">
                  <TrendingUp className="w-3 h-3 text-amber-400" />
                  Histórico de Exames e Promoções ({filteredExames.length + filteredGraduacoes.length})
                </span>
                <div className="grid grid-cols-1 md:grid-cols-2 gap-2 max-h-40 overflow-y-auto pr-0.5">
                  {filteredExames.map((ex) => (
                    <div
                      key={ex.id}
                      className="p-2.5 rounded-xl bg-black/50 border border-zinc-900 text-[10.5px] font-mono space-y-0.5"
                    >
                      <div className="flex justify-between items-center gap-2">
                        <span className="font-bold text-amber-400 truncate">Exame: {ex.graduacaoPretendida}</span>
                        <span
                          className={`px-1.5 py-0.5 rounded text-[8.5px] font-black uppercase ${
                            (ex.resultado || "").toLowerCase() === "aprovado"
                              ? "bg-emerald-950 text-emerald-400 border border-emerald-900"
                              : (ex.resultado || "").toLowerCase() === "reprovado"
                              ? "bg-red-950 text-red-400 border border-red-900"
                              : "bg-amber-950 text-amber-400 border border-amber-900"
                          }`}
                        >
                          {ex.resultado}
                        </span>
                      </div>
                      <p className="text-zinc-400 text-[10px]">
                        Data: {formatarData(ex.dataExame)} · Téc {ex.notaTecnica} / Teor {ex.notaTeorica} · {ex.avaliador}
                      </p>
                    </div>
                  ))}
                  {filteredGraduacoes.map((g) => (
                    <div
                      key={g.id}
                      className="p-2.5 rounded-xl bg-black/50 border border-zinc-900 text-[10.5px] font-mono space-y-0.5"
                    >
                      <div className="flex justify-between items-center gap-2">
                        <span className="font-bold text-white truncate">Promoção: {g.graduacaoNova}</span>
                        <span className="text-zinc-500 text-[9.5px]">{formatarData(g.dataGraduacao)}</span>
                      </div>
                      <p className="text-zinc-400 text-[10px]">
                        De: {g.graduacaoAnterior} · Avaliador: {g.avaliador || "Professor Décio"}
                      </p>
                    </div>
                  ))}
                </div>
              </div>
            )}
          </section>

          {/* BLOCO 4: FINANCEIRO (MENSALIDADES POR COMPETÊNCIA MM/AAAA + DAR BAIXA NA FICHA) */}
          {!hideFinanceiro && (
          <section
            id="ficha360-financeiro"
            className="bg-zinc-950 border border-zinc-900 rounded-2xl p-4 space-y-3"
          >
            <div className="flex items-center justify-between border-b border-zinc-900 pb-2 flex-wrap gap-2">
              <h4 className="text-[11px] font-mono text-emerald-400 font-black uppercase tracking-wider flex items-center gap-1.5">
                <DollarSign className="w-3.5 h-3.5" />
                Financeiro &amp; Mensalidades por Competência ({filteredPagamentos.length})
              </h4>
              <div className="flex items-center gap-3 text-[10px] font-mono">
                <span className="text-zinc-400">
                  Mensalidade regular:{" "}
                  <strong className="text-emerald-400">R$ {(aluno.mensalidade || 0).toFixed(2)}</strong>
                </span>
                {aluno.descontoFamiliaTipo && aluno.descontoFamiliaTipo !== "nenhum" && (
                  <span className="text-amber-400">
                    Desc. Família:{" "}
                    {aluno.descontoFamiliaTipo === "percentual"
                      ? `-${aluno.descontoFamiliaValor || 0}%`
                      : `-R$ ${aluno.descontoFamiliaValor || 0}`}
                  </span>
                )}
              </div>
            </div>

            {filteredPagamentos.length === 0 ? (
              <div className="text-center py-6 bg-black/50 rounded-xl border border-zinc-900 text-zinc-500 text-xs font-mono">
                Não existem mensalidades lançadas para este aluno até o momento.
              </div>
            ) : (
              <div className="space-y-2 max-h-72 overflow-y-auto pr-0.5">
                {filteredPagamentos.map((pay) => {
                  const info = classificarSituacaoMensalidade(pay, hojeSp);
                  const comp = obterCompetencia(pay);
                  const venc = obterDataVencimento(pay);
                  const pgto = obterDataPagamento(pay);
                  const valorPrev = obterValorPrevisto(pay);
                  const valorPago = obterValorPago(pay);
                  const isEditingThis = baixaPayId === pay.id;

                  return (
                    <div
                      key={pay.id}
                      className="p-3 bg-black/60 border border-zinc-900 rounded-xl space-y-2.5 text-xs font-mono"
                    >
                      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                        <div className="space-y-0.5">
                          <div className="flex items-center gap-2 flex-wrap">
                            <span className="font-black text-white">
                              Competência {comp || "Não informada"}
                            </span>
                            <span
                              className={`px-1.5 py-0.5 rounded text-[8.5px] font-black uppercase border ${
                                info.codigo === "PAGO_ANTECIPADO"
                                  ? "bg-teal-950 text-teal-300 border-teal-800"
                                  : info.isPago
                                  ? "bg-emerald-950 text-emerald-400 border-emerald-900"
                                  : info.isVencida
                                  ? "bg-red-950 text-red-400 border-red-900"
                                  : info.isIsento
                                  ? "bg-blue-950 text-blue-400 border-blue-900"
                                  : "bg-amber-950 text-amber-400 border-amber-900"
                              }`}
                            >
                              {info.label}
                            </span>
                          </div>
                          <p className="text-[10.5px] text-zinc-400">
                            Vencimento original: <strong className="text-zinc-200">{formatarData(venc)}</strong> ·
                            Previsto: <strong className="text-zinc-200">R$ {valorPrev.toFixed(2)}</strong>
                            {info.isPago && (
                              <>
                                {" "}
                                · Pago: <strong className="text-emerald-400">R$ {valorPago.toFixed(2)}</strong> em{" "}
                                <strong className="text-emerald-300">{pgto ? formatarData(pgto) : "Sem data"}</strong>{" "}
                                ({pay.formaPagamento || pay.metodo || "PIX"})
                                {pay.pixReferencia ? ` · Ref. Pix: ${pay.pixReferencia}` : ""}
                              </>
                            )}
                          </p>
                          {(pay.lembrete3DiasEnviadoEm || pay.cobrancaEnviadaEm) && (
                            <p className="text-[9.5px] text-sky-400">
                              {pay.lembrete3DiasEnviadoEm && `Lembrete em ${formatarData(pay.lembrete3DiasEnviadoEm.slice(0, 10))} `}
                              {pay.cobrancaEnviadaEm && `• Cobrança enviada em ${formatarData(pay.cobrancaEnviadaEm.slice(0, 10))}`}
                            </p>
                          )}
                          {info.inconsistencias.length > 0 && (
                            <p className="text-[9.5px] text-amber-400">
                              ⚠️ {info.inconsistencias.join(" • ")}
                            </p>
                          )}
                        </div>

                        {canManage && onDarBaixaMensalidade && !info.isPago && !info.isIsento && (
                          <div className="flex flex-wrap items-center gap-1.5 shrink-0">
                            <button
                              type="button"
                              disabled={quickBaixaId === pay.id || savingBaixa}
                              onClick={() => handleQuickBaixa1Clique(pay)}
                              title="Baixa rápida em 1 clique com data de hoje e valor previsto, preservando vencimento e competência"
                              className="px-3 py-1.5 rounded-lg bg-emerald-700 hover:bg-emerald-600 disabled:opacity-50 text-white text-[10px] font-black uppercase tracking-wider cursor-pointer transition-colors"
                            >
                              {quickBaixaId === pay.id ? "Baixando..." : "Baixa 1 clique"}
                            </button>
                            <button
                              type="button"
                              onClick={() => (isEditingThis ? setBaixaPayId(null) : handleOpenBaixa(pay))}
                              className="px-3 py-1.5 rounded-lg bg-amber-600 hover:bg-amber-500 text-black text-[10px] font-black uppercase tracking-wider cursor-pointer transition-colors"
                            >
                              {isEditingThis ? "Cancelar" : "Baixa detalhada"}
                            </button>
                          </div>
                        )}
                      </div>

                      {/* FORMULÁRIO INLINE DE BAIXA PRESERVANDO COMPETÊNCIA E VENCIMENTO ORIGINAL */}
                      {isEditingThis && (
                        <div className="bg-zinc-950 border border-amber-800/60 rounded-xl p-3 space-y-2.5 animate-fadeIn">
                          <p className="text-[10px] text-amber-300 font-bold">
                            Confirmar baixa detalhada da competência {comp || "-"} (vencimento original {formatarData(venc)}{" "}
                            permanecerá inalterado):
                          </p>
                          <div className="grid grid-cols-1 sm:grid-cols-3 gap-2 text-[11px]">
                            <div>
                              <label className="text-[9px] text-zinc-400 uppercase block mb-1">
                                Data real do pagamento
                              </label>
                              <input
                                type="date"
                                value={baixaDataPagamento}
                                onChange={(e) => setBaixaDataPagamento(e.target.value)}
                                className="w-full bg-zinc-900 border border-zinc-800 rounded-lg px-2.5 py-1.5 text-white"
                              />
                            </div>
                            <div>
                              <label className="text-[9px] text-zinc-400 uppercase block mb-1">
                                Valor recebido (R$)
                              </label>
                              <input
                                type="number"
                                step="0.01"
                                min="0"
                                value={baixaValorPago}
                                onChange={(e) => setBaixaValorPago(Number(e.target.value))}
                                className="w-full bg-zinc-900 border border-zinc-800 rounded-lg px-2.5 py-1.5 text-white"
                              />
                            </div>
                            <div>
                              <label className="text-[9px] text-zinc-400 uppercase block mb-1">
                                Forma de pagamento
                              </label>
                              <select
                                value={baixaFormaPagamento}
                                onChange={(e) => setBaixaFormaPagamento(e.target.value)}
                                className="w-full bg-zinc-900 border border-zinc-800 rounded-lg px-2.5 py-1.5 text-white"
                              >
                                <option value="PIX">PIX</option>
                                <option value="Dinheiro">Dinheiro</option>
                                <option value="Cartão Débito">Cartão Débito</option>
                                <option value="Cartão Crédito">Cartão Crédito</option>
                                <option value="Transferência">Transferência</option>
                              </select>
                            </div>
                          </div>
                          {baixaFormaPagamento === "PIX" && (
                            <div>
                              <label className="text-[9px] text-zinc-400 uppercase block mb-1">
                                Referência / Comprovante Pix (opcional)
                              </label>
                              <input
                                type="text"
                                placeholder="Ex: E2E123456... ou Comprovante Nubank #01"
                                value={baixaPixReferencia}
                                onChange={(e) => setBaixaPixReferencia(e.target.value)}
                                className="w-full bg-zinc-900 border border-zinc-800 rounded-lg px-2.5 py-1.5 text-[11px] text-white"
                              />
                            </div>
                          )}
                          <div className="flex flex-col sm:flex-row gap-2 items-stretch sm:items-center">
                            <input
                              type="text"
                              placeholder="Observação opcional (ex: recebido na recepção)"
                              value={baixaObs}
                              onChange={(e) => setBaixaObs(e.target.value)}
                              className="flex-1 bg-zinc-900 border border-zinc-800 rounded-lg px-2.5 py-1.5 text-[11px] text-white"
                            />
                            <button
                              type="button"
                              disabled={savingBaixa}
                              onClick={() => handleConfirmarBaixa(pay)}
                              className="px-3.5 py-1.5 rounded-lg bg-emerald-700 hover:bg-emerald-600 disabled:opacity-50 text-white text-[10px] font-black uppercase tracking-wider cursor-pointer shrink-0"
                            >
                              {savingBaixa ? "Salvando..." : "Confirmar Baixa"}
                            </button>
                          </div>
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            )}
          </section>
          )}

          {/* LINHA FINAL: PRESENÇAS RECENTES + MENSAGENS / AVISOS ENVIADOS */}
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
            {/* BLOCO 5: PRESENÇAS RECENTES */}
            <section
              id="ficha360-presencas"
              className="bg-zinc-950 border border-zinc-900 rounded-2xl p-4 space-y-3 flex flex-col"
            >
              <div className="flex items-center justify-between border-b border-zinc-900 pb-2 gap-2 flex-wrap">
                <h4 className="text-[11px] font-mono text-emerald-400 font-black uppercase tracking-wider flex items-center gap-1.5">
                  <Clock className="w-3.5 h-3.5" />
                  Presenças Recentes ({filteredPresencas.length})
                </h4>
                <div className="flex items-center gap-2 text-[9.5px] font-mono">
                  <span className="text-emerald-400 font-bold">{presencasValidasCount} confirmadas</span>
                  {presencasPendentesCount > 0 && (
                    <span className="text-amber-400 font-bold">· {presencasPendentesCount} pendentes</span>
                  )}
                </div>
              </div>

              {filteredPresencas.length === 0 ? (
                <div className="text-center py-8 bg-black/50 rounded-xl border border-zinc-900 text-zinc-500 text-xs font-mono">
                  Nenhum registro de presença arquivado para este aluno.
                </div>
              ) : (
                <div className="space-y-1.5 max-h-72 overflow-y-auto pr-0.5">
                  {filteredPresencas.slice(0, 20).map((p) => {
                    const pendente = isPresencaPendente(p.status);
                    const aprovada = isPresencaValidaRealizada(p.status);
                    return (
                      <div
                        key={p.id}
                        className="p-2.5 bg-black/60 border border-zinc-900 rounded-xl flex items-center justify-between gap-2 text-xs font-mono"
                      >
                        <div className="min-w-0 space-y-0.5">
                          <p className="font-bold text-white">
                            {formatarData(p.data)}{" "}
                            <span className="text-zinc-400 font-normal text-[10.5px]">
                              · {p.modalidade || "Kung Fu"} {p.horario ? `(${p.horario})` : ""}
                            </span>
                          </p>
                          <p className="text-[9.5px] text-zinc-500 truncate">
                            {p.solicitadoPorAluno ? "Check-in do aluno" : "Chamada do professor"}
                            {p.observacao ? ` · "${p.observacao}"` : ""}
                          </p>
                        </div>

                        <div className="flex items-center gap-1.5 shrink-0">
                          <span
                            className={`px-2 py-0.5 rounded text-[8.5px] font-black uppercase border ${
                              aprovada
                                ? "bg-emerald-950 text-emerald-400 border-emerald-900"
                                : pendente
                                ? "bg-amber-950 text-amber-400 border-amber-900"
                                : "bg-red-950 text-red-400 border-red-900"
                            }`}
                          >
                            {aprovada ? "Presente" : pendente ? "Pendente" : p.status === "REJECTED" ? "Faltou" : p.status}
                          </span>
                          {canManage && pendente && onAprovarPresenca && (
                            <button
                              type="button"
                              disabled={approvingPresId === p.id}
                              onClick={() => handleApprovePresencaInline(p.id)}
                              className="px-2 py-1 rounded-lg bg-emerald-800 hover:bg-emerald-700 disabled:opacity-50 text-white text-[9.5px] font-black uppercase cursor-pointer flex items-center gap-1"
                            >
                              <Check className="w-3 h-3" />
                              {approvingPresId === p.id ? "..." : "Aprovar"}
                            </button>
                          )}
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </section>

            {/* BLOCO 6: MENSAGENS / AVISOS ENVIADOS + ENVIO DIRETO NA FICHA */}
            <section
              id="ficha360-mensagens"
              className="bg-zinc-950 border border-zinc-900 rounded-2xl p-4 space-y-3 flex flex-col"
            >
              <div className="flex items-center justify-between border-b border-zinc-900 pb-2 gap-2">
                <h4 className="text-[11px] font-mono text-sky-400 font-black uppercase tracking-wider flex items-center gap-1.5">
                  <MessageSquare className="w-3.5 h-3.5" />
                  Mensagens &amp; Avisos Enviados ({mensagensEnviadas.length})
                </h4>
                <span className="text-[9.5px] font-mono text-zinc-500">Portal &amp; WhatsApp</span>
              </div>

              {config?.avisoMural && (
                <div className="bg-amber-950/20 border border-amber-900/40 rounded-xl p-2.5 text-[10.5px] font-mono text-amber-200/90 space-y-0.5">
                  <span className="text-[9px] font-black uppercase text-amber-400 flex items-center gap-1">
                    <Megaphone className="w-3 h-3" />
                    Aviso Geral Ativo no Mural:
                  </span>
                  <p className="text-zinc-300 leading-snug">{config.avisoMural}</p>
                </div>
              )}

              {/* FORMULÁRIO DE ENVIO SEM TROCAR DE ABA */}
              {canManage && onEnviarMensagemAviso && (
                <form onSubmit={handleConfirmarEnvioMensagem} className="bg-black/60 border border-zinc-900 rounded-xl p-3 space-y-2.5">
                  <div className="flex flex-wrap items-center gap-1">
                    {[
                      {
                        label: "Lembrete Mensalidade",
                        titulo: "Lembrete de Mensalidade",
                        texto:
                          "Passando para lembrar da mensalidade em aberto. Qualquer dúvida ou envio de comprovante, estamos à disposição!",
                      },
                      {
                        label: "Convocação Exame",
                        titulo: "Convocação para Exame de Faixa",
                        texto:
                          "Você está apto(a) para avaliação de graduação! Converse com o professor no próximo treino sobre datas e requisitos.",
                      },
                      {
                        label: "Aviso de Treino",
                        titulo: "Comunicado de Treino",
                        texto:
                          "Lembrete importante sobre os treinos desta semana. Contamos com sua presença no tatame!",
                      },
                    ].map((tpl) => (
                      <button
                        key={tpl.label}
                        type="button"
                        onClick={() => {
                          setMsgTitulo(tpl.titulo);
                          setMsgTexto(tpl.texto);
                        }}
                        className="px-2 py-0.5 rounded-md bg-zinc-900 hover:bg-zinc-800 border border-zinc-800 text-[9.5px] font-mono text-zinc-300 cursor-pointer"
                      >
                        + {tpl.label}
                      </button>
                    ))}
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-2 text-[11px] font-mono">
                    <input
                      type="text"
                      placeholder="Título do aviso..."
                      value={msgTitulo}
                      onChange={(e) => setMsgTitulo(e.target.value)}
                      className="sm:col-span-2 bg-zinc-900 border border-zinc-800 rounded-lg px-2.5 py-1.5 text-white placeholder-zinc-500"
                    />
                    <select
                      value={msgCanal}
                      onChange={(e) => setMsgCanal(e.target.value as "AVISO_PORTAL" | "WHATSAPP")}
                      className="bg-zinc-900 border border-zinc-800 rounded-lg px-2.5 py-1.5 text-white"
                    >
                      <option value="AVISO_PORTAL">Aviso no Portal</option>
                      <option value="WHATSAPP">WhatsApp + Ficha</option>
                    </select>
                  </div>

                  <textarea
                    rows={2}
                    placeholder="Escreva a mensagem ou aviso para o aluno..."
                    value={msgTexto}
                    onChange={(e) => setMsgTexto(e.target.value)}
                    className="w-full bg-zinc-900 border border-zinc-800 rounded-lg px-2.5 py-1.5 text-[11px] font-mono text-white placeholder-zinc-500 resize-none"
                  />

                  <div className="flex items-center justify-between gap-2">
                    <span className="text-[9.5px] font-mono text-zinc-500">
                      Salvo na ficha do aluno no Firestore
                    </span>
                    <button
                      type="submit"
                      disabled={sendingMsg || !msgTexto.trim()}
                      className="px-3 py-1.5 rounded-lg bg-sky-700 hover:bg-sky-600 disabled:opacity-45 text-white text-[10px] font-black uppercase tracking-wider cursor-pointer flex items-center gap-1.5"
                    >
                      <Send className="w-3 h-3" />
                      {sendingMsg ? "Enviando..." : "Enviar Mensagem / Aviso"}
                    </button>
                  </div>
                </form>
              )}

              {/* HISTÓRICO DE MENSAGENS ENVIADAS */}
              <div className="space-y-1.5 max-h-44 overflow-y-auto pr-0.5">
                {mensagensEnviadas.length === 0 ? (
                  <p className="text-[10.5px] font-mono text-zinc-500 text-center py-4 bg-black/40 rounded-xl border border-zinc-900">
                    Nenhuma mensagem ou aviso individual enviado para este aluno ainda.
                  </p>
                ) : (
                  mensagensEnviadas.map((m) => (
                    <div
                      key={m.id}
                      className="p-2.5 bg-black/60 border border-zinc-900 rounded-xl text-[10.5px] font-mono space-y-1"
                    >
                      <div className="flex items-center justify-between gap-2 flex-wrap">
                        <strong className="text-white">{m.titulo}</strong>
                        <div className="flex items-center gap-1.5">
                          <span
                            className={`px-1.5 py-0.5 rounded text-[8.5px] font-black uppercase border ${
                              m.canal === "WHATSAPP"
                                ? "bg-emerald-950 text-emerald-400 border-emerald-900"
                                : "bg-sky-950 text-sky-400 border-sky-900"
                            }`}
                          >
                            {m.canal === "WHATSAPP" ? "WhatsApp" : "Portal"}
                          </span>
                          <span className="text-[9px] text-zinc-500">
                            {m.enviadoEm ? new Date(m.enviadoEm).toLocaleString("pt-BR") : "---"}
                          </span>
                        </div>
                      </div>
                      <p className="text-zinc-300 leading-snug whitespace-pre-wrap">{m.mensagem}</p>
                      <div className="flex items-center justify-between text-[9px] text-zinc-500">
                        <span>Enviado por: {m.enviadoPor}</span>
                        {m.canal === "WHATSAPP" && phoneDigits && (
                          <a
                            href={`https://wa.me/${phoneDigits}?text=${encodeURIComponent(
                              `*${m.titulo}* — Garra de Águia PG\n\nOlá, ${aluno.nome}!\n${m.mensagem}`
                            )}`}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="text-emerald-400 hover:underline flex items-center gap-0.5"
                          >
                            <ExternalLink className="w-2.5 h-2.5" />
                            Reenviar no WhatsApp
                          </a>
                        )}
                      </div>
                    </div>
                  ))
                )}
              </div>
            </section>
          </div>
        </div>
      </div>
    </div>
  );
}
