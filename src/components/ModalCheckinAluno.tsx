import React, { useState, useMemo } from "react";
import { Aluno, Turma, Presenca } from "../types";
import {
  X,
  CheckCircle,
  Clock,
  Sparkles,
  Calendar,
  CreditCard,
  Building2,
  Ticket,
  ChevronRight,
  AlertCircle
} from "lucide-react";
import {
  extrairInicioFimHorario,
  extrairModalidadeLimpa,
  formatarDataBR,
  getDataHojeSaoPaulo,
  getDiaSemanaPorData,
  DIAS_GRADE_ORDENADOS
} from "../utils/frequenciaSemanal";
import { INITIAL_TURMAS } from "../data/mockData";

export type TipoAcessoCheckin = "PLANO_REGULAR" | "TOTALPASS" | "AVULSO" | "GYMPASS" | "OUTRO";

export interface ModalCheckinAlunoProps {
  isOpen: boolean;
  onClose: () => void;
  aluno?: Aluno | null;
  turmas: Turma[];
  presencas: Presenca[];
  initialTurmaId?: string;
  dataIso?: string;
  onConfirmarCheckin: (dados: {
    turmaId: string;
    data: string;
    modalidade: string;
    horario: string;
    tipoAcesso: TipoAcessoCheckin;
    observacao?: string;
  }) => Promise<void> | void;
}

export function ModalCheckinAluno({
  isOpen,
  onClose,
  aluno,
  turmas = [],
  presencas = [],
  initialTurmaId,
  dataIso,
  onConfirmarCheckin
}: ModalCheckinAlunoProps) {
  const dataHoje = dataIso || getDataHojeSaoPaulo();
  const infoDia = useMemo(() => getDiaSemanaPorData(dataHoje), [dataHoje]);

  // Lista garantida de turmas (fallback seguro para INITIAL_TURMAS)
  const listaTurmasGarantida = useMemo(() => {
    return turmas && turmas.length > 0 ? turmas : INITIAL_TURMAS;
  }, [turmas]);

  // Aulas programadas para hoje
  const aulasDeHoje = useMemo(() => {
    const diaHoje = infoDia.curto; // "Segunda", "Terça", etc.
    return listaTurmasGarantida
      .filter((t) => Array.isArray(t.diasSemana) && t.diasSemana.includes(diaHoje))
      .sort((a, b) => extrairInicioFimHorario(a.horario).inicioMin - extrairInicioFimHorario(b.horario).inicioMin);
  }, [listaTurmasGarantida, infoDia]);

  // Turma pré-selecionada: ou initialTurmaId, ou a primeira de hoje, ou a primeira da lista
  const [selectedTurmaId, setSelectedTurmaId] = useState<string>(() => {
    if (initialTurmaId) return initialTurmaId;
    if (aulasDeHoje.length > 0) return aulasDeHoje[0].id;
    return listaTurmasGarantida[0]?.id || "turma_1";
  });

  const [tipoAcesso, setTipoAcesso] = useState<TipoAcessoCheckin>("PLANO_REGULAR");
  const [observacaoCustom, setObservacaoCustom] = useState<string>("");
  const [mostrarTodasTurmas, setMostrarTodasTurmas] = useState<boolean>(false);
  const [isSubmitting, setIsSubmitting] = useState<boolean>(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  // Atualiza seleção caso initialTurmaId mude
  React.useEffect(() => {
    if (initialTurmaId) {
      setSelectedTurmaId(initialTurmaId);
    } else if (aulasDeHoje.length > 0 && !aulasDeHoje.some((t) => t.id === selectedTurmaId)) {
      setSelectedTurmaId(aulasDeHoje[0].id);
    }
  }, [initialTurmaId, aulasDeHoje]);

  if (!isOpen) return null;

  const turmaSelecionada = listaTurmasGarantida.find((t) => t.id === selectedTurmaId);
  const modalidadeLimpa = turmaSelecionada ? extrairModalidadeLimpa(turmaSelecionada) : "Kung Fu";
  const horarioTurma = turmaSelecionada?.horario || "15:00 - 16:00";
  const instrutorTurma = turmaSelecionada?.instrutorNome || "Professor Décio Padovani";

  // Verificar se o aluno já solicitou presença hoje para a mesma aula
  const checkinsAlunoHoje = presencas.filter(
    (p) => (p.alunoId === aluno?.id || p.alunoId === `stu_${aluno?.id}`) && p.data === dataHoje
  );

  const checkinJaFeitoNestaAula = checkinsAlunoHoje.find(
    (p) => p.turmaId === selectedTurmaId || (p.modalidade === modalidadeLimpa && p.horario === horarioTurma)
  );

  const isAlunoInativo = (aluno?.status || "").toUpperCase().trim() === "INATIVO";

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);

    if (isAlunoInativo) {
      setErrorMsg("Acesso suspenso: Alunos inativos não podem solicitar presença.");
      return;
    }

    if (!turmaSelecionada) {
      setErrorMsg("Por favor, selecione uma aula para realizar o check-in.");
      return;
    }

    if (checkinJaFeitoNestaAula) {
      setErrorMsg(`Você já possui um check-in (${checkinJaFeitoNestaAula.status}) registrado para esta aula hoje.`);
      return;
    }

    setIsSubmitting(true);
    try {
      await onConfirmarCheckin({
        turmaId: turmaSelecionada.id,
        data: dataHoje,
        modalidade: modalidadeLimpa,
        horario: horarioTurma,
        tipoAcesso,
        observacao: observacaoCustom.trim()
      });
      onClose();
    } catch (err: any) {
      console.error("Erro ao confirmar check-in:", err);
      setErrorMsg(err.message || "Erro ao registrar check-in. Tente novamente.");
    } finally {
      setIsSubmitting(false);
    }
  };

  const listaExibida = mostrarTodasTurmas || aulasDeHoje.length === 0 ? listaTurmasGarantida : aulasDeHoje;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-4 bg-black/85 backdrop-blur-sm animate-fadeIn">
      <div
        className="w-full max-w-lg bg-zinc-950 border border-zinc-800 rounded-3xl shadow-2xl overflow-hidden flex flex-col max-h-[92vh]"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Barra superior dourada tradicional */}
        <div className="h-1 bg-gradient-to-r from-red-900 via-amber-500 to-red-900"></div>

        {/* Cabeçalho */}
        <div className="p-4 sm:p-5 border-b border-zinc-900 flex items-start justify-between gap-3 text-left">
          <div className="space-y-1">
            <div className="flex items-center gap-2 flex-wrap">
              <span className="px-2 py-0.5 rounded bg-red-950 text-red-400 border border-red-900/60 font-mono text-[9px] font-black uppercase tracking-wider">
                Presença de Hoje
              </span>
              <span className="text-[11px] font-mono text-zinc-400">
                {infoDia.completo} · {formatarDataBR(dataHoje)}
              </span>
            </div>
            <h3 className="text-base sm:text-lg font-black text-white uppercase tracking-wide flex items-center gap-1.5 font-sans">
              <span>🥋</span> Escolha sua Aula de Hoje
            </h3>
            <p className="text-[11px] text-zinc-400 font-sans leading-tight">
              Regra da academia: <strong className="text-amber-400">Treino Livre</strong>! Você pode treinar em qualquer dia e horário nas aulas da semana.
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 rounded-xl text-zinc-400 hover:text-white hover:bg-zinc-900 transition-colors cursor-pointer shrink-0"
            aria-label="Fechar modal"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Corpo com scroll */}
        <form onSubmit={handleSubmit} className="p-4 sm:p-5 overflow-y-auto space-y-5 text-left flex-1">
          {errorMsg && (
            <div className="p-3 bg-red-950/40 border border-red-900/80 rounded-xl text-xs text-red-300 flex items-start gap-2">
              <AlertCircle className="w-4 h-4 text-red-500 shrink-0 mt-0.5" />
              <span>{errorMsg}</span>
            </div>
          )}

          {/* 1. Escolha da Aula de Hoje */}
          <div className="space-y-2">
            <div className="flex items-center justify-between">
              <label className="text-[10px] font-mono font-bold uppercase tracking-wider text-zinc-400 flex items-center gap-1.5">
                <Clock className="w-3.5 h-3.5 text-amber-500" />
                {aulasDeHoje.length > 0 && !mostrarTodasTurmas
                  ? `Aulas de Hoje (${infoDia.curto})`
                  : "Todas as Aulas da Semana"}
              </label>

              {aulasDeHoje.length > 0 && (
                <button
                  type="button"
                  onClick={() => setMostrarTodasTurmas(!mostrarTodasTurmas)}
                  className="text-[10px] font-mono text-amber-400 hover:underline cursor-pointer"
                >
                  {mostrarTodasTurmas ? "Ver só as de hoje" : "Ver grade completa"}
                </button>
              )}
            </div>

            {aulasDeHoje.length === 0 && !mostrarTodasTurmas && (
              <div className="p-3 bg-zinc-900/60 border border-zinc-800 rounded-xl text-xs text-zinc-400 space-y-1">
                <p className="font-semibold text-zinc-300">
                  Hoje ({infoDia.completo}) não possui aulas regulares na grade.
                </p>
                <p className="text-[11px] text-zinc-500">
                  Abaixo listamos as aulas da grade semanal para você selecionar sua presença em aula extra ou reposição.
                </p>
              </div>
            )}

            <div className="space-y-2 max-h-56 overflow-y-auto pr-1">
              {listaExibida.map((t) => {
                const isSelected = selectedTurmaId === t.id;
                const modLimpa = extrairModalidadeLimpa(t);
                const horarioLimpo = t.horario || "15:00 - 16:00";
                const instrutor = t.instrutorNome || "Professor Décio Padovani";
                const isHoje = Array.isArray(t.diasSemana) && t.diasSemana.includes(infoDia.curto);

                const jaSolicitado = checkinsAlunoHoje.find(
                  (p) => p.turmaId === t.id || (p.modalidade === modLimpa && p.horario === horarioLimpo)
                );

                return (
                  <div
                    key={t.id}
                    onClick={() => setSelectedTurmaId(t.id)}
                    className={`p-3 rounded-2xl border transition-all cursor-pointer flex items-center justify-between gap-3 ${
                      isSelected
                        ? "bg-red-950/40 border-red-600 ring-1 ring-red-600 shadow-md"
                        : "bg-zinc-900/70 hover:bg-zinc-900 border-zinc-800/80"
                    }`}
                  >
                    <div className="flex items-center gap-3 min-w-0">
                      <div
                        className={`w-4 h-4 rounded-full border-2 flex items-center justify-center shrink-0 ${
                          isSelected ? "border-amber-400 bg-amber-400" : "border-zinc-600"
                        }`}
                      >
                        {isSelected && <div className="w-1.5 h-1.5 rounded-full bg-black"></div>}
                      </div>

                      <div className="min-w-0">
                        <div className="flex items-center gap-2 flex-wrap">
                          <span className="text-xs font-bold text-white truncate">{modLimpa}</span>
                          <span className="font-mono text-[11px] font-bold text-amber-400 bg-amber-950/40 px-1.5 py-0.2 rounded border border-amber-900/40">
                            {horarioLimpo}
                          </span>
                          {isHoje && (
                            <span className="text-[9px] font-mono font-bold bg-emerald-950 text-emerald-400 border border-emerald-900 px-1 py-0.2 rounded">
                              Hoje
                            </span>
                          )}
                        </div>
                        <p className="text-[10.5px] text-zinc-400 truncate mt-0.5">
                          Instrutor: <span className="text-zinc-200">{instrutor}</span> ·{" "}
                          <span className="text-zinc-500 font-mono">
                            {Array.isArray(t.diasSemana) ? t.diasSemana.join(", ") : "Sem dias"}
                          </span>
                        </p>
                      </div>
                    </div>

                    {jaSolicitado && (
                      <span className="shrink-0 text-[9px] font-mono font-bold px-2 py-0.5 rounded bg-zinc-800 text-amber-300 border border-zinc-700">
                        {jaSolicitado.status === "APPROVED" || jaSolicitado.status === "Presente"
                          ? "✓ Presente"
                          : "⏳ Solicitado"}
                      </span>
                    )}
                  </div>
                );
              })}
            </div>
          </div>

          {/* 2. Forma de Acesso / Pagamento do Treino (Avulso, TotalPass, Plano) */}
          <div className="space-y-2">
            <label className="text-[10px] font-mono font-bold uppercase tracking-wider text-zinc-400 flex items-center gap-1.5">
              <CreditCard className="w-3.5 h-3.5 text-amber-500" />
              Tipo de Acesso / Pagamento do Treino
            </label>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
              {/* Opção 1: Plano da Academia */}
              <button
                type="button"
                onClick={() => setTipoAcesso("PLANO_REGULAR")}
                className={`p-2.5 rounded-xl border text-left transition-all cursor-pointer flex flex-col justify-between ${
                  tipoAcesso === "PLANO_REGULAR"
                    ? "bg-red-950/40 border-red-600 text-white shadow"
                    : "bg-zinc-900/70 border-zinc-800 text-zinc-400 hover:text-zinc-200"
                }`}
              >
                <div className="flex items-center justify-between">
                  <span className="text-[11px] font-bold text-white flex items-center gap-1">
                    🥋 Plano Mensalista
                  </span>
                  {tipoAcesso === "PLANO_REGULAR" && <CheckCircle className="w-3.5 h-3.5 text-amber-400" />}
                </div>
                <span className="text-[9.5px] text-zinc-400 mt-1">Matrícula regular da academia</span>
              </button>

              {/* Opção 2: TotalPass */}
              <button
                type="button"
                onClick={() => setTipoAcesso("TOTALPASS")}
                className={`p-2.5 rounded-xl border text-left transition-all cursor-pointer flex flex-col justify-between ${
                  tipoAcesso === "TOTALPASS"
                    ? "bg-cyan-950/40 border-cyan-500 text-white shadow ring-1 ring-cyan-500/50"
                    : "bg-zinc-900/70 border-zinc-800 text-zinc-400 hover:text-zinc-200"
                }`}
              >
                <div className="flex items-center justify-between">
                  <span className="text-[11px] font-bold text-cyan-300 flex items-center gap-1">
                    ⚡ TotalPass
                  </span>
                  {tipoAcesso === "TOTALPASS" && <CheckCircle className="w-3.5 h-3.5 text-cyan-400" />}
                </div>
                <span className="text-[9.5px] text-zinc-400 mt-1">Parceiro TotalPass</span>
              </button>

              {/* Opção 3: Aula Avulsa */}
              <button
                type="button"
                onClick={() => setTipoAcesso("AVULSO")}
                className={`p-2.5 rounded-xl border text-left transition-all cursor-pointer flex flex-col justify-between ${
                  tipoAcesso === "AVULSO"
                    ? "bg-amber-950/40 border-amber-500 text-white shadow ring-1 ring-amber-500/50"
                    : "bg-zinc-900/70 border-zinc-800 text-zinc-400 hover:text-zinc-200"
                }`}
              >
                <div className="flex items-center justify-between">
                  <span className="text-[11px] font-bold text-amber-300 flex items-center gap-1">
                    🎟️ Aula Avulsa
                  </span>
                  {tipoAcesso === "AVULSO" && <CheckCircle className="w-3.5 h-3.5 text-amber-400" />}
                </div>
                <span className="text-[9.5px] text-zinc-400 mt-1">Pagamento avulso no balcão</span>
              </button>
            </div>

            {/* Opções secundárias (Gympass) */}
            <div className="flex items-center gap-2 pt-1 text-[10px]">
              <button
                type="button"
                onClick={() => setTipoAcesso("GYMPASS")}
                className={`px-2.5 py-1 rounded-lg border font-mono transition-colors cursor-pointer ${
                  tipoAcesso === "GYMPASS"
                    ? "bg-purple-950 text-purple-300 border-purple-600"
                    : "bg-zinc-900 text-zinc-500 border-zinc-800 hover:text-zinc-300"
                }`}
              >
                🏢 Gympass / Wellhub
              </button>
              <button
                type="button"
                onClick={() => setTipoAcesso("OUTRO")}
                className={`px-2.5 py-1 rounded-lg border font-mono transition-colors cursor-pointer ${
                  tipoAcesso === "OUTRO"
                    ? "bg-zinc-800 text-white border-zinc-600"
                    : "bg-zinc-900 text-zinc-500 border-zinc-800 hover:text-zinc-300"
                }`}
              >
                Outro Convênio / Passe
              </button>
            </div>
          </div>

          {/* 3. Observação Opcional */}
          <div className="space-y-1">
            <label className="text-[10px] font-mono font-bold uppercase tracking-wider text-zinc-400">
              Observação / Token (Opcional):
            </label>
            <input
              type="text"
              value={observacaoCustom}
              onChange={(e) => setObservacaoCustom(e.target.value)}
              placeholder={
                tipoAcesso === "TOTALPASS"
                  ? "Ex: Código de check-in TotalPass ou nome no app"
                  : tipoAcesso === "AVULSO"
                  ? "Ex: Pago no balcão via Pix ou dinheiro"
                  : "Ex: Treino extra, reposição, etc."
              }
              className="w-full bg-black border border-zinc-800 focus:border-red-600 rounded-xl px-3 py-2 text-xs text-white focus:outline-none transition-all placeholder-zinc-600"
            />
          </div>

          {/* Resumo do Check-in */}
          <div className="p-3 bg-zinc-900/40 border border-zinc-850 rounded-2xl space-y-1 text-xs">
            <div className="flex items-center justify-between text-zinc-300">
              <span>Aula Selecionada:</span>
              <strong className="text-white">
                {modalidadeLimpa} ({horarioTurma})
              </strong>
            </div>
            <div className="flex items-center justify-between text-zinc-300">
              <span>Modalidade de Acesso:</span>
              <span className="font-mono font-bold text-amber-400">
                {tipoAcesso === "TOTALPASS"
                  ? "TotalPass"
                  : tipoAcesso === "AVULSO"
                  ? "Aula Avulsa"
                  : tipoAcesso === "GYMPASS"
                  ? "Gympass/Wellhub"
                  : tipoAcesso === "OUTRO"
                  ? "Outro"
                  : "Plano Mensalista"}
              </span>
            </div>
            <p className="text-[10px] text-zinc-500 pt-1">
              O check-in será enviado como <span className="text-amber-400 font-bold">PENDENTE</span> para homologação do Professor em sala de aula.
            </p>
          </div>

          {/* Botões de Ação */}
          <div className="pt-2 flex flex-col sm:flex-row items-center gap-2">
            <button
              type="button"
              onClick={onClose}
              disabled={isSubmitting}
              className="w-full sm:w-auto px-5 py-3 rounded-xl border border-zinc-800 text-zinc-400 hover:text-white font-bold text-xs uppercase font-mono transition-colors cursor-pointer"
            >
              Cancelar
            </button>
            <button
              type="submit"
              disabled={isSubmitting || isAlunoInativo}
              className="w-full sm:flex-1 py-3 px-4 rounded-xl bg-gradient-to-r from-red-800 to-amber-600 hover:from-red-700 hover:to-amber-500 text-white font-black text-xs uppercase tracking-wider transition-all shadow-lg active:scale-98 cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed flex items-center justify-center gap-2"
            >
              {isSubmitting ? (
                <>
                  <div className="w-4 h-4 border-2 border-white border-t-transparent rounded-full animate-spin"></div>
                  <span>Enviando Check-in...</span>
                </>
              ) : (
                <>
                  <span>⚡ Confirmar Check-in ({modalidadeLimpa})</span>
                </>
              )}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
