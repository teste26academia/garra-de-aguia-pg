import { Aluno, Pagamento } from "../types";
import { getDataHojeSaoPaulo } from "./frequenciaSemanal";

export { getDataHojeSaoPaulo };

const MESES_PT: Record<string, string> = {
  janeiro: "01",
  jan: "01",
  fevereiro: "02",
  fev: "02",
  marco: "03",
  mar: "03",
  abril: "04",
  abr: "04",
  maio: "05",
  mai: "05",
  junho: "06",
  jun: "06",
  julho: "07",
  jul: "07",
  agosto: "08",
  ago: "08",
  setembro: "09",
  set: "09",
  outubro: "10",
  out: "10",
  novembro: "11",
  nov: "11",
  dezembro: "12",
  dez: "12",
};

export type SituacaoCodigo =
  | "PAGO_ANTECIPADO"
  | "PAGO_NO_VENCIMENTO"
  | "PAGO_EM_ATRASO"
  | "PAGO_SEM_DATA"
  | "ISENTO"
  | "VENCIDA"
  | "PENDENTE"
  | "INCOMPLETO";

export interface SituacaoMensalidadeInfo {
  codigo: SituacaoCodigo;
  label: string;
  isPago: boolean;
  isVencida: boolean;
  isPendente: boolean;
  isIsento: boolean;
  inconsistencias: string[];
}

/**
 * Normaliza competências como "1/2027", "01/2027", "2027-01" ou "Janeiro/2027" para "MM/AAAA".
 * Se não reconhecer o formato, devolve a string limpa original.
 */
export function normalizarCompetencia(raw?: string | null): string {
  const txt = String(raw || "").trim();
  if (!txt) return "";

  // MM/AAAA ou M/AAAA
  const slashMatch = txt.match(/^(\d{1,2})\s*[\/\-]\s*(\d{4})$/);
  if (slashMatch) {
    const mes = Number(slashMatch[1]);
    const ano = Number(slashMatch[2]);
    if (mes >= 1 && mes <= 12 && ano >= 1900 && ano <= 2999) {
      return `${String(mes).padStart(2, "0")}/${ano}`;
    }
  }

  // AAAA-MM ou AAAA/MM
  const isoMatch = txt.match(/^(\d{4})\s*[\/\-]\s*(\d{1,2})$/);
  if (isoMatch) {
    const ano = Number(isoMatch[1]);
    const mes = Number(isoMatch[2]);
    if (mes >= 1 && mes <= 12 && ano >= 1900 && ano <= 2999) {
      return `${String(mes).padStart(2, "0")}/${ano}`;
    }
  }

  // Nome do mês/AAAA (ex: Janeiro/2027)
  const textMatch = txt
    .toLowerCase()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .match(/^([a-z]+)\s*[\/\-\s]+(\d{4})$/);
  if (textMatch) {
    const mes = MESES_PT[textMatch[1]];
    const ano = textMatch[2];
    if (mes && ano) {
      return `${mes}/${ano}`;
    }
  }

  return txt;
}

/**
 * Converte "YYYY-MM-DD" ou "DD/MM/YYYY" para formato ISO "YYYY-MM-DD" sem deslocamento UTC.
 */
export function normalizarDataIso(raw?: string | null): string {
  const txt = String(raw || "").trim();
  if (!txt) return "";

  const isoMatch = txt.match(/^(\d{4})-(\d{2})-(\d{2})/);
  if (isoMatch) {
    return `${isoMatch[1]}-${isoMatch[2]}-${isoMatch[3]}`;
  }

  const brMatch = txt.match(/^(\d{2})\/(\d{2})\/(\d{4})$/);
  if (brMatch) {
    return `${brMatch[3]}-${brMatch[2]}-${brMatch[1]}`;
  }

  return "";
}

/**
 * Formata data ISO "YYYY-MM-DD" para "DD/MM/YYYY" sem passar por Date UTC.
 */
export function formatarDataBR(dataIso?: string | null): string {
  const iso = normalizarDataIso(dataIso);
  if (!iso) return dataIso ? String(dataIso) : "-";
  const [ano, mes, dia] = iso.split("-");
  return `${dia}/${mes}/${ano}`;
}

export function getCompetenciaAtualSaoPaulo(): string {
  const hoje = getDataHojeSaoPaulo(); // YYYY-MM-DD
  const [ano, mes] = hoje.split("-");
  return `${mes}/${ano}`;
}

export function obterCompetencia(p: Partial<Pagamento>): string {
  const bruto = p.competencia || p.referencia || "";
  return normalizarCompetencia(bruto) || String(bruto).trim();
}

export function obterDataVencimento(p: Partial<Pagamento>): string {
  return normalizarDataIso(p.dataVencimento || p.vencimento);
}

export function obterDataPagamento(p: Partial<Pagamento>): string {
  return normalizarDataIso(p.dataPagamento);
}

export function obterValorPrevisto(p: Partial<Pagamento>): number {
  const val = p.valorPrevisto ?? p.valorFinal ?? p.valor ?? 0;
  return Number.isFinite(Number(val)) ? Number(val) : 0;
}

export function obterValorPago(p: Partial<Pagamento>): number {
  if (p.valorPago !== undefined && p.valorPago !== null && Number.isFinite(Number(p.valorPago))) {
    return Number(p.valorPago);
  }
  if (isMensalidadePaga(p)) {
    const fallback = p.valorFinal ?? p.valor ?? p.valorPrevisto ?? 0;
    return Number.isFinite(Number(fallback)) ? Number(fallback) : 0;
  }
  return 0;
}

export function isMensalidadePaga(p: Partial<Pagamento>): boolean {
  const st = String(p.status || "").trim().toUpperCase();
  return (
    st === "PAGO" ||
    st === "EM DIA" ||
    st === "PAGO ANTECIPADAMENTE" ||
    st === "PAGO NO VENCIMENTO" ||
    st === "PAGO EM ATRASO"
  );
}

export function isMensalidadeIsenta(p: Partial<Pagamento>): boolean {
  const st = String(p.status || "").trim().toUpperCase();
  return st === "ISENTO";
}

export function isMensalidadeVencida(p: Partial<Pagamento>, dataHoje: string = getDataHojeSaoPaulo()): boolean {
  if (isMensalidadePaga(p) || isMensalidadeIsenta(p)) return false;
  const st = String(p.status || "").trim().toUpperCase();
  if (st === "VENCIDO" || st === "VENCIDA" || st === "ATRASADO" || st === "ATRASADA") {
    return true;
  }
  const venc = obterDataVencimento(p);
  if (!venc) return false;
  return venc < dataHoje;
}

/**
 * Classifica a situação real da mensalidade preservando registros antigos e apontando
 * eventuais inconsistências sem modificá-las silenciosamente.
 */
export function classificarSituacaoMensalidade(
  p: Partial<Pagamento>,
  dataHoje: string = getDataHojeSaoPaulo()
): SituacaoMensalidadeInfo {
  const inconsistencias: string[] = [];
  const comp = obterCompetencia(p);
  const venc = obterDataVencimento(p);
  const pgto = obterDataPagamento(p);

  if (!comp) inconsistencias.push("Competência não informada");
  if (!venc) inconsistencias.push("Vencimento original não informado");

  if (isMensalidadeIsenta(p)) {
    return {
      codigo: "ISENTO",
      label: "Isento",
      isPago: false,
      isVencida: false,
      isPendente: false,
      isIsento: true,
      inconsistencias,
    };
  }

  if (isMensalidadePaga(p)) {
    if (!pgto) {
      inconsistencias.push("Quitada sem data de pagamento registrada");
      return {
        codigo: "PAGO_SEM_DATA",
        label: "Pago (sem data)",
        isPago: true,
        isVencida: false,
        isPendente: false,
        isIsento: false,
        inconsistencias,
      };
    }

    if (!venc) {
      return {
        codigo: "PAGO_SEM_DATA",
        label: "Pago",
        isPago: true,
        isVencida: false,
        isPendente: false,
        isIsento: false,
        inconsistencias,
      };
    }

    if (pgto < venc) {
      return {
        codigo: "PAGO_ANTECIPADO",
        label: "Pago antecipadamente",
        isPago: true,
        isVencida: false,
        isPendente: false,
        isIsento: false,
        inconsistencias,
      };
    }
    if (pgto === venc) {
      return {
        codigo: "PAGO_NO_VENCIMENTO",
        label: "Pago no vencimento",
        isPago: true,
        isVencida: false,
        isPendente: false,
        isIsento: false,
        inconsistencias,
      };
    }
    return {
      codigo: "PAGO_EM_ATRASO",
      label: "Pago em atraso",
      isPago: true,
      isVencida: false,
      isPendente: false,
      isIsento: false,
      inconsistencias,
    };
  }

  if (isMensalidadeVencida(p, dataHoje)) {
    return {
      codigo: "VENCIDA",
      label: "Vencida",
      isPago: false,
      isVencida: true,
      isPendente: false,
      isIsento: false,
      inconsistencias,
    };
  }

  if (!comp && !venc) {
    return {
      codigo: "INCOMPLETO",
      label: "Registro incompleto",
      isPago: false,
      isVencida: false,
      isPendente: true,
      isIsento: false,
      inconsistencias,
    };
  }

  return {
    codigo: "PENDENTE",
    label: "Pendente",
    isPago: false,
    isVencida: false,
    isPendente: true,
    isIsento: false,
    inconsistencias,
  };
}

/**
 * Verifica duplicidade de mensalidade para o mesmo aluno e competência normalizada (ex: 1/2027 == 01/2027).
 */
export function buscarMensalidadeDuplicada(
  pagamentos: Pagamento[],
  alunoId: string,
  competencia: string,
  ignoreId?: string | null
): Pagamento | undefined {
  const alvo = normalizarCompetencia(competencia);
  if (!alunoId || !alvo) return undefined;

  return pagamentos.find((p) => {
    if (ignoreId && p.id === ignoreId) return false;
    if (p.alunoId !== alunoId) return false;
    const compExistente = normalizarCompetencia(obterCompetencia(p));
    return compExistente === alvo;
  });
}

/**
 * Aplica a mesma regra já existente no sistema para desconto familiar do aluno.
 */
export function calcularValorLiquidoAluno(
  brutoBase: number,
  descontoTipo?: "percentual" | "fixo" | "nenhum",
  descontoValor?: number
): { bruto: number; desconto: number; liquido: number } {
  const bruto = Math.max(0, Number(brutoBase) || 0);
  const val = Math.max(0, Number(descontoValor) || 0);

  let liquido = bruto;
  if (descontoTipo === "percentual") {
    liquido = Math.max(0, bruto - bruto * (val / 100));
  } else if (descontoTipo === "fixo") {
    liquido = Math.max(0, bruto - val);
  }

  const desconto = Math.max(0, Number((bruto - liquido).toFixed(2)));
  return {
    bruto: Number(bruto.toFixed(2)),
    desconto,
    liquido: Number(liquido.toFixed(2)),
  };
}

/**
 * Calcula YYYY-MM-DD dentro da competência MM/AAAA respeitando o dia de vencimento.
 */
export function calcularVencimentoPorCompetencia(competencia: string, diaVencimento: number = 5): string {
  const norm = normalizarCompetencia(competencia);
  const match = norm.match(/^(\d{2})\/(\d{4})$/);
  if (!match) return "";

  const mes = Number(match[1]);
  const ano = Number(match[2]);
  const ultimoDiaMes = new Date(Date.UTC(ano, mes, 0)).getUTCDate();
  const diaSeguro = Math.min(Math.max(1, Math.trunc(diaVencimento || 5)), ultimoDiaMes);

  return `${ano}-${String(mes).padStart(2, "0")}-${String(diaSeguro).padStart(2, "0")}`;
}

/**
 * Na matrícula/sincronização inicial, define competência e vencimento original respeitando
 * o dia de vencimento padrão (sem usar hoje + 30 dias).
 */
export function calcularCompetenciaEVencimentoMatricula(
  aluno?: Partial<Aluno>,
  diaVencimentoPadrao: number = 5
): { competencia: string; dataVencimento: string } {
  const hoje = getDataHojeSaoPaulo();
  const dataBase = normalizarDataIso(aluno?.dataMatricula) || hoje;
  const [anoStr, mesStr, diaStr] = dataBase.split("-");
  const competencia = `${mesStr}/${anoStr}`;
  const diaPref = aluno?.diaVencimento || diaVencimentoPadrao || 5;
  const vencimentoPadraoMes = calcularVencimentoPorCompetencia(competencia, diaPref);

  // Se o aluno se matriculou após o dia de vencimento padrão dentro do próprio mês de início,
  // mantém o vencimento na data da matrícula dentro da mesma competência em vez de gerar cobrança já vencida.
  const diaMatricula = Number(diaStr);
  const dataVencimento = diaMatricula > diaPref ? dataBase : vencimentoPadraoMes;

  return { competencia, dataVencimento };
}

function removerUndefined<T extends Record<string, any>>(obj: T): T {
  const clean: Record<string, any> = {};
  for (const [k, v] of Object.entries(obj)) {
    if (v !== undefined) {
      clean[k] = v;
    }
  }
  return clean as T;
}

/**
 * Prepara a baixa de pagamento preservando INTEGRALMENTE competência, referência e vencimento original.
 * A data de pagamento é gravada exatamente como informada.
 */
export function prepararBaixaPagamento(
  original: Pagamento,
  params: {
    dataPagamento: string;
    valorPago: number;
    formaPagamento: string;
    observacoes?: string;
  }
): Pagamento {
  const compOriginal = obterCompetencia(original) || original.competencia || original.referencia || "";
  const vencOriginal = obterDataVencimento(original) || original.vencimento || original.dataVencimento || "";
  const dataPgto = normalizarDataIso(params.dataPagamento);
  const valorPrev = obterValorPrevisto(original);
  const valorRecebido = Number(params.valorPago);

  const atualizado: Pagamento = {
    ...original,
    referencia: compOriginal || original.referencia,
    competencia: compOriginal || original.competencia,
    vencimento: vencOriginal || original.vencimento,
    dataVencimento: vencOriginal || original.dataVencimento,
    valorPrevisto: valorPrev,
    valorPago: Number.isFinite(valorRecebido) ? valorRecebido : valorPrev,
    status: "PAGO",
    dataPagamento: dataPgto,
    formaPagamento: params.formaPagamento || "PIX",
    observacoes: params.observacoes !== undefined ? params.observacoes : original.observacoes,
  };

  const sit = classificarSituacaoMensalidade(atualizado);
  atualizado.situacaoDetalhada = sit.label;
  return removerUndefined(atualizado);
}

/**
 * Normaliza criação/edição manual preservando competência e vencimento original quando já existentes
 * em registros sendo quitados/editados e evitando qualquer acoplamento entre dataPagamento e vencimento.
 */
export function prepararMensalidadeParaSalvar(
  payload: Pagamento,
  registroAnterior?: Pagamento
): Pagamento {
  const isEdicao = Boolean(registroAnterior);
  const pago = isMensalidadePaga(payload);

  // Quando o registro já existe, se estiver registrando/editando pagamento ou se já existiam
  // competência/vencimento originais, nunca sobrescrever com dataPagamento nem deixar vazio.
  const compBase =
    (isEdicao && pago ? obterCompetencia(registroAnterior!) : "") ||
    normalizarCompetencia(payload.competencia || payload.referencia) ||
    (registroAnterior ? obterCompetencia(registroAnterior) : "");

  const vencBase =
    (isEdicao && pago ? obterDataVencimento(registroAnterior!) : "") ||
    normalizarDataIso(payload.dataVencimento || payload.vencimento) ||
    (registroAnterior ? obterDataVencimento(registroAnterior) : "");

  const valorPrev =
    payload.valorPrevisto !== undefined
      ? Number(payload.valorPrevisto)
      : payload.valorFinal !== undefined
      ? Number(payload.valorFinal)
      : Number(payload.valor || 0);

  const dataPgto = pago ? normalizarDataIso(payload.dataPagamento) : "";
  const valorRecebido = pago
    ? payload.valorPago !== undefined
      ? Number(payload.valorPago)
      : valorPrev
    : undefined;

  const finalObj: Pagamento = {
    ...payload,
    referencia: compBase || payload.referencia || "",
    competencia: compBase || payload.competencia || "",
    vencimento: vencBase || payload.vencimento || "",
    dataVencimento: vencBase || payload.dataVencimento || "",
    valor: payload.valor !== undefined ? Number(payload.valor) : valorPrev,
    valorFinal: payload.valorFinal !== undefined ? Number(payload.valorFinal) : valorPrev,
    valorPrevisto: valorPrev,
  };

  if (pago) {
    if (dataPgto) finalObj.dataPagamento = dataPgto;
    else delete finalObj.dataPagamento;
    finalObj.valorPago = valorRecebido;
    finalObj.formaPagamento = payload.formaPagamento || "PIX";
  } else {
    delete finalObj.dataPagamento;
    delete finalObj.valorPago;
    delete finalObj.formaPagamento;
  }

  const sit = classificarSituacaoMensalidade(finalObj);
  finalObj.situacaoDetalhada = sit.label;

  return removerUndefined(finalObj);
}
