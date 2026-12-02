import { Aluno, Presenca, Turma } from "../types";

export const FUSO_HORARIO_ACADEMIA = "America/Sao_Paulo";

export const DIAS_GRADE_ORDENADOS = [
  { key: "Segunda", abreviacao: "Seg", completo: "Segunda-feira", index: 1 },
  { key: "Terça", abreviacao: "Ter", completo: "Terça-feira", index: 2 },
  { key: "Quarta", abreviacao: "Qua", completo: "Quarta-feira", index: 3 },
  { key: "Quinta", abreviacao: "Qui", completo: "Quinta-feira", index: 4 },
  { key: "Sexta", abreviacao: "Sex", completo: "Sexta-feira", index: 5 },
  { key: "Sábado", abreviacao: "Sáb", completo: "Sábado", index: 6 },
] as const;

export type DiaGradeKey = (typeof DIAS_GRADE_ORDENADOS)[number]["key"];

export interface PlanoSemanalInfo {
  definido: boolean;
  aulasContratadas: number | null;
  label: string;
}

export interface ResumoFrequenciaSemanal {
  plano: PlanoSemanalInfo;
  realizadas: number;
  contratadas: number | null;
  restantes: number | null;
  excedentes: number;
  excedeu: boolean;
  pendentesNaSemana: number;
  inicioSemana: string;
  fimSemana: string;
}

export interface IntervaloHorario {
  inicio: string;
  fim: string;
  inicioMin: number;
  fimMin: number;
  valido: boolean;
}

/**
 * Retorna a data de hoje (YYYY-MM-DD) no fuso horário America/Sao_Paulo.
 */
export function getDataHojeSaoPaulo(): string {
  try {
    return new Intl.DateTimeFormat("en-CA", {
      timeZone: FUSO_HORARIO_ACADEMIA,
      year: "numeric",
      month: "2-digit",
      day: "2-digit",
    }).format(new Date());
  } catch {
    const d = new Date();
    const y = d.getFullYear();
    const m = String(d.getMonth() + 1).padStart(2, "0");
    const day = String(d.getDate()).padStart(2, "0");
    return `${y}-${m}-${day}`;
  }
}

/**
 * Retorna os minutos atuais do dia (0..1439) no fuso horário America/Sao_Paulo.
 */
export function getMinutosAgoraSaoPaulo(): number {
  try {
    const parts = new Intl.DateTimeFormat("en-GB", {
      timeZone: FUSO_HORARIO_ACADEMIA,
      hour: "2-digit",
      minute: "2-digit",
      hour12: false,
    }).formatToParts(new Date());
    const hh = Number(parts.find((p) => p.type === "hour")?.value || 0);
    const mm = Number(parts.find((p) => p.type === "minute")?.value || 0);
    return hh * 60 + mm;
  } catch {
    const d = new Date();
    return d.getHours() * 60 + d.getMinutes();
  }
}

/**
 * Converte YYYY-MM-DD em UTC meio-dia para evitar deslocamentos por fuso horário.
 */
function parseIsoDateSafe(dataIso: string): Date | null {
  if (!dataIso || !/^\d{4}-\d{2}-\d{2}$/.test(dataIso)) return null;
  const [ano, mes, dia] = dataIso.split("-").map(Number);
  const dt = new Date(Date.UTC(ano, mes - 1, dia, 12, 0, 0));
  if (isNaN(dt.getTime())) return null;
  return dt;
}

function formatUtcDateIso(dt: Date): string {
  const y = dt.getUTCFullYear();
  const m = String(dt.getUTCMonth() + 1).padStart(2, "0");
  const d = String(dt.getUTCDate()).padStart(2, "0");
  return `${y}-${m}-${d}`;
}

export function getDiaSemanaPorData(dataIso: string): {
  curto: string;
  completo: string;
  abreviado: string;
  diaSemanaNumero: number; // 0=Dom .. 6=Sáb
} {
  const dt = parseIsoDateSafe(dataIso);
  if (!dt) {
    return { curto: "", completo: "", abreviado: "", diaSemanaNumero: -1 };
  }
  const idx = dt.getUTCDay();
  const curtos = ["Domingo", "Segunda", "Terça", "Quarta", "Quinta", "Sexta", "Sábado"];
  const completos = [
    "Domingo",
    "Segunda-feira",
    "Terça-feira",
    "Quarta-feira",
    "Quinta-feira",
    "Sexta-feira",
    "Sábado",
  ];
  const abreviados = ["Dom", "Seg", "Ter", "Qua", "Qui", "Sex", "Sáb"];
  return {
    curto: curtos[idx],
    completo: completos[idx],
    abreviado: abreviados[idx],
    diaSemanaNumero: idx,
  };
}

export function formatarDataBR(dataIso: string): string {
  if (!dataIso) return "";
  const parts = dataIso.split("-");
  if (parts.length !== 3) return dataIso;
  return `${parts[2]}/${parts[1]}/${parts[0]}`;
}

/**
 * Calcula a data YYYY-MM-DD dentro da mesma semana (Segunda a Domingo) de `referenciaIso`
 * para o dia da semana selecionado (`Segunda` .. `Sábado`).
 */
export function getDataDoDiaNaSemana(referenciaIso: string, diaKey: DiaGradeKey): string {
  const { inicioSemana } = getIntervaloSemanaSaoPaulo(referenciaIso);
  const dtInicio = parseIsoDateSafe(inicioSemana);
  if (!dtInicio) return referenciaIso;
  const diaObj = DIAS_GRADE_ORDENADOS.find((d) => d.key === diaKey);
  const offset = diaObj ? diaObj.index - 1 : 0; // Segunda=0 .. Sábado=5
  dtInicio.setUTCDate(dtInicio.getUTCDate() + offset);
  return formatUtcDateIso(dtInicio);
}

/**
 * Retorna início (Segunda-feira) e fim (Domingo) da semana local (America/Sao_Paulo)
 * que contém `dataReferenciaIso`.
 */
export function getIntervaloSemanaSaoPaulo(dataReferenciaIso: string): {
  inicioSemana: string;
  fimSemana: string;
} {
  const dt = parseIsoDateSafe(dataReferenciaIso) || parseIsoDateSafe(getDataHojeSaoPaulo())!;
  const day = dt.getUTCDay(); // 0 = Domingo, 1 = Segunda, ..., 6 = Sábado
  const diffParaSegunda = day === 0 ? -6 : 1 - day;

  const segunda = new Date(dt.getTime());
  segunda.setUTCDate(segunda.getUTCDate() + diffParaSegunda);

  const domingo = new Date(segunda.getTime());
  domingo.setUTCDate(domingo.getUTCDate() + 6);

  return {
    inicioSemana: formatUtcDateIso(segunda),
    fimSemana: formatUtcDateIso(domingo),
  };
}

/**
 * Extrai horário de início e término de strings como "15:00 - 16:00" ou "19:00 às 20:30".
 */
export function extrairInicioFimHorario(horarioStr?: string): IntervaloHorario {
  if (!horarioStr) {
    return { inicio: "--:--", fim: "--:--", inicioMin: 9999, fimMin: 9999, valido: false };
  }
  const match = horarioStr
    .trim()
    .match(/([0-1]?\d|2[0-3]):([0-5]\d)\s*(?:às|as|-|to)\s*([0-1]?\d|2[0-3]):([0-5]\d)/i);
  if (!match) {
    return { inicio: horarioStr.trim(), fim: "", inicioMin: 9999, fimMin: 9999, valido: false };
  }
  const hIni = String(Number(match[1])).padStart(2, "0");
  const mIni = match[2];
  const hFim = String(Number(match[3])).padStart(2, "0");
  const mFim = match[4];
  const inicioMin = Number(hIni) * 60 + Number(mIni);
  const fimMin = Number(hFim) * 60 + Number(mFim);
  return {
    inicio: `${hIni}:${mIni}`,
    fim: `${hFim}:${mFim}`,
    inicioMin,
    fimMin,
    valido: true,
  };
}

/**
 * Extrai o nome limpo da modalidade a partir da turma cadastrada
 * (ex: "Kung Fu (15:00 às 16:00)" -> "Kung Fu").
 */
export function extrairModalidadeLimpa(turma: Pick<Turma, "nomeEstilo">): string {
  const nome = (turma?.nomeEstilo || "").trim();
  if (!nome) return "Kung Fu";
  const semHorario = nome.replace(/\s*\(\s*\d{1,2}:\d{2}\s*(?:às|as|-)\s*\d{1,2}:\d{2}\s*\)\s*$/i, "").trim();
  return semHorario || nome;
}

export function classificarModalidade(modalidade: string): {
  chave: "kungfu" | "taichi" | "sanda";
  rotulo: string;
} {
  const lower = (modalidade || "").toLowerCase();
  if (lower.includes("tai chi") || lower.includes("taichi")) {
    return { chave: "taichi", rotulo: "Tai Chi Chuan" };
  }
  if (lower.includes("boxe") || lower.includes("sanda")) {
    return { chave: "sanda", rotulo: "Boxe Chinês / Sanda" };
  }
  return { chave: "kungfu", rotulo: "Kung Fu" };
}

/**
 * Retorna se o aluno está ativo segundo os critérios já utilizados no app.
 */
export function isAlunoAtivo(aluno: Aluno): boolean {
  const s = (aluno.status || "").toUpperCase().trim();
  return s === "ATIVO" || s === "" || aluno.status === "Ativo";
}

/**
 * Converte o planoTipo do aluno em aulas/frequências contratadas por semana.
 * Nunca presume quantidade quando o plano não está definido ou é "outro".
 */
export function obterPlanoSemanal(aluno: Pick<Aluno, "planoTipo">): PlanoSemanalInfo {
  switch (aluno.planoTipo) {
    case "1x_semana":
      return { definido: true, aulasContratadas: 1, label: "1 aula/sem" };
    case "2x_semana":
      return { definido: true, aulasContratadas: 2, label: "2 aulas/sem" };
    case "3x_semana":
      return { definido: true, aulasContratadas: 3, label: "3 aulas/sem" };
    case "4x_semana":
      return { definido: true, aulasContratadas: 4, label: "4 aulas/sem" };
    default:
      return { definido: false, aulasContratadas: null, label: "Plano não definido" };
  }
}

/**
 * Define se o registro de presença conta como aula frequentada/realizada.
 * Solicitações pendentes, faltas, justificadas e rejeitadas NÃO contam como realizadas.
 */
export function isPresencaValidaRealizada(status?: string): boolean {
  return status === "APPROVED" || status === "Presente";
}

export function isPresencaPendente(status?: string): boolean {
  return status === "PENDING" || status === "Pendente";
}

function normalizarHorarioParaChave(horario?: string): string {
  const parsed = extrairInicioFimHorario(horario);
  if (parsed.valido) {
    return `${parsed.inicio}-${parsed.fim}`;
  }
  return (horario || "").toLowerCase().replace(/\s+/g, "");
}

/**
 * Gera chave única da aula específica (data + turmaId ou data + modalidade + horário).
 * NÃO agrupa apenas por data: duas aulas no mesmo dia geram chaves distintas.
 */
export function gerarChaveAulaPresenca(p: Pick<Presenca, "data" | "turmaId" | "modalidade" | "horario">): string {
  const data = (p.data || "").trim();
  const horarioNorm = normalizarHorarioParaChave(p.horario);
  const modNorm = classificarModalidade(p.modalidade || "").chave;

  if (p.turmaId && p.turmaId.trim() !== "") {
    return `${data}__turma:${p.turmaId.trim()}`;
  }
  return `${data}__mod:${modNorm}__hor:${horarioNorm}`;
}

/**
 * Calcula o resumo semanal de frequências de um aluno (segunda a domingo, America/Sao_Paulo),
 * contando cada aula válida separadamente (inclusive múltiplas aulas/modalidades no mesmo dia)
 * e evitando contagem duplicada para a mesma aula.
 */
export function calcularFrequenciaSemanalAluno(
  aluno: Pick<Aluno, "id" | "planoTipo">,
  presencas: Presenca[],
  dataReferenciaIso: string
): ResumoFrequenciaSemanal {
  const { inicioSemana, fimSemana } = getIntervaloSemanaSaoPaulo(dataReferenciaIso);
  const plano = obterPlanoSemanal(aluno);

  const presencasSemana = presencas.filter(
    (p) => p.alunoId === aluno.id && p.data >= inicioSemana && p.data <= fimSemana
  );

  // Deduplica presenças válidas por aula específica (data + turma/horário/modalidade)
  const aulasRealizadasSet = new Set<string>();
  const aulasPendentesSet = new Set<string>();

  for (const p of presencasSemana) {
    const chaveAula = gerarChaveAulaPresenca(p);
    if (isPresencaValidaRealizada(p.status)) {
      aulasRealizadasSet.add(chaveAula);
    } else if (isPresencaPendente(p.status)) {
      aulasPendentesSet.add(chaveAula);
    }
  }

  // Se uma mesma aula tem registro válido e também pendente legado, não soma como pendente extra
  for (const chave of aulasRealizadasSet) {
    aulasPendentesSet.delete(chave);
  }

  const realizadas = aulasRealizadasSet.size;
  const pendentesNaSemana = aulasPendentesSet.size;
  const contratadas = plano.aulasContratadas;

  if (contratadas === null) {
    return {
      plano,
      realizadas,
      contratadas: null,
      restantes: null,
      excedentes: 0,
      excedeu: false,
      pendentesNaSemana,
      inicioSemana,
      fimSemana,
    };
  }

  const restantes = Math.max(0, contratadas - realizadas);
  const excedentes = Math.max(0, realizadas - contratadas);

  return {
    plano,
    realizadas,
    contratadas,
    restantes,
    excedentes,
    excedeu: excedentes > 0,
    pendentesNaSemana,
    inicioSemana,
    fimSemana,
  };
}

/**
 * Verifica se o aluno já possui registro de presença para a aula específica na data informada.
 * Evita duplicidade entre chamada do instrutor e solicitação do aluno.
 */
export function buscarPresencaNaAula(
  alunoId: string,
  dataIso: string,
  turma: Turma,
  presencas: Presenca[]
): Presenca | undefined {
  const candidatos = presencas.filter((p) => p.alunoId === alunoId && p.data === dataIso);
  if (candidatos.length === 0) return undefined;

  const prioridadeStatus = (s?: string) => {
    if (s === "APPROVED" || s === "Presente") return 5;
    if (s === "Faltou" || s === "Justificado") return 4;
    if (s === "PENDING" || s === "Pendente") return 3;
    if (s === "REJECTED") return 2;
    return 1;
  };

  const horarioTurmaNorm = normalizarHorarioParaChave(turma.horario);
  const modTurmaChave = classificarModalidade(extrairModalidadeLimpa(turma)).chave;

  const matches = candidatos.filter((p) => {
    if (p.turmaId && p.turmaId === turma.id) return true;
    const horP = normalizarHorarioParaChave(p.horario);
    const modP = classificarModalidade(p.modalidade || "").chave;
    return horarioTurmaNorm !== "" && horP === horarioTurmaNorm && modP === modTurmaChave;
  });

  if (matches.length === 0) return undefined;
  return [...matches].sort((a, b) => prioridadeStatus(b.status) - prioridadeStatus(a.status))[0];
}
