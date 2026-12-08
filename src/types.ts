/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

export enum UserRole {
  ADMIN = "ADMIN",
  INSTRUTOR = "INSTRUTOR",
  ALUNO = "ALUNO"
}



export interface MensagemAluno {
  id: string;
  titulo: string;
  mensagem: string;
  canal: "AVISO_PORTAL" | "WHATSAPP";
  enviadoEm: string; // ISO
  enviadoPor: string;
  tipo?: "LEMBRETE_VENCIMENTO" | "COBRANCA_VENCIDA" | "AVISO_GERAL";
  mensalidadeId?: string;
  competencia?: string;
}

export interface Aluno {
  id: string;
  userId: string; // ID link from users collection
  nome: string;
  cpf: string;
  rg: string;
  dataNascimento: string;
  telefone: string;
  whatsapp: string;
  email: string;
  endereco: string;
  responsavel: string;
  foto: string;
  dataMatricula: string;
  graduacaoAtual: string; // "Preparatória - Branca", "1ª Fase - Branca Ponta Amarela", etc.
  dataUltimaGraduacao: string;
  status: "Ativo" | "Inativo" | "Pendente" | "ATIVO" | "INATIVO" | "PENDENTE";
  turmaId: string;
  modalidade: string;
  modalidades?: string[];
  observacoes: string;
  statusFinanceiro: "EM DIA" | "PENDENTE" | "ATRASADO" | "ISENTO" | "Em Dia" | "Atrasado" | "Pendente" | "Isento";

  matricula?: string;
  graduacao?: string;
  celular?: string;
  planoTipo?: "1x_semana" | "2x_semana" | "3x_semana" | "4x_semana" | "outro";
  mensalidade?: number;
  descontoFamiliaTipo?: "percentual" | "fixo" | "nenhum";
  descontoFamiliaValor?: number;
  diaVencimento?: number;
  mensagensEnviadas?: MensagemAluno[];
}

export interface Turma {
  id: string;
  nomeEstilo: string; // Ex: Louva-a-Deus, Wing Chun, Tai Chi Chuan, Sanshou (Sanda)
  instrutorId: string; // ID from instrutores collection
  instrutorNome: string; // Name from instrutores collection
  diasSemana: string[]; // Ex: ["Segunda", "Quarta", "Sexta"]
  horario: string; // Ex: "19:00 - 20:30"
  categoria: "Iniciante" | "Intermediário" | "Avançado" | "Misto";
  capacidade: number;
}

export interface Instrutor {
  id: string;
  nome: string;
  funcao: string;
  telefone: string;
  email: string;
  ativo: boolean;
  observacoes: string;
}

export interface HistoricoCorrecaoPresenca {
  id: string;
  timestamp: string; // ISO string
  dataHoraFormatada: string; // Formato legível pt-BR
  corrigidoPorUid: string;
  corrigidoPorNome: string;
  corrigidoPorRole: string;

  // Identificação do aluno
  alunoId: string;
  alunoNome: string;
  matricula?: string;

  // Valores Anteriores e Novos
  dataAnterior: string;
  dataNova: string;
  horarioAnterior?: string;
  horarioNovo?: string;
  turmaIdAnterior?: string;
  turmaIdNova?: string;
  modalidadeAnterior?: string;
  modalidadeNova?: string;

  // Observações e Tipo de Ação
  observacao?: string;
  acao: "CORRECAO" | "CORRECAO_E_APROVACAO" | "APROVACAO_DIRETA";
}

export interface Presenca {
  id: string;
  alunoId: string;
  modalidade?: string;
  data: string; // YYYY-MM-DD
  horario?: string; // Ex: "15:00 às 16:00"
  status: "PENDING" | "APPROVED" | "REJECTED" | "Presente" | "Faltou" | "Justificado";
  confirmadoPor?: string;
  aprovadoEm?: string;

  // Compatibility fields for legacy views
  turmaId?: string;
  alunoNome?: string;
  observacao?: string;
  solicitadoPorAluno?: boolean;
  createdAt?: string; // Data e horário em que o aluno fez a solicitação no celular (ISO)
  horaSolicitacao?: string; // Horário formatado da solicitação no celular (Ex: "12:35")

  // Preservação do Histórico Original (Imutáveis após criação do check-in)
  dataOriginal?: string;
  horarioOriginal?: string;
  turmaIdOriginal?: string;
  modalidadeOriginal?: string;

  // Auditoria e Histórico de Correções
  historicoCorrecoes?: HistoricoCorrecaoPresenca[];
  ultimaModificacaoEm?: string; // ISO
  ultimaModificacaoPor?: string;
}

export interface GlobalConfigs {
  id: string;
  descontoFamiliarPercentualPadrao: number;
  descontoFamiliarFixoPadrao: number;
  avisoMural: string;
  contatoSuporte: string;
  enderecoAcademia: string;
  diaVencimentoPadrao?: number;
  chavePix?: string;
}

export interface HistoricoGraduacao {
  id: string;
  alunoId: string;
  graduacaoAnterior: string; // "Preparatória - Branca", etc.
  graduacaoNova: string; // "1ª Fase - Branca Ponta Amarela", etc.
  dataGraduacao: string; // YYYY-MM-DD
  avaliador: string;
  observacoes: string;
  resultado: string; // "Aprovado", "Reprovado", etc.

  // Compatibility fields for old pages
  alunoNome?: string;
  sashAnterior?: string;
  sashNovo?: string;
  dataExame?: string;
  status?: string;
  notaTecnica?: number;
  notaFilosofica?: number;
}

// Keep Pagamento alias/interface mapped directly to Mensalidade structure
export interface Pagamento {
  id: string;
  alunoId: string;
  referencia: string; // "01/2027"
  competencia?: string; // "01/2027" - mês das aulas a que se refere
  vencimento: string; // YYYY-MM-DD - data originalmente prevista
  valor: number;
  desconto?: number;
  valorFinal: number;
  valorPrevisto?: number; // Valor originalmente previsto (separado do valorPago)
  valorPago?: number; // Valor efetivamente recebido na baixa
  status: "EM DIA" | "PENDENTE" | "ATRASADO" | "ISENTO" | "Pago" | "Pendente" | "Atrasado" | "PAGO" | "VENCIDO" | "Vencido" | "Pago antecipadamente" | "Pago no vencimento" | "Pago em atraso";
  situacaoDetalhada?: string; // Ex: "Pago antecipadamente", "Pago no vencimento", "Pago em atraso", "Pendente", "Vencida"
  dataPagamento?: string; // Data real em que o pagamento foi recebido (YYYY-MM-DD)
  formaPagamento?: string;
  observacoes?: string;

  // Compatibility fields
  alunoNome?: string;
  dataVencimento?: string; // YYYY-MM-DD (espelho de vencimento)
  metodo?: string;

  // Rastreamento financeiro e conciliação Pix
  pixReferencia?: string;
  pixComprovante?: string;
  pixConciliadoEm?: string;
  pixConciliadoPor?: string;
  lembrete3DiasEnviadoEm?: string;
  lembrete3DiasPor?: string;
  cobrancaEnviadaEm?: string;
  cobrancaEnviadaPor?: string;
  cobrancaCanal?: string;
}

export interface UserProfile {
  uid: string;
  nome: string;
  email: string;
  telefone?: string;
  whatsapp?: string;
  role: UserRole;
  createdAt?: string;
  ativo?: boolean;
  alunoId?: string; // se for Aluno, linka com o Aluno.id
  celular?: string;
  endereco?: string;
}

export interface Exame {
  id: string;
  alunoId: string;
  graduacaoPretendida: string;
  avaliador: string;
  dataExame: string;
  notaTecnica: number;
  notaTeorica: number;
  observacoes: string;
  resultado: "APROVADO" | "REPROVADO" | "PENDENTE" | string;
  alunoNome?: string;
}

export interface Produto {
  id: string;
  nome: string;
  categoria: string;
  estoque: number;
  estoqueMinimo: number;
  valorVenda: number;
  ativo: boolean;

  // Compatibility fields
  valor?: number;
}

export interface Venda {
  id: string;
  data: string; // YYYY-MM-DD
  alunoId: string;
  alunoNome: string;
  produtoId: string;
  produtoNome: string;
  quantidade: number;
  valorUnitario: number;
  valorTotal: number;
  formaPagamento: string;

  // Compatibility fields
  valor?: number;
  dataVenda?: string;
}

export interface Familia {
  id: string;
  nomeFamilia: string;
  responsavel: string;
  telefone: string;
  alunosIds: string[];

  // Compatibility fields
  nome?: string;
}

export interface GraduacoesConfig {
  id: string;
  modalidade: string;
  ordem: number;
  graduacao: string;
  faixa: string;
  ativo: boolean;
}

export interface AlunoModalidade {
  id: string;
  alunoId: string;
  modalidade: string;
  graduacaoAtual: string;
  faixaAtual: string;
  ordemGraduacao: number;
  dataUltimaGraduacao: string;
  ativo: boolean;
}
