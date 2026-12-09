import { Aluno, Instrutor, Pagamento, Turma, UserProfile, UserRole } from "../types";
import {
  extrairInicioFimHorario,
  getDataHojeSaoPaulo,
  getDiaSemanaPorData,
} from "./frequenciaSemanal";
import {
  classificarSituacaoMensalidade,
  obterCompetencia,
} from "./financeiroMensalidades";

export function normalizarTextoBusca(raw?: string | null): string {
  return String(raw || "")
    .trim()
    .toLowerCase()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "");
}

export function extrairDigitos(raw?: string | null): string {
  return String(raw || "").replace(/\D/g, "");
}

export function resolverPapelDoPerfil(
  userProfile?: Partial<UserProfile> | null,
  userEmail?: string | null
): UserRole {
  const emailLower = (userEmail || userProfile?.email || "").trim().toLowerCase();
  const roleNorm = (userProfile?.role || "").trim().toUpperCase();

  if (emailLower === "deciopadovanijr@gmail.com" || roleNorm === "ADMIN") {
    return UserRole.ADMIN;
  }
  if (roleNorm === "INSTRUTOR") {
    return UserRole.INSTRUTOR;
  }
  return UserRole.ALUNO;
}

export function obterTurmasDoInstrutor(params: {
  turmas: Turma[];
  instrutores: Instrutor[];
  userProfile?: Partial<UserProfile> | null;
  userEmail?: string | null;
  isAdminPreview?: boolean;
}): Turma[] {
  const { turmas, instrutores, userProfile, userEmail, isAdminPreview = false } = params;
  const emailNorm = (userProfile?.email || userEmail || "").trim().toLowerCase();
  const nomeNorm = normalizarTextoBusca(userProfile?.nome);

  const instrutoresCorrespondentes = instrutores.filter((ins) => {
    const insEmail = (ins.email || "").trim().toLowerCase();
    const insNome = normalizarTextoBusca(ins.nome);
    if (emailNorm && insEmail && insEmail === emailNorm) return true;
    if (nomeNorm && insNome && insNome === nomeNorm) return true;
    return false;
  });

  const idsInstrutor = new Set<string>(instrutoresCorrespondentes.map((i) => i.id));
  if (userProfile?.uid) idsInstrutor.add(userProfile.uid);

  const nomesInstrutor = new Set<string>(
    [nomeNorm, ...instrutoresCorrespondentes.map((i) => normalizarTextoBusca(i.nome))].filter(Boolean)
  );

  const turmasVinculadas = turmas.filter((t) => {
    if (t.instrutorId && idsInstrutor.has(t.instrutorId)) return true;
    const tInstNome = normalizarTextoBusca(t.instrutorNome);
    if (tInstNome && nomesInstrutor.has(tInstNome)) return true;
    return false;
  });

  if (turmasVinculadas.length > 0) {
    return turmasVinculadas;
  }

  // Em modo de pré-visualização pelo Admin, exibe turmas caso o Admin não esteja vinculado nominalmente como instrutor
  if (isAdminPreview) {
    return turmas;
  }

  return [];
}

export function obterTurmasDeHoje(
  turmas: Turma[],
  dataIso: string = getDataHojeSaoPaulo()
): Turma[] {
  const diaHoje = getDiaSemanaPorData(dataIso).curto;
  return [...turmas]
    .filter((t) => Array.isArray(t.diasSemana) && t.diasSemana.includes(diaHoje))
    .sort((a, b) => extrairInicioFimHorario(a.horario).inicioMin - extrairInicioFimHorario(b.horario).inicioMin);
}

export function obterAlunosDasTurmas(alunos: Aluno[], turmas: Turma[]): Aluno[] {
  const turmaIds = new Set(turmas.map((t) => t.id));
  return alunos.filter((a) => Boolean(a.turmaId && turmaIds.has(a.turmaId)));
}

export function obterPresencasDasTurmas(
  presencas: any[],
  turmas: Turma[],
  alunosDaTurma: Aluno[]
) {
  const turmaIds = new Set(turmas.map((t) => t.id));
  const alunoIds = new Set(alunosDaTurma.map((a) => a.id));
  return presencas.filter((p) => {
    if (p.turmaId && turmaIds.has(p.turmaId)) return true;
    if (!p.turmaId && p.alunoId && alunoIds.has(p.alunoId)) return true;
    return false;
  });
}

export interface ResultadoBuscaGlobal {
  alunos: Aluno[];
  turmas: Turma[];
  pagamentos: Pagamento[];
}

export function filtrarBuscaGlobal(params: {
  termo: string;
  role: UserRole;
  alunos: Aluno[];
  turmas: Turma[];
  pagamentos: Pagamento[];
  hojeIso?: string;
}): ResultadoBuscaGlobal {
  const qNorm = normalizarTextoBusca(params.termo);
  const qDigitos = extrairDigitos(params.termo);
  if (!qNorm && !qDigitos) {
    return { alunos: [], turmas: [], pagamentos: [] };
  }

  const hojeIso = params.hojeIso || getDataHojeSaoPaulo();
  const turmasById = new Map<string, Turma>();
  for (const t of params.turmas) {
    turmasById.set(t.id, t);
  }

  const alunoMatchesQuery = (a: Aluno): boolean => {
    const nome = normalizarTextoBusca(a.nome);
    const email = normalizarTextoBusca(a.email);
    const resp = normalizarTextoBusca(a.responsavel);
    const turma = a.turmaId ? turmasById.get(a.turmaId) : undefined;
    const turmaNome = normalizarTextoBusca(turma?.nomeEstilo || a.modalidade);
    const telTexto = normalizarTextoBusca(`${a.celular || ""} ${a.telefone || ""} ${a.whatsapp || ""}`);
    const telDigitos = extrairDigitos(`${a.celular || ""}${a.telefone || ""}${a.whatsapp || ""}`);

    if (qNorm && (nome.includes(qNorm) || email.includes(qNorm) || resp.includes(qNorm) || turmaNome.includes(qNorm) || telTexto.includes(qNorm))) {
      return true;
    }
    if (qDigitos.length >= 2 && telDigitos.includes(qDigitos)) {
      return true;
    }
    return false;
  };

  const matchedAlunos = params.alunos.filter(alunoMatchesQuery).slice(0, 6);
  const matchedAlunoIds = new Set(matchedAlunos.map((a) => a.id));

  const matchedTurmas = params.turmas
    .filter((t) => {
      if (!qNorm) return false;
      const nomeEstilo = normalizarTextoBusca(t.nomeEstilo);
      const horario = normalizarTextoBusca(t.horario);
      const inst = normalizarTextoBusca(t.instrutorNome);
      const dias = normalizarTextoBusca((t.diasSemana || []).join(" "));
      return (
        nomeEstilo.includes(qNorm) ||
        horario.includes(qNorm) ||
        inst.includes(qNorm) ||
        dias.includes(qNorm)
      );
    })
    .slice(0, 6);

  let matchedPagamentos: Pagamento[] = [];
  if (params.role !== UserRole.INSTRUTOR) {
    const alunosById = new Map<string, Aluno>();
    for (const a of params.alunos) {
      alunosById.set(a.id, a);
    }

    matchedPagamentos = params.pagamentos
      .filter((p) => {
        if (matchedAlunoIds.has(p.alunoId)) return true;
        const alunoRel = alunosById.get(p.alunoId);
        if (alunoRel && alunoMatchesQuery(alunoRel)) return true;
        const nomePag = normalizarTextoBusca(p.alunoNome);
        const comp = normalizarTextoBusca(obterCompetencia(p));
        const sitLabel = normalizarTextoBusca(classificarSituacaoMensalidade(p, hojeIso).label);
        if (qNorm && (nomePag.includes(qNorm) || comp.includes(qNorm) || sitLabel.includes(qNorm))) {
          return true;
        }
        return false;
      })
      .slice(0, 6);
  }

  return {
    alunos: matchedAlunos,
    turmas: matchedTurmas,
    pagamentos: matchedPagamentos,
  };
}

export type OrdemAlfabetica = "AZ" | "ZA";

export function ordenarPorNomeAluno<T>(
  lista: T[],
  obterNome: (item: T) => string,
  ordem: OrdemAlfabetica = "AZ"
): T[] {
  return [...lista].sort((a, b) => {
    const nomeA = normalizarTextoBusca(obterNome(a));
    const nomeB = normalizarTextoBusca(obterNome(b));
    const comp = nomeA.localeCompare(nomeB, "pt-BR");
    return ordem === "ZA" ? -comp : comp;
  });
}

