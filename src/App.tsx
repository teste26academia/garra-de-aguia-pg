import React, { useState, useEffect, useMemo, useRef } from "react";
import { UserRole, Aluno, Turma, Instrutor, Presenca, HistoricoCorrecaoPresenca, HistoricoGraduacao, Pagamento, GlobalConfigs, Exame, Produto, Venda, Familia, AlunoModalidade, GraduacoesConfig, MensagemAluno } from "./types";
import {
  INITIAL_ALUNOS,
  INITIAL_TURMAS,
  INITIAL_PRESENCAS,
  INITIAL_GRADUACOES,
  INITIAL_PAGAMENTOS,
  INITIAL_CONFIG
} from "./data/mockData";
import AdminPanel, { ConciliarPixPayload } from "./components/AdminPanel";
import FichaAlunoModal from "./components/FichaAlunoModal";
import InstructorPanel from "./components/InstructorPanel";
import StudentPanel from "./components/StudentPanel";
import DocumentationView from "./components/DocumentationView";
import { Dashboard, AppTabId } from "./components/Dashboard";
import { Alunos } from "./components/Alunos";
import { Presencas } from "./components/Presencas";
import { AulasGradeChamada, RegistrarPresencaAulaPayload } from "./components/AulasGradeChamada";
import { ChamadaRapidaBatchPayload } from "./components/ChamadaRapida";
import { TipoAcessoCheckin } from "./components/ModalCheckinAluno";
import {
  buscarPresencaNaAula,
  extrairModalidadeLimpa,
  isPresencaPendente,
} from "./utils/frequenciaSemanal";
import {
  buscarMensalidadeDuplicada,
  buscarPixReferenciaDuplicada,
  calcularCompetenciaEVencimentoMatricula,
  calcularValorLiquidoAluno,
  calcularVencimentoPorCompetencia,
  classificarSituacaoMensalidade,
  formatarDataBR,
  getDataHojeSaoPaulo,
  isMensalidadeIsenta,
  isMensalidadePaga,
  jaPossuiLembrete3Dias,
  normalizarCompetencia,
  normalizarDataIso,
  obterChavePixAcademia,
  obterCompetencia,
  obterDataPagamento,
  obterDataVencimento,
  obterValorPago,
  obterValorPrevisto,
  prepararBaixaPagamento,
  prepararMensalidadeParaSalvar,
} from "./utils/financeiroMensalidades";
import {
  filtrarBuscaGlobal,
  obterAlunosDasTurmas,
  obterPresencasDasTurmas,
  obterTurmasDeHoje,
  obterTurmasDoInstrutor,
  resolverPapelDoPerfil,
  ordenarPorNomeAluno,
} from "./utils/papelAcesso";
import { Relatorios } from "./components/Relatorios";
import { Configuracoes } from "./components/Configuracoes";
import { Perfil } from "./components/Perfil";
import { BrasaoOficial, EagleClawLogo } from "./components/BrasaoOficial";
import { Shield, GraduationCap, User, BookOpen, Sparkles, RefreshCw, LogIn, Lock, Users, Info, Menu as MenuIcon, Bell, Smartphone, Plus, Search, ChevronRight, CreditCard, Award, FileText, CheckCircle2, Trash2, Calendar, ClipboardList, HelpCircle, XCircle, LogOut, ArrowRight, Eye, EyeOff, Activity, Settings, UserPlus, Flame, MapPin, Share2, Clock, CalendarDays, Trophy, DollarSign, Megaphone, ArrowLeft, X } from "lucide-react";
import { useAuth } from "./context/AuthContext";
import { db, handleFirestoreError, OperationType } from "./firebase";
import { 
  collection, 
  doc, 
  setDoc, 
  updateDoc, 
  deleteDoc, 
  onSnapshot, 
  query, 
  where,
  getDoc,
  getDocs,
  runTransaction,
  writeBatch
} from "firebase/firestore";

const APP_VERSION_LABEL =
  typeof __APP_VERSION_LABEL__ !== "undefined" ? __APP_VERSION_LABEL__ : "v12";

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
  { ordem: 10, graduacao: "2º Dhuen", faixa: "Preta" }
];

const TAI_CHI_GRADUATIONS = [
  { ordem: 1, graduacao: "Preparatória", faixa: "Branca" },
  { ordem: 2, graduacao: "1ª Fase", faixa: "Branca Ponta Amarela" },
  { ordem: 3, graduacao: "2ª Fase", faixa: "Branca Ponta Verde" },
  { ordem: 4, graduacao: "3ª Fase", faixa: "Verde" }
];

const BOXE_CHINES_GRADUATIONS = [
  { ordem: 1, graduacao: "Preparatória", faixa: "Branca" },
  { ordem: 2, graduacao: "1ª Fase", faixa: "Laranja" },
  { ordem: 3, graduacao: "2ª Fase", faixa: "Vermelha" },
  { ordem: 4, graduacao: "3ª Fase", faixa: "Azul" },
  { ordem: 5, graduacao: "4ª Fase", faixa: "Marrom" },
  { ordem: 6, graduacao: "5ª Fase", faixa: "Preta" }
];

function getSubModalityGradeAndFaixa(modName: string, gradName: string) {
  let list = KUNG_FU_GRADUATIONS;
  if (modName === "Tai Chi Chuan") list = TAI_CHI_GRADUATIONS;
  if (modName === "Boxe Chinês") list = BOXE_CHINES_GRADUATIONS;

  const target = (gradName || "").toLowerCase().trim();

  // Try to find an exact match or substring match or if target contains graduacao or faixa
  const matched = list.find(g => {
    const fullGradAndFaixa = `${g.graduacao} - ${g.faixa}`.toLowerCase();
    return fullGradAndFaixa === target ||
           fullGradAndFaixa.includes(target) || 
           target.includes(g.graduacao.toLowerCase()) ||
           (g.faixa !== "Branca" && target.includes(g.faixa.toLowerCase()));
  });

  if (matched) {
    return {
      graduacao: matched.graduacao,
      faixa: matched.faixa,
      ordem: matched.ordem
    };
  }

  // Fallbacks: if "amarela/laranja/vermelha/verde/azul/marrom/preta"
  if (target.includes("amarela")) {
    const item = list.find(g => g.faixa.toLowerCase().includes("amarela") || g.graduacao.toLowerCase().includes("1ª"));
    if (item) return { graduacao: item.graduacao, faixa: item.faixa, ordem: item.ordem };
  }
  if (target.includes("laranja")) {
    const item = list.find(g => g.faixa.toLowerCase().includes("laranja"));
    if (item) return { graduacao: item.graduacao, faixa: item.faixa, ordem: item.ordem };
  }
  if (target.includes("vermelha")) {
    const item = list.find(g => g.faixa.toLowerCase().includes("vermelha"));
    if (item) return { graduacao: item.graduacao, faixa: item.faixa, ordem: item.ordem };
  }
  if (target.includes("verde")) {
    const item = list.find(g => g.faixa.toLowerCase().includes("verde") || g.graduacao.toLowerCase().includes("3ª"));
    if (item) return { graduacao: item.graduacao, faixa: item.faixa, ordem: item.ordem };
  }
  if (target.includes("azul")) {
    const item = list.find(g => g.faixa.toLowerCase().includes("azul"));
    if (item) return { graduacao: item.graduacao, faixa: item.faixa, ordem: item.ordem };
  }
  if (target.includes("marrom")) {
    const item = list.find(g => g.faixa.toLowerCase().includes("marrom"));
    if (item) return { graduacao: item.graduacao, faixa: item.faixa, ordem: item.ordem };
  }
  if (target.includes("preta")) {
    const item = list.find(g => g.faixa.toLowerCase().includes("preta") || g.graduacao.toLowerCase().includes("preta"));
    if (item) return { graduacao: item.graduacao, faixa: item.faixa, ordem: item.ordem };
  }

  // Default fallback
  return {
    graduacao: list[0].graduacao,
    faixa: list[0].faixa,
    ordem: list[0].ordem
  };
}

export default function App() {
  const { 
    user, 
    userProfile, 
    loading: authLoading, 
    error: authError, 
    sendPasswordReset, 
    signInWithEmail, 
    signUpWithEmail, 
    logout, 
    retryAuth,
    setError: setAuthError
  } = useAuth();

  const roleFromProfile = resolverPapelDoPerfil(userProfile, user?.email);
  const isAdmin = roleFromProfile === UserRole.ADMIN;
  const isAluno = roleFromProfile === UserRole.ALUNO;
  const isInstructor = roleFromProfile === UserRole.INSTRUTOR;

  // Current active viewport role (apenas Admin pode pré-visualizar outros papéis)
  const [activeRole, setActiveRole] = useState<UserRole>(UserRole.ADMIN);
  const effectiveRole: UserRole = isAdmin ? activeRole : roleFromProfile;
  const [showDocs, setShowDocs] = useState<boolean>(false); // set default doc view to false for high-fidelity clean app screen!
  const [activeBottomTab, setActiveBottomTab] = useState<AppTabId>("inicio");
  const [sideDrawerOpen, setSideDrawerOpen] = useState<boolean>(false);
  const [pwaModalOpen, setPwaModalOpen] = useState<boolean>(false);
  const [showPassword, setShowPassword] = useState<boolean>(false);
  const [showAddForm, setShowAddForm] = useState<boolean>(false);
  const [searchTerm, setSearchTerm] = useState<string>("");
  const [presenceFilter, setPresenceFilter] = useState<"PENDING" | "APPROVED" | "REJECTED">("PENDING");
  const [financeiroFiltroInicial, setFinanceiroFiltroInicial] = useState<"TODAS" | "PENDENTES" | "VENCIDAS" | "PAGAS">("TODAS");
  const [financeiroSearchInicial, setFinanceiroSearchInicial] = useState<string>("");
  const [turmaSelecionadaParaGrade, setTurmaSelecionadaParaGrade] = useState<string>("");
  const [globalSearchQuery, setGlobalSearchQuery] = useState<string>("");
  const [globalSearchOpen, setGlobalSearchOpen] = useState<boolean>(false);
  const globalSearchRef = useRef<HTMLDivElement | null>(null);

  // Aluno-specific state
  const [filterStatus, setFilterStatus] = useState<"ATIVOS" | "INATIVOS" | "PENDENTES" | "TODOS">("ATIVOS");
  const [ordemAlunos, setOrdemAlunos] = useState<"AZ" | "ZA">("AZ");
  const [selectedCheckinDate, setSelectedCheckinDate] = useState<string>(new Date().toISOString().split("T")[0]);
  const [studentStatusMsg, setStudentStatusMsg] = useState<string>("");
  const [selectedFichaAluno, setSelectedFichaAluno] = useState<Aluno | null>(null);
  const [editingAlunoForForm, setEditingAlunoForForm] = useState<Aluno | null>(null);

  // Exames manual registry states
  const [alunoSelecionadoExame, setAlunoSelecionadoExame] = useState<Aluno | null>(null);
  const [exameModalidade, setExameModalidade] = useState<string>("Kung Fu");
  const [exameGradPretendida, setExameGradPretendida] = useState<string>("Preparatória");
  const [exameData, setExameData] = useState<string>(new Date().toISOString().split("T")[0]);
  const [exameNotaTec, setExameNotaTec] = useState<number>(8);
  const [exameNotaTeor, setExameNotaTeor] = useState<number>(8);
  const [exameAvaliador, setExameAvaliador] = useState<string>("Professor Décio");
  const [exameStatus, setExameStatus] = useState<"Aprovado" | "Reprovado" | "Pendente">("Aprovado");
  const [exameObs, setExameObs] = useState<string>("");

  // Logo asset load tracking states (Permanent Brand Protection Rule)
  const [headerLogoError, setHeaderLogoError] = useState<boolean>(false);
  const [footerLogoError, setFooterLogoError] = useState<boolean>(false);

  // Core synchronized Firestore list states
  const [alunos, setAlunos] = useState<Aluno[]>([]);
  const [turmas, setTurmas] = useState<Turma[]>([]);
  const [presencas, setPresencas] = useState<Presenca[]>([]);
  const [graduacoes, setGraduacoes] = useState<HistoricoGraduacao[]>([]);
  const [pagamentos, setPagamentos] = useState<Pagamento[]>([]);
  const [config, setConfig] = useState<GlobalConfigs>(INITIAL_CONFIG);
  const [exames, setExames] = useState<Exame[]>([]);
  const [produtos, setProdutos] = useState<Produto[]>([]);
  const [vendas, setVendas] = useState<Venda[]>([]);
  const [familias, setFamilias] = useState<Familia[]>([]);
  const [instrutores, setInstrutores] = useState<Instrutor[]>([]);
  const [alunoModalidades, setAlunoModalidades] = useState<AlunoModalidade[]>([]);
  const [graduacoesConfig, setGraduacoesConfig] = useState<GraduacoesConfig[]>([]);
  const [isSyncingUsers, setIsSyncingUsers] = useState<boolean>(false);

  // DB Sync Status States
  const [dbLoading, setDbLoading] = useState<boolean>(false);
  const [dbError, setDbError] = useState<string | null>(null);
  const [firestoreSyncError, setFirestoreSyncError] = useState<string | null>(null);
  const [retryDbCount, setRetryDbCount] = useState<number>(0);

  // Email and Password Login/Register States
  const [authMode, setAuthMode] = useState<"login" | "register" | "forgot">("login");
  const [authEmail, setAuthEmail] = useState<string>("");
  const [authPassword, setAuthPassword] = useState<string>("");
  const [authNome, setAuthNome] = useState<string>("");
  const [submittingAuth, setSubmittingAuth] = useState<boolean>(false);
  const [migrating, setMigrating] = useState<boolean>(false);
  const [migrationStatus, setMigrationStatus] = useState<string | null>(null);

  // Authentication Submission Handler using Firebase Authentication and Firestore User Profiles
  const handleAuthSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSubmittingAuth(true);
    setAuthError(null);
    try {
      if (authMode === "login") {
        await signInWithEmail(authEmail, authPassword);
      } else if (authMode === "register") {
        // Default register role is ALUNO
        await signUpWithEmail(authEmail, authPassword, authNome, "ALUNO");
        alert("Sua conta foi criada com sucesso! A administração da academia avaliará seus dados e liberará seu acesso remoto.");
      } else if (authMode === "forgot") {
        await sendPasswordReset(authEmail);
        alert("Seu link de alteração de senha foi disparado por e-mail com sucesso!");
        setAuthMode("login");
      }
    } catch (err: any) {
      console.error("Auth submit failed:", err);
      setAuthError(err.message || "Ocorreu um erro no portal de autenticação.");
    } finally {
      setSubmittingAuth(false);
    }
  };

  // Set default active view role based on loaded authenticated profile
  useEffect(() => {
    if (userProfile) {
      setActiveRole(resolverPapelDoPerfil(userProfile, user?.email));
    }
  }, [userProfile, user?.email]);

  // Fechar busca global ao clicar fora ou pressionar ESC
  useEffect(() => {
    const handleClickOutside = (event: MouseEvent) => {
      if (globalSearchRef.current && !globalSearchRef.current.contains(event.target as Node)) {
        setGlobalSearchOpen(false);
      }
    };
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        setGlobalSearchOpen(false);
      }
    };
    document.addEventListener("mousedown", handleClickOutside);
    document.addEventListener("keydown", handleKeyDown);
    return () => {
      document.removeEventListener("mousedown", handleClickOutside);
      document.removeEventListener("keydown", handleKeyDown);
    };
  }, []);

  // Proteção de abas por papel: redireciona caso a aba ativa não seja permitida no perfil atual
  useEffect(() => {
    if (!userProfile) return;
    const allowedTabs: AppTabId[] =
      effectiveRole === UserRole.ADMIN
        ? ["inicio", "alunos", "aulas", "presencas", "financeiro", "graduacoes", "relatorios", "eventos", "configuracoes", "menu"]
        : effectiveRole === UserRole.INSTRUTOR
        ? ["inicio", "aulas", "presencas", "alunos", "menu"]
        : ["inicio", "presencas", "relatorios", "menu"];

    if (!allowedTabs.includes(activeBottomTab)) {
      setActiveBottomTab("inicio");
    }
  }, [userProfile, effectiveRole, activeBottomTab]);

  // Establish live onSnapshot subscriptions conforming to standard Security Query Enforcers
  useEffect(() => {
    if (!user || !userProfile) return;

    setDbLoading(true);
    setDbError(null);
    setFirestoreSyncError(null);

    const unsubscribes: (() => void)[] = [];
    const roleDoUsuario = resolverPapelDoPerfil(userProfile, user?.email);
    const isPowerUser = isAdmin || roleDoUsuario === UserRole.INSTRUTOR;
    const podeLerFinanceiro = roleDoUsuario !== UserRole.INSTRUTOR;

    // 1. Configs live subscription
    try {
      const configRef = doc(db, "configuracoes", "global_config");
      const unsubConfig = onSnapshot(configRef, (snapshot) => {
        if (snapshot.exists()) {
          const data = snapshot.data() as GlobalConfigs;
          if (data.enderecoAcademia === "Av. Presidente Kennedy, 1234 - Praia Grande, SP") {
            data.enderecoAcademia = "Rua Guimarães Rosa 1191 - Praia Grande, SP";
            updateDoc(configRef, { enderecoAcademia: "Rua Guimarães Rosa 1191 - Praia Grande, SP" }).catch(e => {
              console.warn("Falha ao atualizar o endereço antigo da academia no Firestore:", e);
            });
          }
          setConfig(data);
        } else {
          // Fallback local robusto sem gravação automática não autorizada nas regras de segurança
          setConfig(INITIAL_CONFIG);
        }
      }, (err) => {
        console.warn("Sincronização de configurações ativa localmente (modo offline/fallback).");
        setConfig(INITIAL_CONFIG);
      });
      unsubscribes.push(unsubConfig);
    } catch (e) {
      console.error("Falha ao configurar sincronização de configurações:", e);
    }

    // 2. Turmas live subscription
    try {
      const turmasRef = collection(db, "turmas");
      const unsubTurmas = onSnapshot(turmasRef, async (querySnapshot) => {
        if (querySnapshot.empty) {
          console.log("Banco de dados do Firestore limpo para turmas.");
          setTurmas([]);
        } else {
          const list: Turma[] = [];
          querySnapshot.forEach((doc) => {
            list.push({ id: doc.id, ...doc.data() } as Turma);
          });
          setTurmas(list);
        }
      }, (err) => {
        console.warn("Utilizando cronograma de turmas lido localmente ou vazio.");
        setTurmas([]);
      });
      unsubscribes.push(unsubTurmas);
    } catch (e) {
      console.error("Falha ao configurar sincronização de turmas:", e);
    }

    // 3. Alunos live subscription (using Query Enforcer filters for students to match Firestore Security rules)
    try {
      const alunosRef = collection(db, "alunos");
      const emailVariations = [
        userProfile?.email || "",
        (userProfile?.email || "").toLowerCase(),
        (userProfile?.email || "").toUpperCase()
      ].filter((v, i, self) => v && self.indexOf(v) === i);

      const q = isPowerUser 
        ? alunosRef 
        : query(alunosRef, where("email", "in", emailVariations));

      const unsubAlunos = onSnapshot( q, async (querySnapshot) => {
        if (querySnapshot.empty) {
          console.log("Lista de alunos do Firestore retornou vazia, usando dados em memória.");
          setAlunos(isPowerUser ? INITIAL_ALUNOS : []);
        } else {
          const list: Aluno[] = [];
          querySnapshot.forEach((doc) => {
            list.push({ id: doc.id, ...doc.data() } as Aluno);
          });
          setAlunos(list);
        }
      }, (err) => {
        console.warn("Utilizando lista de alunos local.");
        setAlunos(isPowerUser ? INITIAL_ALUNOS : []);
      });
      unsubscribes.push(unsubAlunos);
    } catch (e) {
      console.error("Falha ao configurar sincronização de alunos:", e);
    }

    // 4. Mensalidades live subscription (Instrutor não recebe nem consulta dados financeiros)
    try {
      if (!podeLerFinanceiro) {
        setPagamentos([]);
      } else {
        const payRef = collection(db, "mensalidades");
        const q = isPowerUser 
          ? payRef 
          : (userProfile.alunoId 
              ? query(payRef, where("alunoId", "==", userProfile.alunoId)) 
              : null);

        if (q) {
          const unsubPay = onSnapshot(q, async (querySnapshot) => {
            if (querySnapshot.empty) {
              console.log("Lista de mensalidades do Firestore retornou vazia, usando dados locais.");
              setPagamentos(isPowerUser ? INITIAL_PAGAMENTOS : []);
            } else {
              const list: Pagamento[] = [];
              querySnapshot.forEach((doc) => {
                list.push({ id: doc.id, ...doc.data() } as Pagamento);
              });
              setPagamentos(list);
            }
          }, (err) => {
            console.warn("Utilizando dados financeiros locais.");
            setPagamentos(isPowerUser ? INITIAL_PAGAMENTOS : []);
          });
          unsubscribes.push(unsubPay);
        } else {
          setPagamentos([]);
        }
      }
    } catch (e) {
      console.error("Falha ao configurar sincronização de mensalidades:", e);
    }

    // 5. Presenças live subscription
    try {
      const presRef = collection(db, "presencas");
      const q = isPowerUser 
        ? presRef 
        : (userProfile.alunoId 
            ? query(presRef, where("alunoId", "==", userProfile.alunoId)) 
            : null);

      if (q) {
        const unsubPres = onSnapshot(q, async (querySnapshot) => {
          if (querySnapshot.empty) {
            console.log("Lista de presenças do Firestore retornou vazia, usando histórico padrão.");
            setPresencas(isPowerUser ? INITIAL_PRESENCAS : []);
          } else {
            const list: Presenca[] = [];
            querySnapshot.forEach((doc) => {
              list.push({ id: doc.id, ...doc.data() } as Presenca);
            });
            setPresencas(list);
          }
        }, (err) => {
          console.warn("Utilizando histórico de presenças local.");
          setPresencas(isPowerUser ? INITIAL_PRESENCAS : []);
        });
        unsubscribes.push(unsubPres);
      } else {
        setPresencas([]);
      }
    } catch (e) {
      console.error("Falha ao configurar sincronização de presenças:", e);
    }

    // 6. Exames live subscription
    try {
      const exRef = collection(db, "graduacoes");
      const q = isPowerUser 
        ? exRef 
        : (userProfile.alunoId 
            ? query(exRef, where("alunoId", "==", userProfile.alunoId)) 
            : null);

      if (q) {
        const unsubEx = onSnapshot(q, async (querySnapshot) => {
          if (querySnapshot.empty) {
            console.log("Histórico de graduação do Firestore retornou vazio, usando dados locais.");
            setGraduacoes(isPowerUser ? INITIAL_GRADUACOES : []);
          } else {
            const list: HistoricoGraduacao[] = [];
            querySnapshot.forEach((doc) => {
              list.push({ id: doc.id, ...doc.data() } as HistoricoGraduacao);
            });
            setGraduacoes(list);
          }
        }, (err) => {
          console.warn("Utilizando histórico de exames/graduações local.");
          setGraduacoes(isPowerUser ? INITIAL_GRADUACOES : []);
        });
        unsubscribes.push(unsubEx);
      } else {
        setGraduacoes([]);
      }
    } catch (e) {
      console.error("Falha ao configurar sincronização de exames/graduações:", e);
    }

    // 6.2. exames live subscription
    try {
      const examesRef = collection(db, "exames");
      const q = isPowerUser 
        ? examesRef 
        : (userProfile.alunoId 
            ? query(examesRef, where("alunoId", "==", userProfile.alunoId)) 
            : null);

      if (q) {
        const unsubExames = onSnapshot(q, (querySnapshot) => {
          const list: Exame[] = [];
          querySnapshot.forEach((doc) => {
            list.push({ id: doc.id, ...doc.data() } as Exame);
          });
          setExames(list);
        });
        unsubscribes.push(unsubExames);
      } else {
        setExames([]);
      }
    } catch (e) {
      console.error("Falha ao sincronizar exames:", e);
    }

    // 6.3. produtos live subscription (apenas Admin)
    try {
      if (roleDoUsuario !== UserRole.ADMIN) {
        setProdutos([]);
      } else {
        const produtosRef = collection(db, "produtos");
        const unsubProdutos = onSnapshot(produtosRef, (querySnapshot) => {
          const list: Produto[] = [];
          querySnapshot.forEach((doc) => {
            list.push({ id: doc.id, ...doc.data() } as Produto);
          });
          setProdutos(list);
        });
        unsubscribes.push(unsubProdutos);
      }
    } catch (e) {
      console.error("Falha ao sincronizar produtos:", e);
    }

    // 6.4. vendas live subscription (apenas Admin e Aluno próprio)
    try {
      if (!podeLerFinanceiro) {
        setVendas([]);
      } else {
        const vendasRef = collection(db, "vendas");
        const q = isPowerUser 
          ? vendasRef 
          : (userProfile.alunoId 
              ? query(vendasRef, where("alunoId", "==", userProfile.alunoId)) 
              : null);

        if (q) {
          const unsubVendas = onSnapshot(q, (querySnapshot) => {
            const list: Venda[] = [];
            querySnapshot.forEach((doc) => {
              list.push({ id: doc.id, ...doc.data() } as Venda);
            });
            setVendas(list);
          });
          unsubscribes.push(unsubVendas);
        } else {
          setVendas([]);
        }
      }
    } catch (e) {
      console.error("Falha ao sincronizar vendas:", e);
    }

    // 6.5. familias live subscription (apenas Admin)
    try {
      if (roleDoUsuario !== UserRole.ADMIN) {
        setFamilias([]);
      } else {
        const familiasRef = collection(db, "familias");
        const unsubFamilias = onSnapshot(familiasRef, (querySnapshot) => {
          const list: Familia[] = [];
          querySnapshot.forEach((doc) => {
            list.push({ id: doc.id, ...doc.data() } as Familia);
          });
          setFamilias(list);
        });
        unsubscribes.push(unsubFamilias);
      }
    } catch (e) {
      console.error("Falha ao sincronizar familias:", e);
    }

    // 6.6. instrutores live subscription
    try {
      const instRef = collection(db, "instrutores");
      const unsubInst = onSnapshot(instRef, (querySnapshot) => {
        const list: Instrutor[] = [];
        querySnapshot.forEach((doc) => {
          list.push({ id: doc.id, ...doc.data() } as Instrutor);
        });
        setInstrutores(list);
      }, (err) => {
        console.warn("Utilizando lista de instrutores vazia localmente:", err);
        setInstrutores([]);
      });
      unsubscribes.push(unsubInst);
    } catch (e) {
      console.error("Falha ao sincronizar instrutores:", e);
    }

    // 6.7. aluno_modalidades live subscription
    try {
      const amRef = collection(db, "aluno_modalidades");
      const q = isPowerUser 
        ? amRef 
        : (userProfile.alunoId 
            ? query(amRef, where("alunoId", "==", userProfile.alunoId)) 
            : null);

      if (q) {
        const unsubAm = onSnapshot(q, (querySnapshot) => {
          const list: AlunoModalidade[] = [];
          querySnapshot.forEach((doc) => {
            list.push({ id: doc.id, ...doc.data() } as AlunoModalidade);
          });
          setAlunoModalidades(list);
        }, (err) => {
          console.warn("Utilizando lista de aluno_modalidades vazia localmente:", err);
        });
        unsubscribes.push(unsubAm);
      } else {
        setAlunoModalidades([]);
      }
    } catch (e) {
      console.error("Falha ao sincronizar aluno_modalidades:", e);
    }

    // 6.8. graduacoes_config live subscription
    try {
      const gcRef = collection(db, "graduacoes_config");
      const unsubGc = onSnapshot(gcRef, (querySnapshot) => {
        const list: GraduacoesConfig[] = [];
        querySnapshot.forEach((doc) => {
          list.push({ id: doc.id, ...doc.data() } as GraduacoesConfig);
        });
        setGraduacoesConfig(list);
      }, (err) => {
        console.warn("Utilizando lista de graduacoes_config vazia localmente:", err);
      });
      unsubscribes.push(unsubGc);
    } catch (e) {
      console.error("Falha ao sincronizar graduacoes_config:", e);
    }

    // Finish loader
    const timer = setTimeout(() => {
      setDbLoading(false);
    }, 800);

    return () => {
      clearTimeout(timer);
      unsubscribes.forEach((unsub) => unsub());
    };
  }, [user, userProfile, retryDbCount]);

  // Rule 2 check: Email deciopadovanijr@gmail.com or profile role is auto-recognized as Master Admin
  const isCurrentlyAdminByEmail = userProfile?.role === "ADMIN" || user?.email === "deciopadovanijr@gmail.com";

  // Helper to align a student's enrolled modalities with matching entries in "aluno_modalidades"
  const syncStudentModalitiesRecords = async (studentId: string, newAlunoData: any) => {
    if (!studentId || studentId === "undefined") {
      console.warn("syncStudentModalitiesRecords abortado: ID do aluno está indefinido.");
      return;
    }
    if (!newAlunoData) {
      console.warn("syncStudentModalitiesRecords abortado: dados do aluno estão vazios.");
      return;
    }
    try {
      const officialMods = ["Kung Fu", "Tai Chi Chuan", "Boxe Chinês"];
      let activeModsInput: string[] = [];
      if (newAlunoData.modalidades && newAlunoData.modalidades.length > 0) {
        activeModsInput = newAlunoData.modalidades;
      } else if (newAlunoData.modalidade) {
        activeModsInput = String(newAlunoData.modalidade).split(",").map((x: string) => x.trim()).filter(Boolean);
      } else {
        activeModsInput = ["Kung Fu"];
      }

      const normalizedActiveMods = activeModsInput.map((m: string) => {
        const lowerM = (m || "").toLowerCase();
        if (lowerM.includes("tai chi") || lowerM.includes("taichi")) return "Tai Chi Chuan";
        if (lowerM.includes("boxe") || lowerM.includes("sanda")) return "Boxe Chinês";
        return "Kung Fu";
      });

      for (const modName of officialMods) {
        const isEnrolled = (normalizedActiveMods as string[]).includes(modName);
        const alModId = `am_${studentId}_${modName.replace(/\s+/g, "")}`;
        const existingRecord = alunoModalidades.find(am => am && am.alunoId === studentId && am.modalidade === modName);

        if (isEnrolled) {
          if (existingRecord) {
            await setDoc(doc(db, "aluno_modalidades", alModId), {
              ...existingRecord,
              ativo: true
            }, { merge: true });
          } else {
            const legacyRank = newAlunoData.graduacao || newAlunoData.graduacaoAtual || "Preparatória - Branca";
            const gradeDetails = getSubModalityGradeAndFaixa(modName, legacyRank);
            await setDoc(doc(db, "aluno_modalidades", alModId), {
              id: alModId,
              alunoId: studentId,
              modalidade: modName,
              graduacaoAtual: gradeDetails.graduacao || "Preparatória",
              faixaAtual: gradeDetails.faixa || "Branca",
              ordemGraduacao: gradeDetails.ordem || 1,
              dataUltimaGraduacao: newAlunoData.dataUltimaGraduacao || new Date().toISOString().split("T")[0],
              ativo: true
            });
          }
        } else {
          if (existingRecord) {
            await setDoc(doc(db, "aluno_modalidades", alModId), {
              ...existingRecord,
              ativo: false
            }, { merge: true });
          }
        }
      }
    } catch (err) {
      console.error("Erro ao sincronizar modalidades do aluno no Firestore:", err);
    }
  };

  // Manual migration logic for legacy students (admin trigger only)

  const handleManualLegacyMigration = async () => {
    if (!isAdmin && userProfile?.role !== "INSTRUTOR") {
      setMigrationStatus("Permissão negada para migração.");
      return;
    }
    setMigrating(true);
    setMigrationStatus("Migrando...");
    try {
      let count = 0;
      for (const student of (alunos || [])) {
        if (!student || !student.id || student.id === "undefined") {
          continue;
        }

        let studentMods: string[] = [];
        if (student.modalidades && student.modalidades.length > 0) {
          studentMods = student.modalidades;
        } else if (student.modalidade) {
          studentMods = String(student.modalidade).split(",").map((x: string) => x.trim()).filter(Boolean);
        } else {
          studentMods = ["Kung Fu"];
        }

        const normalizedMods = studentMods.map((m: string) => {
          const lowerM = (m || "").toLowerCase();
          if (lowerM.includes("tai chi") || lowerM.includes("taichi")) return "Tai Chi Chuan";
          if (lowerM.includes("boxe") || lowerM.includes("sanda")) return "Boxe Chinês";
          return "Kung Fu";
        });

        for (const modName of normalizedMods) {
          const alModId = `am_${student.id}_${modName.replace(/\s+/g, "")}`;
          const existing = (alunoModalidades || []).find((am: any) => am && am.alunoId === student.id && am.modalidade === modName);
          
          if (!existing) {
            console.log(`Migrando estrutura do aluno legado ${student.nome || "Sem Nome"} para a modalidade ${modName}`);
            const legacyRank = student.graduacao || student.graduacaoAtual || "Preparatória - Branca";
            const gradeDetails = getSubModalityGradeAndFaixa(modName, legacyRank);
            
            await setDoc(doc(db, "aluno_modalidades", alModId), {
              id: alModId,
              alunoId: student.id,
              modalidade: modName,
              graduacaoAtual: gradeDetails.graduacao || "Preparatória",
              faixaAtual: gradeDetails.faixa || "Branca",
              ordemGraduacao: gradeDetails.ordem || 1,
              dataUltimaGraduacao: student.dataUltimaGraduacao || new Date().toISOString().split("T")[0],
              ativo: true
            });
            count++;
          }
        }
      }
      setMigrationStatus(`Migração concluída! ${count} alunos processados.`);
    } catch (err: any) {
      console.error("Falha ao migrar estrutura de modalidades dos alunos:", err);
      setMigrationStatus(`Erro: ${err?.message || err}`);
    } finally {
      setMigrating(false);
      setTimeout(() => {
        setMigrationStatus(null);
      }, 6000);
    }
  };

  // 1. ADD Student (Admin Form mapped to Firestore)
  const handleAddAluno = async (newAlunoData: any) => {
    try {
      const formEmail = newAlunoData.email ? newAlunoData.email.trim().toLowerCase() : "";
      if (newAlunoData.id) {
        // Modo de edição
        const existingId = newAlunoData.id;
        const studentRef = doc(db, "alunos", existingId);

        await updateDoc(studentRef, {
          nome: newAlunoData.nome,
          email: formEmail,
          celular: newAlunoData.celular || "",
          cpf: newAlunoData.cpf,
          rg: newAlunoData.rg || "",
          dataNascimento: newAlunoData.dataNascimento || "",
          graduacao: newAlunoData.graduacao || "Preparatória - Branca",
          graduacaoAtual: newAlunoData.graduacaoAtual || newAlunoData.graduacao || "Preparatória - Branca",
          turmaId: newAlunoData.turmaId,
          planoTipo: newAlunoData.planoTipo || "2x_semana",
          mensalidade: newAlunoData.mensalidade || 160,
          descontoFamiliaTipo: newAlunoData.descontoFamiliaTipo || "nenhum",
          descontoFamiliaValor: newAlunoData.descontoFamiliaValor || 0,
          observacoes: newAlunoData.observacoes || "",
          endereco: newAlunoData.endereco || "",
          telefone: newAlunoData.telefone || newAlunoData.celular || "",
          whatsapp: newAlunoData.whatsapp || newAlunoData.celular || "",
          responsavel: newAlunoData.responsavel || "",
          foto: newAlunoData.foto || "",
          dataMatricula: newAlunoData.dataMatricula || new Date().toISOString().split("T")[0],
          modalidade: newAlunoData.modalidade || "Kung Fu",
          statusFinanceiro: newAlunoData.statusFinanceiro || "EM DIA",
          status: newAlunoData.status || "Ativo"
        });

        await syncStudentModalitiesRecords(existingId, newAlunoData);
        alert("Dados do aluno atualizados com sucesso!");
        return;
      }

      const newId = `stu_${Date.now()}`;
      const newAluno: Aluno = {
        ...newAlunoData,
        email: formEmail,
        id: newId,
        userId: newAlunoData.userId || "",
        statusFinanceiro: newAlunoData.statusFinanceiro || "EM DIA",
        graduacaoAtual: newAlunoData.graduacaoAtual || newAlunoData.graduacao || "Preparatória - Branca",
        graduacao: newAlunoData.graduacao || "Preparatória - Branca",
        telefone: newAlunoData.telefone || newAlunoData.celular || "",
        whatsapp: newAlunoData.whatsapp || newAlunoData.celular || "",
        status: newAlunoData.status || "Ativo",
        modalidade: newAlunoData.modalidade || "Kung Fu",
        foto: newAlunoData.foto || "",
        responsavel: newAlunoData.responsavel || "",
        rg: newAlunoData.rg || "",
        dataMatricula: newAlunoData.dataMatricula || new Date().toISOString().split("T")[0],
        dataUltimaGraduacao: newAlunoData.dataUltimaGraduacao || new Date().toISOString().split("T")[0]
      };

      await setDoc(doc(db, "alunos", newId), newAluno);
      await syncStudentModalitiesRecords(newId, newAlunoData);

      // Automatically generate first invoice honoring net family discount & fixed due-date rule (never today + 30d)!
      if (newAluno.statusFinanceiro !== "ISENTO") {
        const { bruto, desconto, liquido } = calcularValorLiquidoAluno(
          newAluno.mensalidade || 160,
          newAluno.descontoFamiliaTipo || "nenhum",
          newAluno.descontoFamiliaValor || 0
        );
        const { competencia: compInicial, dataVencimento: vencInicial } =
          calcularCompetenciaEVencimentoMatricula(newAluno, config.diaVencimentoPadrao || 5);

        const jaExiste = buscarMensalidadeDuplicada(pagamentos, newId, compInicial);
        if (!jaExiste) {
          const hojeSp = getDataHojeSaoPaulo();
          const isQuitado = newAluno.statusFinanceiro === "EM DIA";
          const newPayment = prepararMensalidadeParaSalvar({
            id: `pay_${Date.now()}`,
            alunoId: newId,
            alunoNome: newAluno.nome,
            valor: bruto,
            desconto,
            valorFinal: liquido,
            valorPrevisto: liquido,
            referencia: compInicial,
            competencia: compInicial,
            dataVencimento: vencInicial,
            vencimento: vencInicial,
            status: isQuitado ? "PAGO" : "PENDENTE",
            ...(isQuitado ? { dataPagamento: hojeSp, valorPago: liquido, formaPagamento: "PIX" } : {})
          });

          await setDoc(doc(db, "mensalidades", newPayment.id), newPayment);
        }
      }
      alert("Aluno cadastrado com sucesso!");
    } catch (err) {
      console.error("handleAddAluno failed:", err);
      try {
        handleFirestoreError(err, OperationType.WRITE, "alunos");
      } catch (e: any) {
        alert("Erro ao salvar aluno no Firestore: " + e.message);
      }
    }
  };

  // 1.5. UPDATE Student Profile (Self profile update for regular students)
  const handleUpdateCadastroProfile = async (dados: { 
    nome: string; 
    celular: string; 
    endereco: string;
    cpf?: string;
    rg?: string;
    dataNascimento?: string;
    foto?: string;
    responsavel?: string;
  }) => {
    if (!user || !userProfile) return;
    try {
      // 1. Atualiza na coleção de usuários do Auth (users)
      const userRef = doc(db, "users", user.uid);
      await updateDoc(userRef, {
        nome: dados.nome,
        celular: dados.celular || "",
        endereco: dados.endereco || "",
        ...(dados.cpf ? { cpf: dados.cpf } : {}),
        ...(dados.rg ? { rg: dados.rg } : {}),
        ...(dados.dataNascimento ? { dataNascimento: dados.dataNascimento } : {}),
        ...(dados.foto ? { foto: dados.foto } : {}),
        ...(dados.responsavel ? { responsavel: dados.responsavel } : {})
      });

      // Se o usuário for Administrador ou Instrutor, o perfil pessoal é apenas em users
      if (userProfile.role !== "ALUNO") {
        alert("Perfil atualizado com sucesso!");
        return;
      }

      // 2. Se for ALUNO, atualiza também a sua ficha de aluno (alunos)
      const targetAlunoId = userProfile.alunoId || `stu_${user.uid}`;
      const studentRef = doc(db, "alunos", targetAlunoId);

      // Calcular a completude com os novos dados
      const currentData = alunos.find(a => a.id === targetAlunoId);
      
      const updatedData = {
        ...currentData,
        nome: dados.nome,
        celular: dados.celular || "",
        telefone: dados.celular || "",
        endereco: dados.endereco || "",
        cpf: dados.cpf || currentData?.cpf || "",
        rg: dados.rg || currentData?.rg || "",
        dataNascimento: dados.dataNascimento || currentData?.dataNascimento || "2000-01-01",
        foto: dados.foto || currentData?.foto || "",
        responsavel: dados.responsavel || currentData?.responsavel || ""
      };

      const isMenor = (() => {
        if (!updatedData.dataNascimento || updatedData.dataNascimento === "2000-01-01") return false;
        try {
          const nasc = new Date(updatedData.dataNascimento);
          const idadeDifMs = Date.now() - nasc.getTime();
          const idadeDate = new Date(idadeDifMs);
          const idade = Math.abs(idadeDate.getUTCFullYear() - 1970);
          return idade < 18;
        } catch {
          return false;
        }
      })();

      let completude = 0;
      if (updatedData.cpf && updatedData.cpf.trim() !== "" && updatedData.cpf !== "(Não cadastrado)") completude += 15;
      if (updatedData.rg && updatedData.rg.trim() !== "") completude += 15;
      if (updatedData.dataNascimento && updatedData.dataNascimento.trim() !== "" && updatedData.dataNascimento !== "2000-01-01") completude += 15;
      const phone = updatedData.celular || updatedData.telefone;
      if (phone && phone.trim() !== "" && phone !== "(Não cadastrado)") completude += 15;
      if (updatedData.endereco && updatedData.endereco.trim() !== "") completude += 15;
      if (updatedData.foto && updatedData.foto.trim() !== "") completude += 10;
      
      if (isMenor) {
        if (updatedData.responsavel && updatedData.responsavel.trim() !== "") completude += 15;
      } else {
        completude += 15;
      }

      let novoStatus = currentData?.status || "PENDENTE";
      if ((novoStatus === "PENDENTE" || novoStatus === "Inativo") && completude >= 100) {
        novoStatus = "ATIVO";
        alert("Parabéns! Ficha cadastral COMPLETADA com sucesso. Seu status foi promovido para ATIVO!");
      }

      // Procurar se documento existe antes de atualizar
      const studentSnap = await getDoc(studentRef);
      if (studentSnap.exists()) {
        const isUserAdminOrInstructor = userProfile?.role === "ADMIN" || userProfile?.role === "INSTRUTOR" || user?.email === "deciopadovanijr@gmail.com";
        if (isUserAdminOrInstructor) {
          await updateDoc(studentRef, {
            nome: dados.nome,
            celular: dados.celular || "",
            telefone: dados.celular || "",
            endereco: dados.endereco || "",
            cpf: dados.cpf || "",
            rg: dados.rg || "",
            dataNascimento: dados.dataNascimento || "2000-01-01",
            foto: dados.foto || "",
            responsavel: dados.responsavel || "",
            status: novoStatus
          });
        } else {
          // ALUNO: Só pode atualizar os campos cadastrais permitidos para evitar violação de regras e por segurança
          await updateDoc(studentRef, {
            celular: dados.celular || "",
            telefone: dados.celular || "",
            endereco: dados.endereco || "",
            cpf: dados.cpf || "",
            rg: dados.rg || "",
            foto: dados.foto || "",
            responsavel: dados.responsavel || ""
          });
        }
      } else {
        // Se o documento na coleção 'alunos' não existia, criamos agora de forma consistente
        const todayString = new Date().toISOString().split("T")[0];
        const newAluno: Aluno = {
          id: targetAlunoId,
          userId: user.uid,
          nome: dados.nome,
          email: user.email || "",
          cpf: dados.cpf || "",
          rg: dados.rg || "",
          dataNascimento: dados.dataNascimento || "2000-01-01",
          telefone: dados.celular || "",
          whatsapp: dados.celular || "",
          endereco: dados.endereco || "",
          responsavel: dados.responsavel || "",
          foto: dados.foto || "",
          dataMatricula: todayString,
          graduacaoAtual: "Preparatória - Branca",
          dataUltimaGraduacao: todayString,
          status: novoStatus,
          turmaId: "turma_1",
          modalidade: "Não definida",
          observacoes: "Ficha criada via preenchimento de perfil.",
          statusFinanceiro: "PENDENTE",
          
          graduacao: "Preparatória - Branca",
          celular: dados.celular || "",
          planoTipo: "2x_semana",
          mensalidade: 160,
          descontoFamiliaTipo: "nenhum",
          descontoFamiliaValor: 0
        };
        await setDoc(studentRef, newAluno);
        
        // Linkar na conta de users também
        await updateDoc(userRef, { alunoId: targetAlunoId });
      }

      alert("Cadastro atualizado com sucesso no Firestore!");
    } catch (e: any) {
      console.error("Erro ao atualizar cadastro:", e);
      alert("Falha ao atualizar dados de cadastro: " + e.message);
    }
  };

  // 2. DELETE Student (Admin action mapped to logical INATIVO status in Firestore)
  const handleDeleteAluno = async (id: string) => {
    try {
      // Alterar status para INATIVO no documento do aluno no Firestore
      await updateDoc(doc(db, "alunos", id), {
        status: "INATIVO"
      });

      alert("Ficha do aluno inativada com sucesso! Todo o histórico de cobranças, presenças, exames e graduações foi preservado intacto.");
    } catch (err: any) {
      console.error("handleDeleteAluno (inativação lógica) failed:", err);
      try {
        handleFirestoreError(err, OperationType.UPDATE, `alunos/${id}`);
      } catch (e: any) {
        alert("Erro ao inativar aluno do Firestore: " + e.message);
      }
    }
  };

  const handleExcluirAluno = handleDeleteAluno;

  // 2.7. CRUD INTEGRADO PARA INSTRUTORES REAIS (FASE 4 - PARTE 1)
  const handleSaveInstrutor = async (instData: Omit<Instrutor, "id"> & { id?: string }) => {
    try {
      const id = instData.id || `inst_${Date.now()}`;
      const finalInst: Instrutor = {
        ...instData,
        id,
        ativo: instData.ativo !== undefined ? instData.ativo : true
      };
      await setDoc(doc(db, "instrutores", id), finalInst);
    } catch (err: any) {
      console.error("handleSaveInstrutor failed:", err);
      alert("Erro ao gravar instrutor: " + err.message);
    }
  };

  const handleDeleteInstrutor = async (id: string) => {
    if (!confirm("Tem certeza que deseja remover este instrutor?")) return;
    try {
      // Desvincular de turmas ativas primeiro
      const classesToUpdate = turmas.filter(t => t.instrutorId === id);
      for (const t of classesToUpdate) {
        await updateDoc(doc(db, "turmas", t.id), {
          instrutorId: "",
          instrutorNome: ""
        });
      }
      await deleteDoc(doc(db, "instrutores", id));
      alert("Instrutor e seus vínculos em turmas foram removidos com sucesso!");
    } catch (err: any) {
      console.error("handleDeleteInstrutor failed:", err);
      alert("Erro ao remover instrutor: " + err.message);
    }
  };

  const handleUpdateTurmaInstrutor = async (turmaId: string, instrutorId: string, instrutorNome: string) => {
    try {
      await updateDoc(doc(db, "turmas", turmaId), {
        instrutorId,
        instrutorNome
      });
      alert("Vínculo de instrutor da turma atualizado com sucesso!");
    } catch (err: any) {
      console.error("handleUpdateTurmaInstrutor failed:", err);
      alert("Erro ao vincular instrutor à turma: " + err.message);
    }
  };

  // 2.5. SYNCHRONIZE Users as Alunos (Promoting all authenticated student logins to academic roster)
  const handleSyncUsersAsAlunosDirect = async () => {
    setIsSyncingUsers(true);
    try {
      const usersRef = collection(db, "users");
      const querySnapshot = await getDocs(usersRef);
      
      const allUsers: any[] = [];
      querySnapshot.forEach((docSnap) => {
        allUsers.push({ id: docSnap.id, ...docSnap.data() });
      });

      // CARREGAR ALUNOS DO FIRESTORE EM TEMPO REAL PARA PROTEÇÃO EXTRA CONTRA DUPLICADOS E INATIVADOS
      const dbAlunosSnap = await getDocs(collection(db, "alunos"));
      const dbAlunosList = dbAlunosSnap.docs.map(d => ({ id: d.id, ...d.data() } as Aluno));

      let addedCount = 0;
      const todayString = getDataHojeSaoPaulo();

      for (const u of allUsers) {
        // Exclude admin role or principal administrator Decio
        const isAdmin = (u?.role || "").toUpperCase() === "ADMIN" || (u?.email || "").toLowerCase() === "deciopadovanijr@gmail.com";
        if (isAdmin) continue;

        // Check if user is already an Aluno (even if logical/inactivated, checking real DB list)
        const isAlreadyAluno = dbAlunosList.some(
          (a) => a?.userId === u?.id || (a?.email && (a.email || "").toLowerCase() === (u?.email || "").toLowerCase()) || a?.id === `stu_${u?.id}`
        ) || !!u?.alunoId;

        if (!isAlreadyAluno) {
          const studentId = `stu_${u.id}`;
          const defaultTurmaId = turmas.length > 0 ? turmas[0].id : "turma_1";

          const newAluno: Aluno = {
            id: studentId,
            userId: u.id,
            nome: u.nome || u.email?.split("@")[0] || "Aluno Sincronizado",
            email: u.email || "",
            cpf: u.cpf || "",
            rg: u.rg || "",
            dataNascimento: u.dataNascimento || "2000-01-01",
            telefone: u.telefone || u.celular || "",
            whatsapp: u.whatsapp || u.celular || "",
            endereco: u.endereco || "",
            responsavel: u.responsavel || "",
            foto: u.foto || "",
            dataMatricula: todayString,
            graduacaoAtual: "Preparatória - Branca",
            dataUltimaGraduacao: todayString,
            status: "PENDENTE", // Sincronizados iniciam como PENDENTE para auditoria operacional
            turmaId: u.turmaId || defaultTurmaId,
            modalidade: "Não definida", // Inicialmente não definida
            observacoes: "Usuário sincronizado do sistema de autenticação como PENDENTE.",
            statusFinanceiro: "PENDENTE",
            
            // Compatibility fields
            graduacao: "Preparatória - Branca",
            celular: u.telefone || u.celular || "",
            planoTipo: "2x_semana",
            mensalidade: 160,
            descontoFamiliaTipo: "nenhum",
            descontoFamiliaValor: 0
          };

          // 1. Create Aluno record
          await setDoc(doc(db, "alunos", studentId), newAluno);

          // 2. Link userId to student (Update user document)
          await updateDoc(doc(db, "users", u.id), {
            alunoId: studentId
          });

          // 3. Create initial payment record respecting competence and fixed due date (never today + 30d)
          const { competencia: compSync, dataVencimento: vencSync } =
            calcularCompetenciaEVencimentoMatricula(newAluno, config.diaVencimentoPadrao || 5);
          if (!buscarMensalidadeDuplicada(pagamentos, studentId, compSync)) {
            const paymentId = `pay_${Date.now()}_${u.id.substring(0, 4)}`;
            const newPayment = prepararMensalidadeParaSalvar({
              id: paymentId,
              alunoId: studentId,
              alunoNome: newAluno.nome,
              valor: 160,
              desconto: 0,
              valorFinal: 160,
              valorPrevisto: 160,
              referencia: compSync,
              competencia: compSync,
              dataVencimento: vencSync,
              vencimento: vencSync,
              status: "PENDENTE"
            });

            await setDoc(doc(db, "mensalidades", paymentId), newPayment);
          }

          addedCount++;
        }
      }

      alert(`Sincronização blindada concluída! ${addedCount} novos usuários foram matriculados como alunos pendentes.`);
    } catch (err: any) {
      console.error("Sincronização de usuários falhou:", err);
      alert("Erro ao sincronizar usuários: " + err.message);
    } finally {
      setIsSyncingUsers(false);
    }
  };

  // 2.7. Registrar / Editar Exame de Faixa (Persistência real na coleção exames do Firestore)
  const handleSaveExame = async (exameDataObj: Omit<Exame, "id" | "alunoId" | "alunoNome"> & { modalidade?: string }, aluno: Aluno) => {
    try {
      const newExId = "ex_" + Date.now();
      const chosenMod = exameDataObj.modalidade || exameModalidade || "Kung Fu";
      const novoExame: Exame & { modalidade?: string } = {
        id: newExId,
        alunoId: aluno.id,
        alunoNome: aluno.nome,
        modalidade: chosenMod,
        ...exameDataObj
      };
      
      // Persiste na coleção "exames"
      await setDoc(doc(db, "exames", newExId), novoExame);
      
      // Se aprovado, atualiza também a faixa graduação atual do aluno na coleção "alunos" E "aluno_modalidades"
      if (exameDataObj.resultado === "Aprovado" || exameDataObj.resultado === "APROVADO") {
        // Encontra os detalhes oficiais da graduação promovida
        const gradeDetails = getSubModalityGradeAndFaixa(chosenMod, exameDataObj.graduacaoPretendida);

        // Atualiza a coleção aluno_modalidades
        const alModId = `am_${aluno.id}_${chosenMod.replace(/\s+/g, "")}`;
        await setDoc(doc(db, "aluno_modalidades", alModId), {
          id: alModId,
          alunoId: aluno.id,
          modalidade: chosenMod,
          graduacaoAtual: gradeDetails.graduacao,
          faixaAtual: gradeDetails.faixa,
          ordemGraduacao: gradeDetails.ordem,
          dataUltimaGraduacao: exameDataObj.dataExame,
          ativo: true
        });

        // Também atualiza o documento do aluno principal (para compatibilidade retrô sem quebrar telas existentes)
        await updateDoc(doc(db, "alunos", aluno.id), {
          graduacao: `${gradeDetails.graduacao} - ${gradeDetails.faixa}`,
          graduacaoAtual: `${gradeDetails.graduacao} - ${gradeDetails.faixa}`,
          dataUltimaGraduacao: exameDataObj.dataExame
        });

        // E cria registro em graduacoes para compor histórico reativo de sashes
        const newGradId = "grad_" + Date.now();
        await setDoc(doc(db, "graduacoes", newGradId), {
          id: newGradId,
          alunoId: aluno.id,
          alunoNome: aluno.nome,
          modalidade: chosenMod,
          graduacaoAnterior: aluno.graduacao || "Preparatória - Branca",
          graduacaoNova: `${gradeDetails.graduacao} - ${gradeDetails.faixa}`,
          dataGraduacao: exameDataObj.dataExame,
          avaliador: exameDataObj.avaliador,
          resultado: "Aprovado"
        });
      }
      
      alert(`Exame de faixa gravado com sucesso no Firestore para ${aluno.nome}!`);
    } catch (e: any) {
      console.error("Falha ao registrar exame de faixa no Firestore:", e);
      alert("Erro ao registrar exame: " + e.message);
    }
  };

  // 3. UPDATE Financial Status (Admin selector mapped to Firestore)
  const handleUpdateStatusFinanceiro = async (id: string, novoStatus: "Em Dia" | "Atrasado" | "Pendente") => {
    try {
      await updateDoc(doc(db, "alunos", id), { statusFinanceiro: novoStatus });

      // Match only unpaid & non-exempt invoice (preserving already-paid records and original due dates)
      const studentInvoice = [...pagamentos]
        .filter(p => p.alunoId === id && !isMensalidadePaga(p) && !isMensalidadeIsenta(p))
        .sort((a, b) => obterDataVencimento(a).localeCompare(obterDataVencimento(b)))[0];

      if (studentInvoice) {
        if (novoStatus === "Em Dia") {
          const baixada = prepararBaixaPagamento(studentInvoice, {
            dataPagamento: getDataHojeSaoPaulo(),
            valorPago: obterValorPrevisto(studentInvoice),
            formaPagamento: studentInvoice.formaPagamento || "PIX"
          });
          await setDoc(doc(db, "mensalidades", studentInvoice.id), baixada);
        } else {
          await updateDoc(doc(db, "mensalidades", studentInvoice.id), {
            status: novoStatus === "Atrasado" ? "VENCIDO" : "PENDENTE",
            situacaoDetalhada: novoStatus === "Atrasado" ? "Vencida" : "Pendente"
          });
        }
      }
    } catch (err) {
      console.error("handleUpdateStatusFinanceiro failed:", err);
      try {
        handleFirestoreError(err, OperationType.UPDATE, `alunos/${id}`);
      } catch (e: any) {
        alert("Erro ao atualizar financeiro no Firestore: " + e.message);
      }
    }
  };

  // 4. RECORD attendance rolls (Instructor sheet mapped to Firestore)
  const handleAddPresenca = async (record: Presenca) => {
    try {
      const targetId = record.id && !record.id.startsWith("temp") ? record.id : `pres_${Date.now()}`;
      const newRecord = { ...record, id: targetId };
      await setDoc(doc(db, "presencas", targetId), newRecord);
    } catch (err) {
      console.error("handleAddPresenca failed:", err);
      try {
        handleFirestoreError(err, OperationType.WRITE, "presencas");
      } catch (e: any) {
        alert("Erro ao registrar presença no Firestore: " + e.message);
      }
    }
  };

  // 4.1. CHAMADA INTELIGENTE (Transação atômica no Firestore com prevenção estrita de duplicidade)
  const handleRegistrarPresencaAula = async ({
    aluno,
    turma,
    data,
    status,
    observacao = "",
  }: RegistrarPresencaAulaPayload): Promise<{ alreadyExists?: boolean; message?: string }> => {
    if (effectiveRole === "ALUNO") {
      throw new Error("Acesso negado: Usuários do perfil Aluno não podem registrar chamada.");
    }

    const modalidadeLimpa = extrairModalidadeLimpa(turma);
    const horarioAula = turma.horario || "15:00 - 16:00";

    const existenteMemoria = buscarPresencaNaAula(aluno.id, data, turma, presencas);
    if (existenteMemoria && !isPresencaPendente(existenteMemoria.status)) {
      return {
        alreadyExists: true,
        message: `O aluno ${aluno.nome} já possui presença registrada (${existenteMemoria.status}) nesta aula.`,
      };
    }

    const now = new Date();
    const nowIso = now.toISOString();
    const dataHoraFormatada = now.toLocaleString("pt-BR");
    const responsavelNome = userProfile?.nome || user?.email || "Instrutor";
    const responsavelUid = user?.uid || "";
    const responsavelRole = activeRole || userProfile?.role || "INSTRUTOR";

    // Se existir check-in pendente do aluno para a mesma aula, atualiza o mesmo documento atomicamente
    if (existenteMemoria && isPresencaPendente(existenteMemoria.status)) {
      const presRef = doc(db, "presencas", existenteMemoria.id);
      let jaResolvida = false;

      await runTransaction(db, async (transaction) => {
        const snap = await transaction.get(presRef);
        if (!snap.exists()) {
          throw new Error("Solicitação de presença não encontrada no Firestore.");
        }
        const current = snap.data() as Presenca;
        if (!isPresencaPendente(current.status)) {
          jaResolvida = true;
          return;
        }

        const novoStatus = status === "Presente" ? "APPROVED" : status;
        const histItem: HistoricoCorrecaoPresenca = {
          id: `hist_${Date.now()}_${Math.random().toString(36).substring(2, 6)}`,
          timestamp: nowIso,
          dataHoraFormatada,
          corrigidoPorUid: responsavelUid,
          corrigidoPorNome: responsavelNome,
          corrigidoPorRole: responsavelRole,
          alunoId: current.alunoId,
          alunoNome: current.alunoNome || aluno.nome,
          matricula: aluno.matricula || "",
          dataAnterior: current.data,
          dataNova: current.data,
          horarioAnterior: current.horario || "",
          horarioNovo: current.horario || horarioAula,
          turmaIdAnterior: current.turmaId || "",
          turmaIdNova: current.turmaId || turma.id,
          modalidadeAnterior: current.modalidade || "",
          modalidadeNova: current.modalidade || modalidadeLimpa,
          observacao:
            status === "Presente"
              ? "Check-in do aluno aprovado na Chamada de Presença."
              : `Check-in atualizado para "${status}" na Chamada de Presença.`,
          acao: status === "Presente" ? "APROVACAO_DIRETA" : "CORRECAO",
        };
        const histPrev = Array.isArray(current.historicoCorrecoes) ? current.historicoCorrecoes : [];

        const updatePayload: any = {
          status: novoStatus,
          confirmadoPor: responsavelNome,
          dataOriginal: current.dataOriginal || current.data,
          horarioOriginal: current.horarioOriginal || current.horario || horarioAula,
          turmaIdOriginal: current.turmaIdOriginal || current.turmaId || turma.id,
          modalidadeOriginal: current.modalidadeOriginal || current.modalidade || modalidadeLimpa,
          ultimaModificacaoEm: nowIso,
          ultimaModificacaoPor: responsavelNome,
          historicoCorrecoes: [...histPrev, histItem],
        };

        if (status === "Presente") {
          updatePayload.aprovadoEm = nowIso;
        }

        transaction.update(presRef, updatePayload);
      });

      if (jaResolvida) {
        return {
          alreadyExists: true,
          message: `O registro de ${aluno.nome} nesta aula já foi processado anteriormente.`,
        };
      }
      return { alreadyExists: false };
    }

    // Novo registro atômico com chave determinística por (data, aluno, turma)
    const targetId = `p_inst_${data}_${aluno.id}_${turma.id}`;
    const targetRef = doc(db, "presencas", targetId);
    let alreadyExistsInTx = false;

    await runTransaction(db, async (transaction) => {
      const snap = await transaction.get(targetRef);
      if (snap.exists()) {
        alreadyExistsInTx = true;
        return;
      }

      const novoRegistro: Presenca = {
        id: targetId,
        alunoId: aluno.id,
        alunoNome: aluno.nome,
        turmaId: turma.id,
        modalidade: modalidadeLimpa,
        data,
        horario: horarioAula,
        status,
        observacao,
        solicitadoPorAluno: false,
        confirmadoPor: responsavelNome,
        createdAt: nowIso,
        aprovadoEm: status === "Presente" ? nowIso : undefined,
        dataOriginal: data,
        horarioOriginal: horarioAula,
        turmaIdOriginal: turma.id,
        modalidadeOriginal: modalidadeLimpa,
        ultimaModificacaoEm: nowIso,
        ultimaModificacaoPor: responsavelNome,
        historicoCorrecoes: [],
      };

      const cleanPayload = Object.fromEntries(
        Object.entries(novoRegistro).filter(([, v]) => v !== undefined)
      );

      transaction.set(targetRef, cleanPayload);
    });

    if (alreadyExistsInTx) {
      return {
        alreadyExists: true,
        message: `Já existe registro gravado no banco para ${aluno.nome} nesta aula.`,
      };
    }

    return { alreadyExists: false };
  };

  // 4.2. CHAMADA RÁPIDA EM LOTE (Grava todas as marcações de uma só vez usando writeBatch)
  const handleSalvarChamadaEmLote = async ({
    turma,
    data,
    marcacoes,
  }: ChamadaRapidaBatchPayload): Promise<{
    salvos: number;
    atualizados: number;
    ignorados: number;
  }> => {
    if (effectiveRole === "ALUNO") {
      throw new Error("Acesso negado: Usuários do perfil Aluno não podem registrar chamada em lote.");
    }
    if (!marcacoes || marcacoes.length === 0) {
      return { salvos: 0, atualizados: 0, ignorados: 0 };
    }

    const modalidadeLimpa = extrairModalidadeLimpa(turma);
    const horarioAula = turma.horario || "15:00 - 16:00";
    const now = new Date();
    const nowIso = now.toISOString();
    const dataHoraFormatada = now.toLocaleString("pt-BR");
    const responsavelNome = userProfile?.nome || user?.email || "Instrutor";
    const responsavelUid = user?.uid || "";
    const responsavelRole = activeRole || userProfile?.role || "INSTRUTOR";

    let salvos = 0;
    let atualizados = 0;
    let ignorados = 0;

    type OpItem =
      | { kind: "set"; ref: ReturnType<typeof doc>; payload: Record<string, any> }
      | { kind: "update"; ref: ReturnType<typeof doc>; payload: Record<string, any> };

    const ops: OpItem[] = [];

    for (const { aluno, status } of marcacoes) {
      const existente = buscarPresencaNaAula(aluno.id, data, turma, presencas);

      if (existente && !isPresencaPendente(existente.status)) {
        ignorados += 1;
        continue;
      }

      if (existente && isPresencaPendente(existente.status)) {
        const novoStatus = status === "Presente" ? "APPROVED" : status;
        const histItem: HistoricoCorrecaoPresenca = {
          id: `hist_${Date.now()}_${Math.random().toString(36).substring(2, 6)}`,
          timestamp: nowIso,
          dataHoraFormatada,
          corrigidoPorUid: responsavelUid,
          corrigidoPorNome: responsavelNome,
          corrigidoPorRole: responsavelRole,
          alunoId: existente.alunoId,
          alunoNome: existente.alunoNome || aluno.nome,
          matricula: aluno.matricula || "",
          dataAnterior: existente.data,
          dataNova: existente.data,
          horarioAnterior: existente.horario || "",
          horarioNovo: existente.horario || horarioAula,
          turmaIdAnterior: existente.turmaId || "",
          turmaIdNova: existente.turmaId || turma.id,
          modalidadeAnterior: existente.modalidade || "",
          modalidadeNova: existente.modalidade || modalidadeLimpa,
          observacao:
            status === "Presente"
              ? "Check-in do aluno aprovado na Chamada Rápida em lote."
              : `Check-in atualizado para "${status}" na Chamada Rápida em lote.`,
          acao: status === "Presente" ? "APROVACAO_DIRETA" : "CORRECAO",
        };
        const histPrev = Array.isArray(existente.historicoCorrecoes)
          ? existente.historicoCorrecoes
          : [];

        const updatePayload: Record<string, any> = {
          status: novoStatus,
          confirmadoPor: responsavelNome,
          dataOriginal: existente.dataOriginal || existente.data,
          horarioOriginal: existente.horarioOriginal || existente.horario || horarioAula,
          turmaIdOriginal: existente.turmaIdOriginal || existente.turmaId || turma.id,
          modalidadeOriginal: existente.modalidadeOriginal || existente.modalidade || modalidadeLimpa,
          ultimaModificacaoEm: nowIso,
          ultimaModificacaoPor: responsavelNome,
          historicoCorrecoes: [...histPrev, histItem],
        };

        if (status === "Presente") {
          updatePayload.aprovadoEm = nowIso;
        }

        ops.push({
          kind: "update",
          ref: doc(db, "presencas", existente.id),
          payload: updatePayload,
        });
        atualizados += 1;
        continue;
      }

      const safeData = (data || "").replace(/[^a-zA-Z0-9_\-]/g, "");
      const safeAlunoId = (aluno.id || "").replace(/[^a-zA-Z0-9_\-]/g, "");
      const safeTurmaId = (turma.id || "").replace(/[^a-zA-Z0-9_\-]/g, "");
      const targetId = `p_inst_${safeData}_${safeAlunoId}_${safeTurmaId}`.slice(0, 128);

      const novoRegistro: Presenca = {
        id: targetId,
        alunoId: aluno.id,
        alunoNome: aluno.nome,
        turmaId: turma.id,
        modalidade: modalidadeLimpa,
        data,
        horario: horarioAula,
        status,
        observacao: "",
        solicitadoPorAluno: false,
        confirmadoPor: responsavelNome,
        createdAt: nowIso,
        aprovadoEm: status === "Presente" ? nowIso : undefined,
        dataOriginal: data,
        horarioOriginal: horarioAula,
        turmaIdOriginal: turma.id,
        modalidadeOriginal: modalidadeLimpa,
        ultimaModificacaoEm: nowIso,
        ultimaModificacaoPor: responsavelNome,
        historicoCorrecoes: [],
      };

      const cleanPayload = Object.fromEntries(
        Object.entries(novoRegistro).filter(([, v]) => v !== undefined)
      );

      ops.push({
        kind: "set",
        ref: doc(db, "presencas", targetId),
        payload: cleanPayload,
      });
      salvos += 1;
    }

    const CHUNK_SIZE = 400;
    for (let i = 0; i < ops.length; i += CHUNK_SIZE) {
      const batch = writeBatch(db);
      const slice = ops.slice(i, i + CHUNK_SIZE);
      for (const op of slice) {
        if (op.kind === "set") {
          batch.set(op.ref, op.payload);
        } else {
          batch.update(op.ref, op.payload);
        }
      }
      await batch.commit();
    }

    return { salvos, atualizados, ignorados };
  };

  // 5. EVALUATE belt promotion (Instructor scoring board mapped to Firestore)
  const handleUpdateGraduacao = async (
    gradId: string,
    notaTec: number,
    notaPhil: number,
    status: "A provado" | "Aprovado" | "Pendente"
  ) => {
    try {
      const targetGrad = graduacoes.find(g => g.id === gradId);
      if (!targetGrad) return;

      const normalizedStatus = status === "A provado" ? "Aprovado" : status;

      await updateDoc(doc(db, "graduacoes", gradId), {
        notaTecnica: notaTec,
        notaFilosofica: notaPhil,
        status: normalizedStatus
      });

      if (normalizedStatus === "Aprovado") {
        await updateDoc(doc(db, "alunos", targetGrad.alunoId), {
          graduacao: targetGrad.sashNovo,
          graduacaoAtual: targetGrad.sashNovo,
          dataUltimaGraduacao: new Date().toISOString().split("T")[0]
        });
      }
    } catch (err) {
      console.error("handleUpdateGraduacao failed:", err);
      try {
        handleFirestoreError(err, OperationType.UPDATE, `graduacoes/${gradId}`);
      } catch (e: any) {
        alert("Erro ao atualizar graduação no Firestore: " + e.message);
      }
    }
  };

  // 6. UPDATE GLOBAL CONFIGURATIONS (Requirement 7 mapped to Firestore)
  const handleUpdateConfig = async (newCfg: GlobalConfigs) => {
    try {
      await setDoc(doc(db, "configuracoes", "global_config"), newCfg);
    } catch (err) {
      console.error("handleUpdateConfig failed:", err);
      try {
        handleFirestoreError(err, OperationType.WRITE, "configuracoes/global_config");
      } catch (e: any) {
        alert("Erro ao salvar configurações no Firestore: " + e.message);
      }
    }
  };

  // --- MÓDULOS OPERACIONAIS (FASE 4) COMPLETOS ---
  const handleSaveMensalidade = async (m: Pagamento) => {
    try {
      const registroAnterior = m.id ? pagamentos.find(p => p.id === m.id) : undefined;
      const compAlvo = normalizarCompetencia(m.competencia || m.referencia || (registroAnterior ? obterCompetencia(registroAnterior) : ""));

      if (!registroAnterior) {
        const duplicada = buscarMensalidadeDuplicada(pagamentos, m.alunoId, compAlvo);
        if (duplicada) {
          alert(`Já existe uma mensalidade registrada para ${m.alunoNome || "este aluno"} na competência ${compAlvo}. Edite o registro existente em vez de duplicar.`);
          return;
        }
      }

      const id = m.id || `mensalidade_${Date.now()}`;
      const finalM = prepararMensalidadeParaSalvar({ ...m, id }, registroAnterior);
      await setDoc(doc(db, "mensalidades", id), finalM);
    } catch (err: any) {
      console.error("handleSaveMensalidade failed:", err);
      alert("Erro ao salvar mensalidade: " + err.message);
    }
  };

  const handleDarBaixaMensalidadeFicha = async (
    pagamento: Pagamento,
    dados: {
      dataPagamento: string;
      valorPago: number;
      formaPagamento: string;
      observacoes?: string;
      pixReferencia?: string;
      pixComprovante?: string;
    }
  ) => {
    const registroAnterior = pagamentos.find(p => p.id === pagamento.id) || pagamento;
    if (isMensalidadePaga(registroAnterior) || isMensalidadeIsenta(registroAnterior)) {
      throw new Error("Esta mensalidade já está quitada ou isenta.");
    }
    const pixRef = String(dados.pixReferencia || "").trim();
    if (pixRef) {
      const dupPix = buscarPixReferenciaDuplicada(pagamentos, pixRef, registroAnterior.id);
      if (dupPix) {
        throw new Error(
          `Esta referência/comprovante Pix (${pixRef}) já foi utilizada na mensalidade de ${dupPix.alunoNome || "outro aluno"} (${obterCompetencia(dupPix)}).`
        );
      }
    }
    const responsavel = userProfile?.nome || user?.email || "Administrador";
    const baixada = prepararBaixaPagamento(registroAnterior, {
      ...dados,
      ...(pixRef
        ? {
            pixReferencia: pixRef,
            pixConciliadoEm: new Date().toISOString(),
            pixConciliadoPor: responsavel,
          }
        : {}),
    });
    const id = baixada.id || `mensalidade_${Date.now()}`;
    const finalM = prepararMensalidadeParaSalvar({ ...baixada, id }, registroAnterior);
    await setDoc(doc(db, "mensalidades", id), finalM);
  };

  const handleMudarTurmaAluno = async (alunoId: string, novaTurmaId: string) => {
    if (effectiveRole === UserRole.ALUNO) {
      throw new Error("Apenas Admin ou Instrutor podem alterar a turma do aluno.");
    }
    const alunoAtual = alunos.find(a => a.id === alunoId);
    const novaTurma = turmas.find(t => t.id === novaTurmaId);
    if (!alunoAtual || !novaTurma) {
      throw new Error("Aluno ou turma não encontrados.");
    }
    const modalidadeLimpa = extrairModalidadeLimpa(novaTurma);
    const modalidadesAtuais = Array.isArray(alunoAtual.modalidades) ? [...alunoAtual.modalidades] : [];
    if (modalidadeLimpa && modalidadesAtuais.length > 0 && !modalidadesAtuais.includes(modalidadeLimpa)) {
      modalidadesAtuais.push(modalidadeLimpa);
    }
    await updateDoc(doc(db, "alunos", alunoId), {
      turmaId: novaTurmaId,
      ...(modalidadeLimpa ? { modalidade: modalidadeLimpa } : {}),
      ...(modalidadesAtuais.length > 0 ? { modalidades: modalidadesAtuais } : {}),
    });
  };

  const handleEnviarMensagemAluno = async (
    alunoId: string,
    payload: {
      titulo: string;
      mensagem: string;
      canal: "AVISO_PORTAL" | "WHATSAPP";
      tipo?: "LEMBRETE_VENCIMENTO" | "COBRANCA_VENCIDA" | "AVISO_GERAL";
      mensalidadeId?: string;
      competencia?: string;
    }
  ) => {
    if (effectiveRole === UserRole.ALUNO) {
      throw new Error("Apenas Admin ou Instrutor podem enviar mensagens ou avisos.");
    }
    const alunoAtual = alunos.find(a => a.id === alunoId);
    if (!alunoAtual) {
      throw new Error("Ficha do aluno não encontrada.");
    }
    const novaMensagem: MensagemAluno = {
      id: `msg_${Date.now()}`,
      titulo: payload.titulo,
      mensagem: payload.mensagem,
      canal: payload.canal,
      enviadoEm: new Date().toISOString(),
      enviadoPor: userProfile?.nome || user?.email || "Administrador",
      ...(payload.tipo ? { tipo: payload.tipo } : {}),
      ...(payload.mensalidadeId ? { mensalidadeId: payload.mensalidadeId } : {}),
      ...(payload.competencia ? { competencia: payload.competencia } : {}),
    };
    const historicoAnterior = Array.isArray(alunoAtual.mensagensEnviadas) ? alunoAtual.mensagensEnviadas : [];
    const atualizado = [novaMensagem, ...historicoAnterior].slice(0, 50);
    await updateDoc(doc(db, "alunos", alunoId), {
      mensagensEnviadas: atualizado,
    });
  };

  const handleGerarLembretes3Dias = async (
    items: Array<{ pagamento: Pagamento; aluno?: Aluno }>
  ): Promise<number> => {
    if (effectiveRole !== UserRole.ADMIN) {
      throw new Error("Apenas o Administrador pode gerar lembretes de vencimento.");
    }
    const nowIso = new Date().toISOString();
    const responsavel = userProfile?.nome || user?.email || "Administrador";
    const chavePix = obterChavePixAcademia(config);

    const validos = items.filter(({ pagamento, aluno }) => {
      const atual = pagamentos.find((p) => p.id === pagamento.id) || pagamento;
      if (isMensalidadePaga(atual) || isMensalidadeIsenta(atual)) return false;
      const alunoAtual = aluno || alunos.find((a) => a.id === atual.alunoId);
      return !jaPossuiLembrete3Dias(atual, alunoAtual);
    });

    if (validos.length === 0) return 0;

    let gerados = 0;
    const CHUNK = 180;
    for (let i = 0; i < validos.length; i += CHUNK) {
      const slice = validos.slice(i, i + CHUNK);
      const batch = writeBatch(db);
      const mensagensPorAluno = new Map<string, MensagemAluno[]>();

      for (let idx = 0; idx < slice.length; idx++) {
        const { pagamento, aluno } = slice[idx];
        const atual = pagamentos.find((p) => p.id === pagamento.id) || pagamento;
        const alunoAtual = aluno || alunos.find((a) => a.id === atual.alunoId);
        const comp = obterCompetencia(atual) || "-";
        const vencBr = formatarDataBR(obterDataVencimento(atual));
        const valorBr = obterValorPrevisto(atual).toFixed(2).replace(".", ",");

        batch.update(doc(db, "mensalidades", atual.id), {
          lembrete3DiasEnviadoEm: nowIso,
          lembrete3DiasPor: responsavel,
        });

        if (alunoAtual) {
          const novaMsg: MensagemAluno = {
            id: `msg_lemb_${Date.now()}_${i + idx}`,
            titulo: `Lembrete: Mensalidade ${comp} vence em ${vencBr}`,
            mensagem: `Sua mensalidade da competência ${comp} no valor de R$ ${valorBr} vence em ${vencBr}. Chave/Copia e Cola Pix: ${chavePix}`,
            canal: "AVISO_PORTAL",
            tipo: "LEMBRETE_VENCIMENTO",
            mensalidadeId: atual.id,
            competencia: comp,
            enviadoEm: nowIso,
            enviadoPor: responsavel,
          };
          const prev = mensagensPorAluno.get(alunoAtual.id) || (Array.isArray(alunoAtual.mensagensEnviadas) ? [...alunoAtual.mensagensEnviadas] : []);
          mensagensPorAluno.set(alunoAtual.id, [novaMsg, ...prev].slice(0, 50));
        }

        gerados++;
      }

      mensagensPorAluno.forEach((msgs, alunoId) => {
        batch.update(doc(db, "alunos", alunoId), {
          mensagensEnviadas: msgs,
        });
      });

      await batch.commit();
    }

    return gerados;
  };

  const handleRegistrarCobrancaWhatsApp = async (
    pagamento: Pagamento,
    textoMensagem: string,
    aluno?: Aluno
  ) => {
    if (effectiveRole !== UserRole.ADMIN) {
      throw new Error("Apenas o Administrador pode registrar cobranças.");
    }
    const nowIso = new Date().toISOString();
    const responsavel = userProfile?.nome || user?.email || "Administrador";
    const comp = obterCompetencia(pagamento) || "-";

    await updateDoc(doc(db, "mensalidades", pagamento.id), {
      cobrancaEnviadaEm: nowIso,
      cobrancaEnviadaPor: responsavel,
      cobrancaCanal: "WHATSAPP",
    });

    const alunoAtual = aluno || alunos.find((a) => a.id === pagamento.alunoId);
    if (alunoAtual) {
      const novaMensagem: MensagemAluno = {
        id: `msg_cob_${Date.now()}`,
        titulo: `Cobrança de Mensalidade Vencida - ${comp}`,
        mensagem: textoMensagem,
        canal: "WHATSAPP",
        tipo: "COBRANCA_VENCIDA",
        mensalidadeId: pagamento.id,
        competencia: comp,
        enviadoEm: nowIso,
        enviadoPor: responsavel,
      };
      const historicoAnterior = Array.isArray(alunoAtual.mensagensEnviadas) ? alunoAtual.mensagensEnviadas : [];
      await updateDoc(doc(db, "alunos", alunoAtual.id), {
        mensagensEnviadas: [novaMensagem, ...historicoAnterior].slice(0, 50),
      });
    }
  };

  const handleConciliarPix = async (payload: ConciliarPixPayload) => {
    if (effectiveRole !== UserRole.ADMIN) {
      throw new Error("Apenas o Administrador pode conciliar pagamentos Pix.");
    }
    const compNorm = normalizarCompetencia(payload.competencia);
    if (!compNorm || !/^\d{2}\/\d{4}$/.test(compNorm)) {
      throw new Error("Competência inválida. Use o formato MM/AAAA (ex: 07/2026).");
    }
    const dataIso = normalizarDataIso(payload.dataPagamento);
    if (!dataIso) {
      throw new Error("Data do pagamento Pix inválida.");
    }
    const pixRef = String(payload.pixReferencia || "").trim();
    if (!pixRef) {
      throw new Error("Informe a referência ou comprovante do Pix para conciliar.");
    }

    const dupComp = buscarMensalidadeDuplicada(
      pagamentos,
      payload.alunoId,
      compNorm,
      payload.pagamento?.id
    );
    if (dupComp && isMensalidadePaga(dupComp)) {
      throw new Error(
        `A mensalidade ${compNorm} de ${dupComp.alunoNome || "este aluno"} já foi quitada anteriormente. Conciliação bloqueada para evitar duplicidade.`
      );
    }

    const targetPag = payload.pagamento || dupComp;
    if (targetPag && (isMensalidadePaga(targetPag) || isMensalidadeIsenta(targetPag))) {
      throw new Error("Esta mensalidade já está quitada ou isenta.");
    }

    const dupPix = buscarPixReferenciaDuplicada(pagamentos, pixRef, targetPag?.id);
    if (dupPix) {
      throw new Error(
        `Esta referência/comprovante Pix (${pixRef}) já foi conciliada na mensalidade de ${dupPix.alunoNome || "outro aluno"} (${obterCompetencia(dupPix)}).`
      );
    }

    const nowIso = new Date().toISOString();
    const responsavel = userProfile?.nome || user?.email || "Administrador";
    const pixComp = String(payload.pixComprovante || "").trim();
    const obsLimpa = String(payload.observacoes || "").trim();

    if (targetPag) {
      const baixada = prepararBaixaPagamento(targetPag, {
        dataPagamento: dataIso,
        valorPago: payload.valorPago,
        formaPagamento: "PIX",
        observacoes: obsLimpa || targetPag.observacoes,
        pixReferencia: pixRef,
        ...(pixComp ? { pixComprovante: pixComp } : {}),
        pixConciliadoEm: nowIso,
        pixConciliadoPor: responsavel,
      });
      const finalM = prepararMensalidadeParaSalvar({ ...baixada, id: targetPag.id }, targetPag);
      await setDoc(doc(db, "mensalidades", targetPag.id), finalM);
      return;
    }

    const aluno = alunos.find((a) => a.id === payload.alunoId);
    const vencFixo = calcularVencimentoPorCompetencia(
      compNorm,
      aluno?.diaVencimento || config.diaVencimentoPadrao || 5
    );
    const id = `mensalidade_pix_${payload.alunoId}_${compNorm.replace("/", "_")}`;
    const novoRegistro: Pagamento = {
      id,
      alunoId: payload.alunoId,
      alunoNome: aluno?.nome || "Aluno",
      referencia: compNorm,
      competencia: compNorm,
      vencimento: vencFixo,
      dataVencimento: vencFixo,
      valor: payload.valorPago,
      valorFinal: payload.valorPago,
      valorPrevisto: payload.valorPago,
      valorPago: payload.valorPago,
      status: "PAGO",
      dataPagamento: dataIso,
      formaPagamento: "PIX",
      pixReferencia: pixRef,
      ...(pixComp ? { pixComprovante: pixComp } : {}),
      pixConciliadoEm: nowIso,
      pixConciliadoPor: responsavel,
      ...(obsLimpa ? { observacoes: obsLimpa } : {}),
    };
    const finalM = prepararMensalidadeParaSalvar(novoRegistro);
    await setDoc(doc(db, "mensalidades", id), finalM);
  };

  const handleDeleteMensalidade = async (id: string) => {
    try {
      await deleteDoc(doc(db, "mensalidades", id));
    } catch (err: any) {
      console.error("handleDeleteMensalidade failed:", err);
      alert("Erro ao excluir mensalidade: " + err.message);
    }
  };

  const handleGenerateMensalidadesLote = async (competencia: string, vencimento: string, valorPadrao: number) => {
    try {
      const compNorm = normalizarCompetencia(competencia);
      const vencNorm = normalizarDataIso(vencimento);
      if (!compNorm || !/^\d{2}\/\d{4}$/.test(compNorm)) {
        alert("Competência inválida. Informe no formato MM/AAAA (ex: 01/2027).");
        return;
      }
      if (!vencNorm) {
        alert("Data de vencimento inválida.");
        return;
      }

      const alunosAtivos = alunos.filter(a => {
        const s = (a.status || "").toUpperCase().trim();
        const fin = (a.statusFinanceiro || "").toUpperCase().trim();
        return (s === "ATIVO" || s === "" || a.status === "Ativo") && fin !== "ISENTO";
      });

      if (alunosAtivos.length === 0) {
        alert("Nenhum aluno ativo não-isento encontrado para gerar mensalidades.");
        return;
      }

      // Consulta ao vivo no Firestore + estado local para garantir prevenção absoluta contra duplicidades
      const dbMensSnap = await getDocs(collection(db, "mensalidades"));
      const dbMensList = dbMensSnap.docs.map(d => ({ id: d.id, ...d.data() } as Pagamento));
      const todasMensalidades = [...pagamentos];
      for (const item of dbMensList) {
        if (!todasMensalidades.some(p => p.id === item.id)) {
          todasMensalidades.push(item);
        }
      }

      let count = 0;
      let skipped = 0;
      const geradosNestaExecucao = new Set<string>();

      for (const al of alunosAtivos) {
        if (geradosNestaExecucao.has(al.id)) {
          skipped++;
          continue;
        }
        const exists = buscarMensalidadeDuplicada(todasMensalidades, al.id, compNorm);
        if (exists) {
          skipped++;
          continue;
        }

        const brutoBase = al.mensalidade !== undefined && al.mensalidade > 0 ? al.mensalidade : valorPadrao;
        const { bruto, desconto, liquido } = calcularValorLiquidoAluno(
          brutoBase,
          al.descontoFamiliaTipo || "nenhum",
          al.descontoFamiliaValor || 0
        );

        const id = `mensalidade_bulk_${al.id}_${compNorm.replace("/", "_")}`;
        const newM = prepararMensalidadeParaSalvar({
          id,
          alunoId: al.id,
          alunoNome: al.nome,
          referencia: compNorm,
          competencia: compNorm,
          vencimento: vencNorm,
          dataVencimento: vencNorm,
          valor: bruto,
          desconto,
          valorFinal: liquido,
          valorPrevisto: liquido,
          status: "PENDENTE",
          observacoes: "Gerada em lote."
        });

        await setDoc(doc(db, "mensalidades", id), newM);
        geradosNestaExecucao.add(al.id);
        count++;
      }
      alert(
        `${count} mensalidades foram geradas para a competência ${compNorm} (vencimento fixo ${vencNorm.split("-").reverse().join("/")}).` +
        (skipped > 0 ? ` ${skipped} aluno(s) já possuíam cobrança equivalente e foram ignorados.` : "")
      );
    } catch (err: any) {
      console.error("handleGenerateMensalidadesLote failed:", err);
      alert("Erro ao gerar mensalidades em lote: " + err.message);
    }
  };

  const handleSaveProduto = async (p: Produto) => {
    try {
      const id = p.id || `produto_${Date.now()}`;
      const finalP = { ...p, id, valor: p.valorVenda };
      await setDoc(doc(db, "produtos", id), finalP);
    } catch (err: any) {
      console.error("handleSaveProduto failed:", err);
      alert("Erro ao salvar produto: " + err.message);
    }
  };

  const handleDeleteProduto = async (id: string) => {
    try {
      await deleteDoc(doc(db, "produtos", id));
    } catch (err: any) {
      console.error("handleDeleteProduto failed:", err);
      alert("Erro ao excluir produto: " + err.message);
    }
  };

  const handleSaveVenda = async (v: Venda) => {
    try {
      const id = v.id || `venda_${Date.now()}`;
      await setDoc(doc(db, "vendas", id), v);

      const pr = produtos.find(p => p.id === v.produtoId);
      if (pr) {
        const newEstoque = Math.max(0, pr.estoque - v.quantidade);
        await updateDoc(doc(db, "produtos", v.produtoId), { estoque: newEstoque });
      }
    } catch (err: any) {
      console.error("handleSaveVenda failed:", err);
      alert("Erro ao registrar venda: " + err.message);
    }
  };

  const handleSaveFamilia = async (f: Familia) => {
    try {
      const id = f.id || `familia_${Date.now()}`;
      await setDoc(doc(db, "familias", id), { ...f, id });
    } catch (err: any) {
      console.error("handleSaveFamilia failed:", err);
      alert("Erro ao salvar família: " + err.message);
    }
  };

  const handleDeleteFamilia = async (id: string) => {
    try {
      await deleteDoc(doc(db, "familias", id));
    } catch (err: any) {
      console.error("handleDeleteFamilia failed:", err);
      alert("Erro ao remover família: " + err.message);
    }
  };

  // 7. STUDENT PRESENCE REQUEST VIA APP (Requirement 3 mapped to Firestore)
  const handleSolicitarPresenca = async (
    turmaId: string,
    data: string,
    opcoes?: {
      modalidade?: string;
      horario?: string;
      tipoPagamento?: string;
      observacao?: string;
      alunoId?: string;
      alunoNome?: string;
    }
  ) => {
    try {
      const activeStudent = defaultStudent || (userProfile?.alunoId 
        ? alunos.find(a => a.id === userProfile.alunoId) 
        : (userProfile?.email ? alunos.find(a => a.email?.toLowerCase() === userProfile.email?.toLowerCase()) : (alunos[0] || null)));

      const finalAlunoId = opcoes?.alunoId || activeStudent?.id;
      const finalAlunoNome = opcoes?.alunoNome || activeStudent?.nome || "Aluno";

      if (!finalAlunoId) {
        alert("Matrícula de aluno não encontrada no sistema de registro.");
        return;
      }

      const isInactive = ((activeStudent?.status || "").toUpperCase().trim() === "INATIVO");
      if (isInactive) {
        alert("Acesso suspenso: Alunos inativos não podem solicitar presença ou realizar novos check-ins.");
        return;
      }

      const todasTurmas = turmas && turmas.length > 0 ? turmas : INITIAL_TURMAS;
      const targetTurma = todasTurmas.find(t => t.id === turmaId);
      const now = new Date();
      const horaSolicitacao = now.toLocaleTimeString("pt-BR", { hour: "2-digit", minute: "2-digit" });
      const modalidadeTreino = opcoes?.modalidade || (targetTurma ? extrairModalidadeLimpa(targetTurma) : "Kung Fu");
      const horarioTreino = opcoes?.horario || targetTurma?.horario || "15:00 - 16:00";

      let observacaoTreino = opcoes?.observacao || "";
      if (opcoes?.tipoPagamento) {
        if (opcoes.tipoPagamento === "TOTALPASS") {
          observacaoTreino = observacaoTreino ? `[TotalPass] ${observacaoTreino}` : "Check-in via TotalPass";
        } else if (opcoes.tipoPagamento === "AVULSO") {
          observacaoTreino = observacaoTreino ? `[Aula Avulsa] ${observacaoTreino}` : "Aula Avulsa";
        } else if (opcoes.tipoPagamento === "GYMPASS") {
          observacaoTreino = observacaoTreino ? `[Gympass/Wellhub] ${observacaoTreino}` : "Check-in via Gympass / Wellhub";
        }
      }

      const newPresenca: Presenca = {
        id: `pres_req_${Date.now()}_${Math.random().toString(36).substr(2, 4)}`,
        turmaId: turmaId || targetTurma?.id || "turma_1",
        alunoId: finalAlunoId,
        alunoNome: finalAlunoNome,
        data,
        status: "PENDING",
        solicitadoPorAluno: true,
        modalidade: modalidadeTreino,
        horario: horarioTreino,
        confirmadoPor: "",
        createdAt: now.toISOString(),
        horaSolicitacao,
        dataOriginal: data,
        horarioOriginal: horarioTreino,
        turmaIdOriginal: turmaId || targetTurma?.id || "turma_1",
        modalidadeOriginal: modalidadeTreino,
        historicoCorrecoes: [],
        ...(observacaoTreino ? { observacao: observacaoTreino } : {})
      };

      await setDoc(doc(db, "presencas", newPresenca.id), newPresenca);
    } catch (err) {
      console.error("handleSolicitarPresenca failed:", err);
      try {
        handleFirestoreError(err, OperationType.WRITE, "presencas");
      } catch (e: any) {
        alert("Erro ao solicitar presença no Firestore: " + e.message);
      }
      throw err;
    }
  };

  const handleSolicitarPresencaComAula = async (dados: {
    turmaId: string;
    data: string;
    modalidade: string;
    horario: string;
    tipoAcesso: TipoAcessoCheckin;
    observacao?: string;
  }) => {
    await handleSolicitarPresenca(dados.turmaId, dados.data, {
      modalidade: dados.modalidade,
      horario: dados.horario,
      tipoPagamento: dados.tipoAcesso,
      observacao: dados.observacao
    });
    setStudentStatusMsg(`✓ Check-in de hoje (${dados.modalidade} às ${dados.horario}) enviado! Aguardando homologação do Professor.`);
    setTimeout(() => setStudentStatusMsg(""), 6000);
  };

  // 8. APPROVE OR REJECT CHECKINS (Requirement 3 mapped to Firestore)
  const handleDecideCheckin = async (presId: string, status: "APPROVED" | "REJECTED") => {
    if (effectiveRole === "ALUNO") {
      alert("Acesso negado: Alunos não possuem autorização para homologar presenças.");
      return;
    }
    try {
      const now = new Date();
      const nowIso = now.toISOString();
      const approverName = userProfile?.nome || user?.email || "Administrador";
      const presRef = doc(db, "presencas", presId);

      await runTransaction(db, async (transaction) => {
        const snap = await transaction.get(presRef);
        if (!snap.exists()) {
          throw new Error("Registro de presença não encontrado no banco de dados.");
        }
        const current = snap.data() as Presenca;
        const dataOriginal = current.dataOriginal || current.data;
        const horarioOriginal = current.horarioOriginal || current.horario || "";
        const turmaIdOriginal = current.turmaIdOriginal || current.turmaId || "";
        const modalidadeOriginal = current.modalidadeOriginal || current.modalidade || "";

        const approverUid = user?.uid || "";
        const approverRole = activeRole || userProfile?.role || "ADMIN";
        const dataHoraFormatada = now.toLocaleString("pt-BR");

        // Obter aluno correspondente para dados cadastrais
        const alunoRel = alunos.find(a => a.id === current.alunoId);
        const alunoNome = current.alunoNome || alunoRel?.nome || "Aluno";
        const matricula = alunoRel?.matricula || "";

        const payload: any = {
          status,
          confirmadoPor: approverName,
          dataOriginal,
          horarioOriginal,
          turmaIdOriginal,
          modalidadeOriginal,
          ultimaModificacaoEm: nowIso,
          ultimaModificacaoPor: approverName
        };

        if (status === "APPROVED") {
          payload.aprovadoEm = nowIso;

          // Registro de histórico de aprovação direta sem correção fictícia dos dados
          const historicoItem: HistoricoCorrecaoPresenca = {
            id: `hist_${Date.now()}_${Math.random().toString(36).substring(2, 6)}`,
            timestamp: nowIso,
            dataHoraFormatada,
            corrigidoPorUid: approverUid,
            corrigidoPorNome: approverName,
            corrigidoPorRole: approverRole,
            alunoId: current.alunoId,
            alunoNome,
            matricula,
            dataAnterior: current.data,
            dataNova: current.data,
            horarioAnterior: current.horario || "",
            horarioNovo: current.horario || "",
            turmaIdAnterior: current.turmaId || "",
            turmaIdNova: current.turmaId || "",
            modalidadeAnterior: current.modalidade || "",
            modalidadeNova: current.modalidade || "",
            observacao: "Presença homologada e aprovada diretamente pelo professor.",
            acao: "APROVACAO_DIRETA"
          };

          const historicoAnterior = Array.isArray(current.historicoCorrecoes) ? current.historicoCorrecoes : [];
          payload.historicoCorrecoes = [...historicoAnterior, historicoItem];
        }

        transaction.update(presRef, payload);
      });
    } catch (err: any) {
      console.error("handleDecideCheckin failed:", err);
      try {
        handleFirestoreError(err, OperationType.UPDATE, `presencas/${presId}`);
      } catch (e: any) {
        alert("Erro ao processar presença no Firestore: " + e.message);
      }
      throw err;
    }
  };

  // 8.0 APPROVE OR REJECT CHECKINS IN BATCH (writeBatch)
  const handleDecideCheckinBatch = async (
    ids: string[],
    status: "APPROVED" | "REJECTED"
  ): Promise<number> => {
    if (effectiveRole === "ALUNO") {
      throw new Error("Acesso negado: Alunos não possuem autorização para homologar presenças.");
    }
    const uniqueIds = Array.from(new Set(ids)).filter(Boolean);
    if (uniqueIds.length === 0) return 0;

    try {
      const now = new Date();
      const nowIso = now.toISOString();
      const approverName = userProfile?.nome || user?.email || "Administrador";
      const approverUid = user?.uid || "";
      const approverRole = activeRole || userProfile?.role || "ADMIN";
      const dataHoraFormatada = now.toLocaleString("pt-BR");

      const CHUNK_SIZE = 400;
      let processedCount = 0;

      for (let i = 0; i < uniqueIds.length; i += CHUNK_SIZE) {
        const batch = writeBatch(db);
        const slice = uniqueIds.slice(i, i + CHUNK_SIZE);
        let hasOps = false;

        for (const presId of slice) {
          const current = presencas.find((p) => p.id === presId);
          if (!current || !isPresencaPendente(current.status)) continue;

          const alunoRel = alunos.find((a) => a.id === current.alunoId);
          const alunoNome = current.alunoNome || alunoRel?.nome || "Aluno";
          const matricula = alunoRel?.matricula || "";

          const payload: Record<string, any> = {
            status,
            confirmadoPor: approverName,
            dataOriginal: current.dataOriginal || current.data,
            horarioOriginal: current.horarioOriginal || current.horario || "",
            turmaIdOriginal: current.turmaIdOriginal || current.turmaId || "",
            modalidadeOriginal: current.modalidadeOriginal || current.modalidade || "",
            ultimaModificacaoEm: nowIso,
            ultimaModificacaoPor: approverName,
          };

          if (status === "APPROVED") {
            payload.aprovadoEm = nowIso;
            const historicoItem: HistoricoCorrecaoPresenca = {
              id: `hist_${Date.now()}_${Math.random().toString(36).substring(2, 6)}`,
              timestamp: nowIso,
              dataHoraFormatada,
              corrigidoPorUid: approverUid,
              corrigidoPorNome: approverName,
              corrigidoPorRole: approverRole,
              alunoId: current.alunoId,
              alunoNome,
              matricula,
              dataAnterior: current.data,
              dataNova: current.data,
              horarioAnterior: current.horario || "",
              horarioNovo: current.horario || "",
              turmaIdAnterior: current.turmaId || "",
              turmaIdNova: current.turmaId || "",
              modalidadeAnterior: current.modalidade || "",
              modalidadeNova: current.modalidade || "",
              observacao: "Presença homologada e aprovada em lote pelo professor/administrador.",
              acao: "APROVACAO_DIRETA",
            };
            const historicoAnterior = Array.isArray(current.historicoCorrecoes)
              ? current.historicoCorrecoes
              : [];
            payload.historicoCorrecoes = [...historicoAnterior, historicoItem];
          }

          batch.update(doc(db, "presencas", presId), payload);
          hasOps = true;
          processedCount += 1;
        }

        if (hasOps) {
          await batch.commit();
        }
      }

      return processedCount;
    } catch (err: any) {
      console.error("handleDecideCheckinBatch failed:", err);
      try {
        handleFirestoreError(err, OperationType.UPDATE, "presencas/batch");
      } catch (e: any) {
        alert("Erro ao processar lote de presenças no Firestore: " + e.message);
      }
      throw err;
    }
  };

  // 8.1 UPDATE / CORRIGIR PRESENÇA (Operação Atômica com Histórico e Rastreabilidade Completa)
  const handleUpdatePresenca = async (
    presId: string, 
    updates: Partial<Presenca>, 
    isAutoApprove: boolean = false
  ) => {
    if (effectiveRole === "ALUNO") {
      throw new Error("Acesso negado: Usuários do perfil Aluno não possuem permissão para alterar ou homologar presenças.");
    }

    const presRef = doc(db, "presencas", presId);
    const now = new Date();
    const nowIso = now.toISOString();
    const dataHoraFormatada = now.toLocaleString("pt-BR");
    const responsavelNome = userProfile?.nome || user?.email || "Administrador";
    const responsavelUid = user?.uid || "";
    const responsavelRole = activeRole || userProfile?.role || "ADMIN";

    await runTransaction(db, async (transaction) => {
      const snap = await transaction.get(presRef);
      if (!snap.exists()) {
        throw new Error(`Registro de presença (${presId}) não encontrado no banco de dados.`);
      }

      const current = snap.data() as Presenca;

      // Preservação do Histórico Original (imutável)
      const dataOriginal = current.dataOriginal || current.data;
      const horarioOriginal = current.horarioOriginal || current.horario || "";
      const turmaIdOriginal = current.turmaIdOriginal || current.turmaId || "";
      const modalidadeOriginal = current.modalidadeOriginal || current.modalidade || "";

      // Obter dados do aluno correspondente
      const alunoRel = alunos.find(a => a.id === current.alunoId);
      const alunoNome = current.alunoNome || alunoRel?.nome || "Aluno";
      const matricula = alunoRel?.matricula || "";

      // Valores atualizados
      const novaData = updates.data !== undefined ? updates.data : current.data;
      const novoHorario = updates.horario !== undefined ? updates.horario : (current.horario || "");
      const novaTurmaId = updates.turmaId !== undefined ? updates.turmaId : (current.turmaId || "");
      const novaModalidade = updates.modalidade !== undefined ? updates.modalidade : (current.modalidade || "");
      const novaObs = updates.observacao !== undefined ? updates.observacao : (current.observacao || "");

      // Criar registro de auditoria no histórico
      const historicoItem: HistoricoCorrecaoPresenca = {
        id: `hist_${Date.now()}_${Math.random().toString(36).substring(2, 6)}`,
        timestamp: nowIso,
        dataHoraFormatada,
        corrigidoPorUid: responsavelUid,
        corrigidoPorNome: responsavelNome,
        corrigidoPorRole: responsavelRole,
        alunoId: current.alunoId,
        alunoNome,
        matricula,
        dataAnterior: current.data,
        dataNova: novaData,
        horarioAnterior: current.horario || "",
        horarioNovo: novoHorario,
        turmaIdAnterior: current.turmaId || "",
        turmaIdNova: novaTurmaId,
        modalidadeAnterior: current.modalidade || "",
        modalidadeNova: novaModalidade,
        observacao: novaObs,
        acao: (isAutoApprove || updates.status === "APPROVED") ? "CORRECAO_E_APROVACAO" : "CORRECAO"
      };

      const historicoAnterior = Array.isArray(current.historicoCorrecoes) ? current.historicoCorrecoes : [];
      const historicoAtualizado = [...historicoAnterior, historicoItem];

      // Payload atômico a ser persistido
      const payload: any = {
        ...updates,
        data: novaData,
        horario: novoHorario,
        turmaId: novaTurmaId,
        modalidade: novaModalidade,
        observacao: novaObs,
        dataOriginal,
        horarioOriginal,
        turmaIdOriginal,
        modalidadeOriginal,
        historicoCorrecoes: historicoAtualizado,
        ultimaModificacaoEm: nowIso,
        ultimaModificacaoPor: responsavelNome
      };

      if (isAutoApprove || updates.status === "APPROVED") {
        payload.status = "APPROVED";
        payload.confirmadoPor = responsavelNome;
        payload.aprovadoEm = nowIso;
      }

      transaction.update(presRef, payload);
    });
  };

  // Reload standard original values to clean/re-seed Firestore collections
  const handleResetSimulator = async () => {
    if (confirm("Deseja redefinir as coleções do Firestore para os dados originais da Garra de Águia PG? (Isso irá re-cadastrar todos as informações padrão)")) {
      setDbLoading(true);
      try {
        await setDoc(doc(db, "configuracoes", "global_config"), INITIAL_CONFIG);
        for (const item of INITIAL_TURMAS) {
          await setDoc(doc(db, "turmas", item.id), item);
        }
        for (const item of INITIAL_ALUNOS) {
          await setDoc(doc(db, "alunos", item.id), item);
        }
        for (const item of INITIAL_PRESENCAS) {
          await setDoc(doc(db, "presencas", item.id), item);
        }
        for (const item of INITIAL_GRADUACOES) {
          await setDoc(doc(db, "graduacoes", item.id), item);
        }
        for (const item of INITIAL_PAGAMENTOS) {
          await setDoc(doc(db, "mensalidades", item.id), item);
        }
        alert("Firestore redefinido e sincronizado com os dados originais com sucesso!");
      } catch (err: any) {
        console.error("Redefinition failed:", err);
        alert("Erro ao redefinir Firestore: " + err.message);
      } finally {
        setDbLoading(false);
      }
    }
  };

  // Escopo estrito de dados por papel (Admin vê tudo; Instrutor vê só suas turmas de hoje e alunos delas; Aluno vê só os próprios dados)
  const turmasDoInstrutor = useMemo(() => {
    return obterTurmasDoInstrutor({
      turmas,
      instrutores,
      userProfile,
      userEmail: user?.email,
      isAdminPreview: isAdmin && effectiveRole === UserRole.INSTRUTOR,
    });
  }, [turmas, instrutores, userProfile, user?.email, isAdmin, effectiveRole]);

  const turmasDeHojeDoInstrutor = useMemo(
    () => obterTurmasDeHoje(turmasDoInstrutor),
    [turmasDoInstrutor]
  );

  const alunosDasTurmasDoInstrutor = useMemo(
    () => obterAlunosDasTurmas(alunos, turmasDoInstrutor),
    [alunos, turmasDoInstrutor]
  );

  const alunosExibidosNaAba = effectiveRole === UserRole.INSTRUTOR ? alunosDasTurmasDoInstrutor : alunos;

  const alunosFiltradosEOrdenados = useMemo(() => {
    const filtrados = alunosExibidosNaAba
      .filter((a: Aluno) => (a?.nome || "").toLowerCase().includes((searchTerm || "").toLowerCase()))
      .filter((a: Aluno) => {
        const norm = (a.status || "").toUpperCase().trim();
        if (filterStatus === "ATIVOS") return norm === "ATIVO" || norm === "" || !a.status;
        if (filterStatus === "INATIVOS") return norm === "INATIVO";
        if (filterStatus === "PENDENTES") return norm === "PENDENTE";
        return true;
      });
    return ordenarPorNomeAluno<Aluno>(filtrados, (a: Aluno) => a.nome, ordemAlunos);
  }, [alunosExibidosNaAba, searchTerm, filterStatus, ordemAlunos]);

  const presencasDoInstrutor = useMemo(
    () => obterPresencasDasTurmas(presencas, turmasDoInstrutor, alunosDasTurmasDoInstrutor),
    [presencas, turmasDoInstrutor, alunosDasTurmasDoInstrutor]
  );

  const alunoAutenticadoResumo = useMemo(() => {
    if (!userProfile) return undefined;
    if (userProfile.alunoId) {
      const byId = alunos.find((a) => a.id === userProfile.alunoId);
      if (byId) return byId;
    }
    if (userProfile.uid) {
      const byUid = alunos.find((a) => a.userId === userProfile.uid || a.id === `stu_${userProfile.uid}`);
      if (byUid) return byUid;
    }
    if (userProfile.email) {
      const emailLower = userProfile.email.trim().toLowerCase();
      const byEmail = alunos.find((a) => a.email && a.email.trim().toLowerCase() === emailLower);
      if (byEmail) return byEmail;
    }
    return undefined;
  }, [alunos, userProfile]);

  const mensalidadesVisiveis = useMemo(() => {
    if (effectiveRole === UserRole.INSTRUTOR) return [];
    if (effectiveRole === UserRole.ALUNO) {
      const alvoIds = new Set<string>(
        [alunoAutenticadoResumo?.id, userProfile?.alunoId, userProfile?.uid ? `stu_${userProfile.uid}` : ""]
          .filter(Boolean) as string[]
      );
      return pagamentos.filter((p) => alvoIds.has(p.alunoId));
    }
    return pagamentos;
  }, [effectiveRole, pagamentos, alunoAutenticadoResumo?.id, userProfile?.alunoId, userProfile?.uid]);

  const alunosVisiveisBusca = useMemo(() => {
    if (effectiveRole === UserRole.INSTRUTOR) return alunosDasTurmasDoInstrutor;
    if (effectiveRole === UserRole.ALUNO) return alunoAutenticadoResumo ? [alunoAutenticadoResumo] : [];
    return alunos;
  }, [effectiveRole, alunosDasTurmasDoInstrutor, alunoAutenticadoResumo, alunos]);

  const turmasVisiveisBusca = useMemo(() => {
    if (effectiveRole === UserRole.INSTRUTOR) return turmasDeHojeDoInstrutor;
    if (effectiveRole === UserRole.ALUNO) {
      const tId = alunoAutenticadoResumo?.turmaId;
      return tId ? turmas.filter((t) => t.id === tId) : [];
    }
    return turmas;
  }, [effectiveRole, turmasDeHojeDoInstrutor, alunoAutenticadoResumo?.turmaId, turmas]);

  const resultadoBuscaGlobal = useMemo(
    () =>
      filtrarBuscaGlobal({
        termo: globalSearchQuery,
        role: effectiveRole,
        alunos: alunosVisiveisBusca,
        turmas: turmasVisiveisBusca,
        pagamentos: mensalidadesVisiveis,
      }),
    [globalSearchQuery, effectiveRole, alunosVisiveisBusca, turmasVisiveisBusca, mensalidadesVisiveis]
  );

  // Standard loading screens with premium traditional design
  if (authLoading || dbLoading) {
    return (
      <div className="min-h-screen bg-black flex flex-col items-center justify-center font-sans">
        <div className="space-y-6 text-center animate-pulse">
          <EagleClawLogo className="h-28 w-28 mx-auto object-contain" />
          <div className="space-y-2">
            <h2 className="text-amber-400 font-sans text-sm font-black tracking-widest uppercase">Garra de Águia PG</h2>
            <p className="text-zinc-500 font-mono text-[9px] uppercase tracking-widest font-bold">Iniciando Sintonização com a Academia...</p>
          </div>
          {/* Circular spinner */}
          <div className="mx-auto h-5 w-5 border-2 border-red-700 border-t-amber-400 rounded-full animate-spin"></div>
        </div>
      </div>
    );
  }

  // Standard error boundary dashboard
  if (authError || dbError) {
    return (
      <div className="min-h-screen bg-black flex flex-col items-center justify-center p-6 text-center font-sans">
        <div className="max-w-md w-full border border-red-950 bg-red-950/10 p-6 rounded-2xl space-y-4">
          <EagleClawLogo className="h-16 w-16 mx-auto object-contain opacity-75" />
          <p className="text-red-500 font-extrabold uppercase tracking-wider text-xs">Erro de Sincronização Marcial</p>
          <p className="text-xs text-zinc-400 leading-relaxed">
            {authError || dbError || "Verifique sua conexão ou credenciais de acesso."}
          </p>
          <button
            onClick={authError ? retryAuth : () => setRetryDbCount(c => c + 1)}
            className="flex items-center gap-2 mx-auto bg-red-800 hover:bg-red-750 text-white text-[10px] px-4 py-2.5 rounded-xl font-black uppercase tracking-wider transition-all"
          >
            <RefreshCw className="w-3.5 h-3.5" />
            Recarregar Conexão
          </button>
        </div>
      </div>
    );
  }

  // Login Screen
  if (!user || !userProfile) {
    return (
      <div className="min-h-screen bg-black font-sans text-neutral-150 flex flex-col justify-between selection:bg-amber-500 selection:text-black">
        {/* Golden top aesthetic accent bar */}
        <div className="h-1 bg-gradient-to-r from-red-900 via-amber-500 to-red-900 shadow-[0_2px_10px_rgba(245,158,11,0.2)]"></div>
        
        <main className="flex-grow flex items-center justify-center p-4 relative overflow-hidden">
          {/* Smoke/glow background elements */}
          <div className="absolute top-1/4 left-1/2 -translate-x-1/2 -translate-y-1/2 w-80 h-80 bg-red-950/20 rounded-full filter blur-[100px] pointer-events-none"></div>
          
          <div className="w-full max-w-[370px] border border-zinc-900 bg-zinc-950/80 backdrop-blur-md rounded-3xl p-6.5 space-y-6 relative z-10 shadow-3xl">
            
            {/* Logo, Slogan and Welcome */}
            <div className="text-center space-y-3">
              <EagleClawLogo className="h-28 w-28 mx-auto object-contain" />
              
              <div className="space-y-1.5">
                <h1 className="text-xl font-black tracking-[0.18em] text-amber-500 font-sans leading-none">
                  GARRA DE ÁGUIA
                </h1>
                <p className="text-[10px] text-zinc-500 font-mono tracking-[0.25em] font-black uppercase leading-tight">
                  PRAIA GRANDE
                </p>
                <div className="flex justify-center gap-1 text-[8px] text-red-500 font-black tracking-widest uppercase mt-1">
                  <span>DISCIPLINA</span>
                  <span>•</span>
                  <span>RESPEITO</span>
                  <span>•</span>
                  <span>FOCO</span>
                  <span>•</span>
                  <span>SUPERAÇÃO</span>
                </div>
              </div>
            </div>

            {/* Auth selector pills */}
            <div className="grid grid-cols-2 p-1 bg-neutral-900/80 border border-zinc-900 rounded-xl">
              <button
                type="button"
                onClick={() => {
                  setAuthMode("login");
                  setAuthError(null);
                }}
                className={`py-2 text-[10px] uppercase tracking-wider font-mono font-black rounded-lg transition-all ${
                  authMode === "login" 
                    ? "bg-red-700 text-white shadow-lg" 
                    : "text-zinc-500 hover:text-zinc-300"
                }`}
              >
                ENTRAR
              </button>
              <button
                type="button"
                onClick={() => {
                  setAuthMode("register");
                  setAuthError(null);
                }}
                className={`py-2 text-[10px] uppercase tracking-wider font-mono font-black rounded-lg transition-all ${
                  authMode === "register" 
                    ? "bg-red-700 text-white shadow-lg" 
                    : "text-zinc-500 hover:text-zinc-300"
                }`}
              >
                CADASTRO
              </button>
            </div>

            {/* Error alerts */}
            {authError && (
              <div className="bg-red-950/30 border border-red-900/60 p-3 rounded-xl text-[10px] text-red-400 font-mono leading-normal flex gap-2 items-start">
                <span className="text-red-500 font-black">⚠️</span>
                <span>{authError}</span>
              </div>
            )}

            {/* Entry Form */}
            <form onSubmit={handleAuthSubmit} className="space-y-4">
              {authMode === "register" && (
                <div className="space-y-1 text-left">
                  <label className="text-[9px] uppercase tracking-wider font-mono font-bold text-zinc-400 flex items-center gap-1">
                    <User className="w-3 h-3 text-red-500" /> NOME COMPLETO
                  </label>
                  <input
                    type="text"
                    required
                    placeholder="Seu nome oficial de aluno/instrutor"
                    value={authNome}
                    onChange={(e) => setAuthNome(e.target.value)}
                    className="w-full bg-zinc-950 border border-zinc-900 focus:border-red-700 p-3 text-xs rounded-xl focus:outline-none transition-all text-white placeholder-zinc-600 font-sans"
                  />
                </div>
              )}

              {authMode !== "forgot" ? (
                <>
                  <div className="space-y-1 text-left">
                    <label className="text-[9px] uppercase tracking-wider font-mono font-bold text-zinc-400 flex items-center gap-1">
                      <span>✉</span> ENDEREÇO DE E-MAIL
                    </label>
                    <input
                      type="email"
                      required
                      placeholder="e-mail de cadastro"
                      value={authEmail}
                      onChange={(e) => setAuthEmail(e.target.value)}
                      className="w-full bg-zinc-950 border border-zinc-900 focus:border-red-700 p-3 text-xs rounded-xl focus:outline-none transition-all text-white placeholder-zinc-600 font-sans"
                    />
                  </div>

                  <div className="space-y-1 text-left relative">
                    <label className="text-[9px] uppercase tracking-wider font-mono font-bold text-zinc-400 flex items-center gap-1">
                      <Lock className="w-3 h-3 text-red-500" /> SENHA MARCIAL
                    </label>
                    <div className="relative">
                      <input
                        type={showPassword ? "text" : "password"}
                        required
                        placeholder="mínimo 6 caracteres"
                        value={authPassword}
                        onChange={(e) => setAuthPassword(e.target.value)}
                        className="w-full bg-zinc-950 border border-zinc-900 focus:border-red-700 p-3 pr-10 text-xs rounded-xl focus:outline-none transition-all text-white placeholder-zinc-600 font-sans"
                      />
                      <button
                        type="button"
                        onClick={() => setShowPassword(!showPassword)}
                        className="absolute right-3 top-1/2 -translate-y-1/2 text-zinc-500 hover:text-zinc-300"
                      >
                        {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                      </button>
                    </div>
                  </div>
                </>
              ) : (
                <div className="space-y-2 text-left animate-fadeIn">
                  <h3 className="text-[11px] text-amber-500 font-bold uppercase tracking-wider">REDEFINIR SENHA MARCIAL</h3>
                  <p className="text-[10px] text-zinc-400 leading-relaxed font-sans">Identifique o seu e-mail de acesso para enviarmos as instruções de redefinição.</p>
                  <div className="space-y-1">
                    <label className="text-[9px] uppercase tracking-wider font-mono font-bold text-zinc-400">DIGITE O SEU E-MAIL:</label>
                    <input
                      type="email"
                      required
                      placeholder="Escreva o e-mail aqui"
                      value={authEmail}
                      onChange={(e) => setAuthEmail(e.target.value)}
                      className="w-full bg-zinc-950 border border-zinc-900 focus:border-red-700 p-3 text-xs rounded-xl focus:outline-none transition-all text-white placeholder-zinc-600 font-sans"
                    />
                  </div>
                </div>
              )}

              {/* Submit trigger button */}
              <button
                type="submit"
                disabled={submittingAuth}
                className="w-full bg-red-700 hover:bg-red-650 disabled:bg-zinc-800 text-white font-black uppercase tracking-widest text-xs py-3.5 rounded-xl transition-all shadow-lg active:scale-[0.98] flex items-center justify-center gap-2"
              >
                {submittingAuth ? (
                  <>
                    <RefreshCw className="w-3.5 h-3.5 animate-spin text-amber-500" />
                    Buscando Registro...
                  </>
                ) : authMode === "login" ? (
                  <>
                    ENTRAR <ArrowRight className="w-3.5 h-3.5 text-amber-500" />
                  </>
                ) : authMode === "register" ? (
                  <>
                    SOLICITAR ACESSO 🥋
                  </>
                ) : (
                  <>
                    ENVIAR REAJUSTE ✉
                  </>
                )}
              </button>
            </form>

            <div className="flex flex-col gap-2 pt-2 text-center text-[10px] font-mono">
              {authMode !== "forgot" ? (
                <button
                  type="button"
                  onClick={() => {
                    setAuthMode("forgot");
                    setAuthError(null);
                  }}
                  className="text-amber-500/80 hover:text-amber-400 font-bold uppercase transition-colors"
                >
                  Esqueci Minha Senha
                </button>
              ) : (
                <button
                  type="button"
                  onClick={() => {
                    setAuthMode("login");
                    setAuthError(null);
                  }}
                  className="text-zinc-400 hover:text-white font-bold uppercase transition-colors"
                >
                  Voltar para o Login
                </button>
              )}
            </div>

            <div className="text-[8px] text-zinc-650 font-mono text-center leading-normal">
              Problemas de acesso? Entre em contato com a administração da academia.
            </div>
          </div>
        </main>

        <footer className="relative z-10 border-t border-zinc-950 bg-zinc-950 py-3 text-center text-[9px] text-zinc-600 font-mono space-y-0.5">
          <p>© 2026 Academia Garra de Águia Praia Grande</p>
          <p className="text-zinc-500">{APP_VERSION_LABEL}</p>
        </footer>
      </div>
    );
  }

  // Active student calculation based strictly on authenticated account linkage
  let defaultStudent: Aluno | undefined = undefined;
  if (userProfile && (userProfile.role === "ALUNO" || effectiveRole === UserRole.ALUNO)) {
    // 1. Tentar encontrar pelo alunoId vinculado no perfil de usuário
    if (userProfile.alunoId) {
      defaultStudent = alunos.find(a => a.id === userProfile.alunoId);
    }
    // 2. Se não encontrou pelo alunoId, tentar por userId (UID do Firebase Auth)
    if (!defaultStudent && userProfile.uid) {
      defaultStudent = alunos.find(a => a.userId === userProfile.uid || a.id === `stu_${userProfile.uid}`);
    }
    // 3. Se não encontrou, tentar pelo e-mail exato (case-insensitive) do usuário logado
    if (!defaultStudent && userProfile.email) {
      const emailLower = userProfile.email.trim().toLowerCase();
      defaultStudent = alunos.find(a => a.email && a.email.trim().toLowerCase() === emailLower);
    }
    // 4. Se estiver em modo de preview de Aluno (ex: admin testando) e não houver vínculo pessoal, usa o primeiro aluno ativo da lista como exemplo
    if (!defaultStudent && effectiveRole === UserRole.ALUNO && alunos.length > 0) {
      defaultStudent = alunos[0];
    }
    // 5. Objeto de perfil para aluno autenticado se não houver ficha salva na coleção
    if (!defaultStudent) {
      defaultStudent = {
        id: userProfile?.alunoId || (userProfile?.uid ? `stu_${userProfile.uid}` : "stu_aluno"),
        nome: userProfile?.nome || user?.displayName || "Aluno",
        email: userProfile?.email || "",
        celular: userProfile?.celular || userProfile?.telefone || "",
        cpf: userProfile?.cpf || "",
        dataNascimento: userProfile?.dataNascimento || "",
        graduacao: "Preparatória - Branca",
        dataUltimaGraduacao: "",
        status: "Ativo" as const,
        turmaId: "turma_1",
        planoTipo: "2x_semana" as const,
        mensalidade: 160,
        descontoFamiliaTipo: "nenhum" as const,
        descontoFamiliaValor: 0,
        statusFinanceiro: "Em Dia" as const,
        observacoes: "Aluno autenticado.",
        userId: userProfile?.uid,
        rg: userProfile?.rg || "",
        telefone: userProfile?.telefone || userProfile?.celular || "",
        whatsapp: userProfile?.whatsapp || userProfile?.celular || "",
        endereco: userProfile?.endereco || "",
        responsavel: userProfile?.responsavel || "",
        foto: userProfile?.foto || "",
        dataMatricula: new Date().toISOString().split("T")[0]
      } as Aluno;
    }
  } else {
    // Para Administrador e Instrutor, NUNCA vincular um aluno da lista como perfil pessoal
    defaultStudent = undefined;
  }

  const todasTurmasDisponiveis = turmas && turmas.length > 0 ? turmas : INITIAL_TURMAS;
  const defaultStudentTurma = defaultStudent ? todasTurmasDisponiveis.find(t => t.id === defaultStudent.turmaId) : undefined;

  const turmasExibidasNaAba = effectiveRole === UserRole.INSTRUTOR ? turmasDeHojeDoInstrutor : todasTurmasDisponiveis;
  const presencasExibidasNaAba = effectiveRole === UserRole.INSTRUTOR ? presencasDoInstrutor : presencas;

  // Counts for filters (respeitando escopo do papel)
  const pendingCheckinsCount = presencasExibidasNaAba.filter(p => p.status === "PENDING").length;
  const approvedCheckinsCount = presencasExibidasNaAba.filter(p => p.status === "APPROVED" || p.status === "Presente").length;
  const rejectedCheckinsCount = presencasExibidasNaAba.filter(p => p.status === "REJECTED" || p.status === "Faltou").length;

  const handleCopyPixKey = () => {
    const pixKey = obterChavePixAcademia(config);
    navigator.clipboard.writeText(pixKey);
    alert("Código PIX Copia e Cola copiado com sucesso!");
  };

  const handleStudentCheckin = () => {
    if (!defaultStudent) {
      setStudentStatusMsg("Você precisa ter uma matrícula de aluno ativa!");
      return;
    }
    const isInactive = (defaultStudent.status || "").toUpperCase().trim() === "INATIVO";
    if (isInactive) {
      setStudentStatusMsg("❌ Acesso suspenso: Alunos inativos não podem solicitar presença ou realizar novos check-ins.");
      return;
    }
    const exists = presencas.some(p => p.alunoId === defaultStudent.id && p.data === selectedCheckinDate);
    if (exists) {
      setStudentStatusMsg("Você já possui check-in solicitado ou registrado para este dia.");
      return;
    }
    const defaultTId = defaultStudent.turmaId || "turma_1";
    handleSolicitarPresenca(defaultTId, selectedCheckinDate);
    setStudentStatusMsg("✓ Check-in enviado como PENDENTE. O Professor ou Instrutor homologará em breve.");
    setTimeout(() => setStudentStatusMsg(""), 6000);
  };

  return (
    <div className="min-h-screen bg-black font-sans text-neutral-100 flex flex-col justify-between selection:bg-amber-500 selection:text-black">
      
      {/* Golden top aesthetic accent bar */}
      <div className="h-1 bg-gradient-to-r from-red-900 via-amber-500 to-red-900 shadow-[0_2px_10px_rgba(245,158,11,0.2)] relative z-20"></div>

      {/* Slide Drawer Side Menu Backdrop */}
      {sideDrawerOpen && (
        <div 
          onClick={() => setSideDrawerOpen(false)}
          className="fixed inset-0 bg-black/75 backdrop-blur-sm z-40 transition-opacity animate-fadeIn"
        />
      )}

      {/* Slide Drawer Left Menu */}
      <div className={`fixed top-0 left-0 h-full w-[260px] bg-neutral-950 border-r border-zinc-900 z-50 transform transition-transform duration-300 ease-out flex flex-col justify-between ${
        sideDrawerOpen ? "translate-x-0" : "-translate-x-full"
      }`}>
        <div className="p-5 space-y-6 overflow-y-auto flex-1">
          <div className="flex items-center justify-between border-b border-zinc-900 pb-4">
            <div className="flex items-center gap-2">
              <EagleClawLogo className="h-11 w-11 object-contain" />
              <div className="leading-tight">
                <span className="text-xs font-black text-amber-500 tracking-wider">GARRA DE ÁGUIA</span>
                <p className="text-[8px] text-zinc-500 tracking-widest font-black uppercase">PRAIA GRANDE</p>
              </div>
            </div>
            <button 
              onClick={() => setSideDrawerOpen(false)}
              className="text-zinc-400 hover:text-white p-1 rounded-lg border border-zinc-900 bg-neutral-900"
            >
              <XCircle className="w-5 h-5" />
            </button>
          </div>

          {/* Profile snippet inside menu */}
          <div className="bg-neutral-900/60 border border-zinc-900 p-3 rounded-2xl flex items-center gap-2.5">
            <div className="p-2 bg-red-950/50 rounded-xl border border-red-800">
              <User className="w-4 h-4 text-red-500" />
            </div>
            <div className="text-left space-y-0.5">
              <p className="text-xs font-black text-white truncate max-w-[150px]">{userProfile?.nome || "Membro"}</p>
              <p className="text-[9px] font-mono text-zinc-500 truncate max-w-[155px]">{user.email}</p>
              <span className="inline-flex items-center gap-1 text-[8px] font-mono text-emerald-400 uppercase font-black">
                <span className="w-1.5 h-1.5 rounded-full bg-emerald-500 animate-pulse"></span>
                ONLINE ({effectiveRole})
              </span>
            </div>
          </div>

          {/* Menu elements directories (simplificados por papel) */}
          <div className="space-y-1.5 text-left text-xs font-semibold">
            <p className="text-[9px] font-mono tracking-widest text-zinc-500 uppercase font-black pl-1.5 mb-1.5">PRINCIPAL</p>
            <button
              onClick={() => { setActiveBottomTab("inicio"); setSideDrawerOpen(false); }}
              className={`w-full p-2.5 rounded-xl flex items-center justify-between transition-all ${activeBottomTab === "inicio" ? "bg-red-950/40 border border-red-900/60 text-white" : "text-zinc-400 hover:bg-zinc-900 hover:text-white"}`}
            >
              <span className="flex items-center gap-2">🏠 {effectiveRole === UserRole.ALUNO ? "Início" : "Dashboard"}</span>
              <ChevronRight className="w-3.5 h-3.5 text-zinc-600" />
            </button>

            {effectiveRole !== UserRole.ALUNO && (
              <button
                onClick={() => { setActiveBottomTab("aulas"); setSideDrawerOpen(false); }}
                className={`w-full p-2.5 rounded-xl flex items-center justify-between transition-all ${activeBottomTab === "aulas" ? "bg-red-950/40 border border-red-900/60 text-white" : "text-zinc-400 hover:bg-zinc-900 hover:text-white"}`}
              >
                <span className="flex items-center gap-2">
                  📅 {effectiveRole === UserRole.INSTRUTOR ? "Turmas de Hoje" : "Agenda / Aulas"}
                </span>
                <ChevronRight className="w-3.5 h-3.5 text-zinc-600" />
              </button>
            )}

            <button
              onClick={() => { setActiveBottomTab("presencas"); setSideDrawerOpen(false); }}
              className={`w-full p-2.5 rounded-xl flex items-center justify-between transition-all ${activeBottomTab === "presencas" ? "bg-red-950/40 border border-red-900/60 text-white" : "text-zinc-400 hover:bg-zinc-900 hover:text-white"}`}
            >
              <span className="flex items-center gap-2 flex-grow justify-between">
                <span>
                  📝 {effectiveRole === UserRole.ALUNO ? "Treinos / Turmas" : effectiveRole === UserRole.INSTRUTOR ? "Chamada Rápida" : "Presenças"}
                </span>
                {effectiveRole !== UserRole.ALUNO && pendingCheckinsCount > 0 && <span className="text-[8px] bg-red-600 text-white px-1.5 py-0.5 rounded-full font-black font-mono leading-none animate-pulse">{pendingCheckinsCount}</span>}
              </span>
              <ChevronRight className="w-3.5 h-3.5 text-zinc-600" />
            </button>

            {effectiveRole !== UserRole.ALUNO && (
              <button
                onClick={() => { setActiveBottomTab("alunos"); setSideDrawerOpen(false); }}
                className={`w-full p-2.5 rounded-xl flex items-center justify-between transition-all ${activeBottomTab === "alunos" ? "bg-red-950/40 border border-red-900/60 text-white" : "text-zinc-400 hover:bg-zinc-900 hover:text-white"}`}
              >
                <span className="flex items-center gap-2">
                  🥋 {effectiveRole === UserRole.INSTRUTOR ? "Meus Alunos" : "Alunos"}
                </span>
                <ChevronRight className="w-3.5 h-3.5 text-zinc-600" />
              </button>
            )}

            {effectiveRole === UserRole.ADMIN && (
              <button
                onClick={() => { setActiveBottomTab("financeiro"); setSideDrawerOpen(false); }}
                className={`w-full p-2.5 rounded-xl flex items-center justify-between transition-all ${activeBottomTab === "financeiro" ? "bg-red-950/40 border border-red-900/60 text-white" : "text-zinc-400 hover:bg-zinc-900 hover:text-white"}`}
              >
                <span className="flex items-center gap-2">💳 Financeiro</span>
                <ChevronRight className="w-3.5 h-3.5 text-zinc-600" />
              </button>
            )}

            {effectiveRole === UserRole.ADMIN && (
              <button
                onClick={() => { setActiveBottomTab("graduacoes"); setSideDrawerOpen(false); }}
                className={`w-full p-2.5 rounded-xl flex items-center justify-between transition-all ${activeBottomTab === "graduacoes" ? "bg-red-950/40 border border-red-900/60 text-white" : "text-zinc-400 hover:bg-zinc-900 hover:text-white"}`}
              >
                <span className="flex items-center gap-2">🏅 Graduações</span>
                <ChevronRight className="w-3.5 h-3.5 text-zinc-600" />
              </button>
            )}

            {effectiveRole !== UserRole.INSTRUTOR && (
              <button
                onClick={() => { setActiveBottomTab("relatorios"); setSideDrawerOpen(false); }}
                className={`w-full p-2.5 rounded-xl flex items-center justify-between transition-all ${activeBottomTab === "relatorios" ? "bg-red-950/40 border border-red-900/60 text-white" : "text-zinc-400 hover:bg-zinc-900 hover:text-white"}`}
              >
                <span className="flex items-center gap-2">{effectiveRole === UserRole.ALUNO ? "💳 Minhas Mensalidades" : "📊 Relatórios"}</span>
                <ChevronRight className="w-3.5 h-3.5 text-zinc-600" />
              </button>
            )}

            {effectiveRole === UserRole.ADMIN && (
              <button
                onClick={() => { setActiveBottomTab("eventos"); setSideDrawerOpen(false); }}
                className={`w-full p-2.5 rounded-xl flex items-center justify-between transition-all ${activeBottomTab === "eventos" ? "bg-red-950/40 border border-red-900/60 text-white" : "text-zinc-400 hover:bg-zinc-900 hover:text-white"}`}
              >
                <span className="flex items-center gap-2">🏆 Eventos</span>
                <ChevronRight className="w-3.5 h-3.5 text-zinc-600" />
              </button>
            )}

            {effectiveRole === UserRole.ADMIN && (
              <button
                onClick={() => { setActiveBottomTab("configuracoes"); setSideDrawerOpen(false); }}
                className={`w-full p-2.5 rounded-xl flex items-center justify-between transition-all ${activeBottomTab === "configuracoes" ? "bg-red-950/40 border border-red-900/60 text-white" : "text-zinc-400 hover:bg-zinc-900 hover:text-white"}`}
              >
                <span className="flex items-center gap-2">⚙️ Configurações</span>
                <ChevronRight className="w-3.5 h-3.5 text-zinc-600" />
              </button>
            )}

            <button
              onClick={() => { setActiveBottomTab("menu"); setSideDrawerOpen(false); }}
              className={`w-full p-2.5 rounded-xl flex items-center justify-between transition-all ${activeBottomTab === "menu" ? "bg-red-950/40 border border-red-900/60 text-white" : "text-zinc-400 hover:bg-zinc-900 hover:text-white"}`}
            >
              <span className="flex items-center gap-2">👤 {effectiveRole === UserRole.ADMIN ? "Menu & Perfil" : "Meu Perfil"}</span>
              <ChevronRight className="w-3.5 h-3.5 text-zinc-600" />
            </button>
          </div>
        </div>

        <div className="p-4 border-t border-zinc-900">
          <button
            onClick={() => { logout(); setSideDrawerOpen(false); }}
            className="w-full p-3 bg-red-950/20 hover:bg-red-950/40 border border-red-950 text-red-400 text-xs font-black uppercase tracking-widest rounded-xl transition-all flex items-center justify-center gap-2"
          >
            <LogOut className="w-4 h-4" />
            SAIR DO APP
          </button>
        </div>
      </div>

      {/* Global PWA Install step modal (Screenshot 3 style) */}
      {pwaModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
          <div className="fixed inset-0 bg-black/85 backdrop-blur-md" onClick={() => setPwaModalOpen(false)}></div>
          <div className="bg-zinc-950 border border-zinc-900 rounded-3xl w-full max-w-[360px] p-6 text-left relative z-10 space-y-5 shadow-2xl animate-fadeIn">
            <div className="flex justify-between items-start">
              <div className="flex items-center gap-2.5">
                <EagleClawLogo className="w-12 h-12" />
                <div className="leading-tight">
                  <h4 className="text-sm font-black text-amber-500 uppercase tracking-wide">Instalar App</h4>
                  <p className="text-[10px] text-zinc-400">Garra de Águia PG em tela cheia</p>
                </div>
              </div>
              <button 
                onClick={() => setPwaModalOpen(false)}
                className="text-zinc-500 hover:text-white"
              >
                <XCircle className="w-5 h-5" />
              </button>
            </div>

            <p className="text-xs text-zinc-350 leading-relaxed font-sans">
              Acesse rapidamente os diários de presenças, exames e dados financeiros sem abrir o navegador. Siga as orientações:
            </p>

            {/* steps container */}
            <div className="space-y-4 font-sans text-xs">
              <div className="flex items-start gap-3">
                <div className="w-5 h-5 bg-red-800 text-white flex-shrink-0 text-[10px] font-black rounded-full flex items-center justify-center">1</div>
                <div className="space-y-0.5">
                  <p className="font-extrabold text-white">Toque em Compartilhar</p>
                  <p className="text-[10px] text-zinc-400">Clique na setinha de compartilhamento (<Share2 className="w-3.5 h-3.5 inline text-amber-500" />) na barra do seu celular.</p>
                </div>
              </div>

              <div className="flex items-start gap-3">
                <div className="w-5 h-5 bg-red-800 text-white flex-shrink-0 text-[10px] font-black rounded-full flex items-center justify-center">2</div>
                <div className="space-y-0.5">
                  <p className="font-extrabold text-white">Adicione à Tela de Início</p>
                  <p className="text-[10px] text-zinc-400">Selecione <strong className="text-amber-500">Adicionar à Tela de Início</strong> (ou sinal de <Plus className="w-3.5 h-3.5 inline text-amber-500" />) na lista de opções.</p>
                </div>
              </div>

              <div className="flex items-start gap-3">
                <div className="w-5 h-5 bg-red-800 text-white flex-shrink-0 text-[10px] font-black rounded-full flex items-center justify-center">3</div>
                <div className="space-y-0.5">
                  <p className="font-extrabold text-white">Confirme e Acesse!</p>
                  <p className="text-[10px] text-zinc-400">Digite o nome e adicione. O brasão oficial da academia estará na sua gaveta de aplicativos nativos!</p>
                </div>
              </div>
            </div>

            <button
              onClick={() => setPwaModalOpen(false)}
              className="w-full bg-red-700 hover:bg-red-650 text-white text-xs font-bold uppercase py-3 rounded-xl tracking-wider transition-colors shadow-lg active:scale-98"
            >
              ENTENDI
            </button>
          </div>
        </div>
      )}

      {/* Header fixo com Título, Busca Global sempre visível, Seletor de papel (Admin) e ações */}
      <header className="relative z-30 border-b border-zinc-900 bg-zinc-950 px-4 py-2.5 flex flex-wrap items-center justify-between gap-2.5">
        <div className="flex items-center gap-2 shrink-0">
          <button 
            type="button"
            onClick={() => setSideDrawerOpen(true)}
            className="text-zinc-300 hover:text-white p-1.5 rounded-lg border border-zinc-900 bg-zinc-900 cursor-pointer"
          >
            <MenuIcon className="w-5 h-5" />
          </button>
          
          <div className="flex items-center gap-1.5">
            <span className="text-[11px] font-black tracking-widest text-amber-500 uppercase truncate max-w-[170px] sm:max-w-none">
              {activeBottomTab === "inicio"
                ? effectiveRole === UserRole.ALUNO
                  ? "Portal do Aluno"
                  : effectiveRole === UserRole.INSTRUTOR
                  ? "Painel do Instrutor"
                  : "Painel Principal"
                : activeBottomTab === "alunos"
                ? effectiveRole === UserRole.INSTRUTOR
                  ? "Meus Alunos"
                  : "Quadro de Alunos"
                : activeBottomTab === "aulas"
                ? effectiveRole === UserRole.INSTRUTOR
                  ? "Turmas de Hoje"
                  : "Agenda / Aulas (Grade)"
                : activeBottomTab === "presencas"
                ? effectiveRole === UserRole.ALUNO
                  ? "Treinos & Turmas"
                  : effectiveRole === UserRole.INSTRUTOR
                  ? "Chamada & Presenças"
                  : "Frequências"
                : activeBottomTab === "financeiro"
                ? "Financeiro"
                : activeBottomTab === "graduacoes"
                ? "Graduações & Exames"
                : activeBottomTab === "relatorios"
                ? effectiveRole === UserRole.ALUNO
                  ? "Minhas Mensalidades"
                  : "Relatórios Marcial"
                : activeBottomTab === "eventos"
                ? "Eventos & Mural"
                : activeBottomTab === "configuracoes"
                ? "Configurações"
                : effectiveRole === UserRole.ADMIN
                ? "Menu & Perfil"
                : "Meu Perfil"}
            </span>
          </div>
        </div>

        {/* BUSCA GLOBAL SEMPRE VISÍVEL NO CABEÇALHO */}
        <div
          ref={globalSearchRef}
          className="order-3 w-full md:order-2 md:flex-1 md:max-w-md relative"
        >
          <div className="relative flex items-center">
            <Search className="w-4 h-4 text-zinc-500 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="text"
              value={globalSearchQuery}
              onFocus={() => setGlobalSearchOpen(true)}
              onChange={(e) => {
                setGlobalSearchQuery(e.target.value);
                setGlobalSearchOpen(true);
              }}
              placeholder={
                effectiveRole === UserRole.ADMIN
                  ? "Buscar aluno, telefone, turma ou mensalidade..."
                  : effectiveRole === UserRole.INSTRUTOR
                  ? "Buscar aluno, telefone ou turma de hoje..."
                  : "Buscar minha turma ou mensalidade..."
              }
              aria-label="Busca global"
              className="w-full min-h-[38px] bg-black border border-zinc-800 focus:border-amber-500 rounded-xl pl-9 pr-8 py-1.5 text-xs text-white placeholder-zinc-500 focus:outline-none transition-colors"
            />
            {globalSearchQuery && (
              <button
                type="button"
                onClick={() => {
                  setGlobalSearchQuery("");
                  setGlobalSearchOpen(false);
                }}
                aria-label="Limpar busca"
                className="absolute right-2.5 top-1/2 -translate-y-1/2 text-zinc-500 hover:text-white p-0.5 cursor-pointer"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            )}
          </div>

          {globalSearchOpen && globalSearchQuery.trim().length > 0 && (
            <div
              id="global-search-dropdown"
              className="absolute left-0 right-0 top-full mt-1.5 z-50 bg-zinc-950 border border-zinc-800 rounded-2xl shadow-2xl max-h-[70vh] overflow-y-auto p-2 space-y-2 text-left"
            >
              {resultadoBuscaGlobal.alunos.length === 0 &&
              resultadoBuscaGlobal.turmas.length === 0 &&
              resultadoBuscaGlobal.pagamentos.length === 0 ? (
                <p className="text-xs font-mono text-zinc-500 text-center py-4">
                  Nenhum resultado encontrado para &ldquo;{globalSearchQuery}&rdquo;.
                </p>
              ) : (
                <>
                  {resultadoBuscaGlobal.alunos.length > 0 && (
                    <div className="space-y-1">
                      <p className="text-[9px] font-mono font-black uppercase tracking-wider text-amber-500 px-2 pt-1">
                        Alunos ({resultadoBuscaGlobal.alunos.length})
                      </p>
                      {resultadoBuscaGlobal.alunos.map((al) => {
                        const tRel = turmas.find((t) => t.id === al.turmaId);
                        return (
                          <button
                            key={al.id}
                            type="button"
                            onClick={() => {
                              setGlobalSearchOpen(false);
                              if (effectiveRole === UserRole.ALUNO) {
                                setActiveBottomTab("menu");
                              } else {
                                setSelectedFichaAluno(al);
                              }
                            }}
                            className="w-full p-2 rounded-xl hover:bg-zinc-900 flex items-center justify-between gap-2 text-left cursor-pointer transition-colors"
                          >
                            <div className="min-w-0">
                              <p className="text-xs font-bold text-white truncate">{al.nome}</p>
                              <p className="text-[10px] font-mono text-zinc-400 truncate">
                                {al.celular || al.telefone || "Sem telefone"} · {tRel?.nomeEstilo || al.modalidade || "Kung Fu"}
                              </p>
                            </div>
                            <span className="text-[9px] font-mono font-bold text-amber-400 bg-amber-950/40 border border-amber-800/60 px-2 py-0.5 rounded-md shrink-0">
                              {effectiveRole === UserRole.ALUNO ? "Perfil" : "Abrir Ficha"}
                            </span>
                          </button>
                        );
                      })}
                    </div>
                  )}

                  {resultadoBuscaGlobal.turmas.length > 0 && (
                    <div className="space-y-1 border-t border-zinc-900 pt-1.5">
                      <p className="text-[9px] font-mono font-black uppercase tracking-wider text-sky-400 px-2">
                        Turmas ({resultadoBuscaGlobal.turmas.length})
                      </p>
                      {resultadoBuscaGlobal.turmas.map((t) => (
                        <button
                          key={t.id}
                          type="button"
                          onClick={() => {
                            setGlobalSearchOpen(false);
                            setTurmaSelecionadaParaGrade(t.id);
                            setActiveBottomTab(effectiveRole === UserRole.ALUNO ? "presencas" : "aulas");
                          }}
                          className="w-full p-2 rounded-xl hover:bg-zinc-900 flex items-center justify-between gap-2 text-left cursor-pointer transition-colors"
                        >
                          <div className="min-w-0">
                            <p className="text-xs font-bold text-white truncate">
                              {extrairModalidadeLimpa(t)} · {t.horario}
                            </p>
                            <p className="text-[10px] font-mono text-zinc-400 truncate">
                              {(t.diasSemana || []).join(", ") || "Sem dias"} · {t.instrutorNome || "Instrutor"}
                            </p>
                          </div>
                          <span className="text-[9px] font-mono font-bold text-sky-300 bg-sky-950/40 border border-sky-800/60 px-2 py-0.5 rounded-md shrink-0">
                            Abrir Turma
                          </span>
                        </button>
                      ))}
                    </div>
                  )}

                  {effectiveRole !== UserRole.INSTRUTOR && resultadoBuscaGlobal.pagamentos.length > 0 && (
                    <div className="space-y-1 border-t border-zinc-900 pt-1.5">
                      <p className="text-[9px] font-mono font-black uppercase tracking-wider text-emerald-400 px-2">
                        Mensalidades ({resultadoBuscaGlobal.pagamentos.length})
                      </p>
                      {resultadoBuscaGlobal.pagamentos.map((pag) => {
                        const sit = classificarSituacaoMensalidade(pag, getDataHojeSaoPaulo());
                        const comp = obterCompetencia(pag) || "-";
                        const valorPrev = obterValorPrevisto(pag);
                        const alunoRel = alunos.find((a) => a.id === pag.alunoId);
                        return (
                          <div
                            key={pag.id}
                            className="p-2 rounded-xl hover:bg-zinc-900 flex items-center justify-between gap-2 transition-colors"
                          >
                            <button
                              type="button"
                              onClick={() => {
                                setGlobalSearchOpen(false);
                                if (effectiveRole === UserRole.ALUNO) {
                                  setActiveBottomTab("relatorios");
                                } else {
                                  setFinanceiroFiltroInicial("TODAS");
                                  setFinanceiroSearchInicial(pag.alunoNome || alunoRel?.nome || comp);
                                  setActiveBottomTab("financeiro");
                                }
                              }}
                              className="min-w-0 flex-1 text-left cursor-pointer"
                            >
                              <p className="text-xs font-bold text-white truncate">
                                {pag.alunoNome || alunoRel?.nome || "Mensalidade"} · Comp. {comp}
                              </p>
                              <p className="text-[10px] font-mono text-zinc-400 truncate">
                                R$ {valorPrev.toFixed(2)} · {sit.label}
                              </p>
                            </button>
                            <div className="flex items-center gap-1 shrink-0">
                              {effectiveRole === UserRole.ADMIN && alunoRel && (
                                <button
                                  type="button"
                                  onClick={() => {
                                    setGlobalSearchOpen(false);
                                    setSelectedFichaAluno(alunoRel);
                                  }}
                                  className="text-[9px] font-mono font-bold text-zinc-300 hover:text-white bg-zinc-900 border border-zinc-700 px-2 py-0.5 rounded-md cursor-pointer"
                                >
                                  Ficha
                                </button>
                              )}
                              <button
                                type="button"
                                onClick={() => {
                                  setGlobalSearchOpen(false);
                                  if (effectiveRole === UserRole.ALUNO) {
                                    setActiveBottomTab("relatorios");
                                  } else {
                                    setFinanceiroFiltroInicial("TODAS");
                                    setFinanceiroSearchInicial(pag.alunoNome || alunoRel?.nome || comp);
                                    setActiveBottomTab("financeiro");
                                  }
                                }}
                                className="text-[9px] font-mono font-bold text-emerald-300 bg-emerald-950/40 border border-emerald-800/60 px-2 py-0.5 rounded-md cursor-pointer"
                              >
                                Mensalidade
                              </button>
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  )}
                </>
              )}
            </div>
          )}
        </div>

        <div className="order-2 md:order-3 flex items-center gap-2 shrink-0">
          {/* Active viewport selectors for Admin Switcher */}
          {isAdmin && (
            <div className="hidden sm:flex bg-black p-0.5 rounded-lg border border-zinc-900 text-[9px] font-black">
              <button
                onClick={() => setActiveRole(UserRole.ADMIN)}
                className={`p-1 px-2.5 rounded transition-all uppercase cursor-pointer ${effectiveRole === UserRole.ADMIN ? "bg-red-850 text-white font-bold" : "text-zinc-500"}`}
              >
                ADMIN
              </button>
              <button
                onClick={() => {
                  setActiveRole(UserRole.INSTRUTOR);
                  if (["financeiro", "graduacoes", "relatorios", "eventos", "configuracoes"].includes(activeBottomTab)) {
                    setActiveBottomTab("inicio");
                  }
                }}
                className={`p-1 px-2.5 rounded transition-all uppercase cursor-pointer ${effectiveRole === UserRole.INSTRUTOR ? "bg-red-850 text-white font-bold" : "text-zinc-500"}`}
              >
                Instrutor
              </button>
              <button
                onClick={() => {
                  setActiveRole(UserRole.ALUNO);
                  if (["aulas", "alunos", "financeiro", "graduacoes", "eventos", "configuracoes"].includes(activeBottomTab)) {
                    setActiveBottomTab("inicio");
                  }
                }}
                className={`p-1 px-2.5 rounded transition-all uppercase cursor-pointer ${effectiveRole === UserRole.ALUNO ? "bg-red-850 text-white font-bold" : "text-zinc-500"}`}
              >
                Aluno
              </button>
            </div>
          )}

          {/* Notification counter bell */}
          {effectiveRole !== UserRole.ALUNO && (
            <button
              type="button"
              onClick={() => {
                setPresenceFilter("PENDING");
                setActiveBottomTab("presencas");
              }}
              title="Presenças pendentes"
              className="relative cursor-pointer p-1"
            >
              <Bell className="w-4 h-4 text-zinc-400 hover:text-white" />
              {pendingCheckinsCount > 0 && (
                <span className="absolute -top-0.5 -right-0.5 bg-red-650 text-white font-black font-mono text-[7px] min-w-[14px] h-3.5 px-0.5 rounded-full flex items-center justify-center animate-pulse">
                  {pendingCheckinsCount}
                </span>
              )}
            </button>
          )}

          {isAdmin && effectiveRole === UserRole.ADMIN && (
            <>
              <div className="h-4 w-px bg-zinc-800"></div>
              <button
                onClick={() => setShowDocs(!showDocs)}
                className={`p-1 px-2 rounded font-mono text-[8px] uppercase tracking-wider font-extrabold transition-all cursor-pointer ${
                  showDocs ? "bg-amber-500 text-black" : "border border-zinc-900 text-zinc-500"
                }`}
              >
                DOCUMENTOS {showDocs ? "On" : "Off"}
              </button>

              <button
                onClick={handleResetSimulator}
                title="Redefinir Dados originais"
                className="p-1 rounded bg-neutral-900 border border-zinc-800 text-zinc-500 hover:text-red-500 transition-colors cursor-pointer"
              >
                <RefreshCw className="w-3.5 h-3.5" />
              </button>
            </>
          )}
        </div>
      </header>

      {/* Mobile & Desktop quick return bar when Admin previews Instrutor or Portal do Aluno */}
      {isAdmin && effectiveRole !== UserRole.ADMIN && (
        <div className="bg-amber-950/30 border-b border-amber-800/40 px-4 py-2 flex items-center justify-between gap-2 text-xs">
          <span className="text-amber-300 font-semibold truncate">
            {effectiveRole === UserRole.ALUNO ? "Visualizando modo Portal do Aluno" : "Visualizando modo Instrutor"}
          </span>
          <button
            type="button"
            onClick={() => {
              setActiveRole(UserRole.ADMIN);
              setActiveBottomTab("inicio");
            }}
            className="inline-flex items-center gap-1.5 px-3 py-1 rounded-lg bg-red-800 hover:bg-red-700 text-white font-bold text-[11px] shrink-0 cursor-pointer transition-colors"
          >
            <ArrowLeft className="w-3.5 h-3.5" />
            Voltar para Admin
          </button>
        </div>
      )}

      {/* Admin general recognized email banner */}
      {isAdmin && effectiveRole === UserRole.ADMIN && activeBottomTab === "inicio" && (
        <div className="bg-red-950/25 border-b border-red-900/40 py-2 px-4 text-left text-[10px] font-mono text-amber-500 leading-tight flex flex-wrap items-center justify-between gap-2.5">
          <div>
            ⭐ Professor Administrador (<strong className="text-white">deciopadovanijr@gmail.com</strong>) com acesso administrativo total às coleções.
            {migrationStatus && (
              <span className="ml-2 px-1.5 py-0.5 rounded bg-zinc-900 text-amber-300 font-bold border border-zinc-800 animate-fadeIn">
                {migrationStatus}
              </span>
            )}
          </div>
          <button
            onClick={handleManualLegacyMigration}
            disabled={migrating}
            className="px-2.5 py-1 text-[9px] uppercase font-bold tracking-wider rounded border border-amber-900 bg-amber-950/30 text-amber-400 hover:bg-amber-500 hover:text-black transition-all cursor-pointer disabled:opacity-50 shrink-0"
          >
            {migrating ? "Migrando..." : "Executar Migração de Modalidades Legadas"}
          </button>
        </div>
      )}

      {firestoreSyncError && (
        <div className="bg-[#1c0f12] border-b border-rose-950 py-2 px-4 text-left text-[10px] font-mono text-rose-400 flex items-center justify-between">
          <span>⚠️ {firestoreSyncError} Exibindo dados locais seguros para preservação da experiência.</span>
          <button onClick={() => setFirestoreSyncError(null)} className="text-rose-400 font-black hover:text-rose-200 uppercase text-[9px] tracking-widest px-2 py-0.5 rounded border border-rose-950/50 bg-[#120a0b]">Fechar</button>
        </div>
      )}

      {/* Layout Principal: Sidebar lateral no computador/tablet para Admin e Instrutor (Portal do Aluno preservado) */}
      <div className="flex-grow flex w-full">
        {effectiveRole !== UserRole.ALUNO && (
          <aside className="hidden lg:flex flex-col justify-between w-60 shrink-0 bg-zinc-950 border-r border-zinc-900 p-4 sticky top-0 h-[calc(100vh-4rem)] overflow-y-auto">
            <div className="space-y-4">
              <div className="flex items-center gap-2.5 px-1 pb-3 border-b border-zinc-900">
                <EagleClawLogo className="w-10 h-10 shrink-0" />
                <div className="text-left leading-tight">
                  <span className="text-xs font-black text-white block">Garra de Águia</span>
                  <span className="text-[10px] font-bold text-amber-500 block">Praia Grande</span>
                </div>
              </div>

              <nav className="space-y-1 text-left text-xs font-semibold">
                <button
                  type="button"
                  onClick={() => setActiveBottomTab("inicio")}
                  className={`w-full px-3 py-2 rounded-xl flex items-center gap-2.5 transition-colors cursor-pointer ${
                    activeBottomTab === "inicio"
                      ? "bg-red-800 text-white font-bold"
                      : "text-zinc-400 hover:bg-zinc-900 hover:text-white"
                  }`}
                >
                  <Activity className="w-4 h-4 shrink-0" />
                  <span>Dashboard</span>
                </button>

                <button
                  type="button"
                  onClick={() => setActiveBottomTab("aulas")}
                  className={`w-full px-3 py-2 rounded-xl flex items-center gap-2.5 transition-colors cursor-pointer ${
                    activeBottomTab === "aulas"
                      ? "bg-red-800 text-white font-bold"
                      : "text-zinc-400 hover:bg-zinc-900 hover:text-white"
                  }`}
                >
                  <CalendarDays className="w-4 h-4 shrink-0" />
                  <span>{effectiveRole === UserRole.INSTRUTOR ? "Turmas de Hoje" : "Agenda / Aulas"}</span>
                </button>

                <button
                  type="button"
                  onClick={() => setActiveBottomTab("presencas")}
                  className={`w-full px-3 py-2 rounded-xl flex items-center justify-between transition-colors cursor-pointer ${
                    activeBottomTab === "presencas"
                      ? "bg-red-800 text-white font-bold"
                      : "text-zinc-400 hover:bg-zinc-900 hover:text-white"
                  }`}
                >
                  <span className="flex items-center gap-2.5">
                    <ClipboardList className="w-4 h-4 shrink-0" />
                    <span>{effectiveRole === UserRole.INSTRUTOR ? "Chamada Rápida" : "Presenças"}</span>
                  </span>
                  {pendingCheckinsCount > 0 && (
                    <span className="text-[10px] font-mono font-bold bg-red-600 text-white px-1.5 py-0.5 rounded-md tabular-nums">
                      {pendingCheckinsCount}
                    </span>
                  )}
                </button>

                <button
                  type="button"
                  onClick={() => setActiveBottomTab("alunos")}
                  className={`w-full px-3 py-2 rounded-xl flex items-center gap-2.5 transition-colors cursor-pointer ${
                    activeBottomTab === "alunos"
                      ? "bg-red-800 text-white font-bold"
                      : "text-zinc-400 hover:bg-zinc-900 hover:text-white"
                  }`}
                >
                  <Users className="w-4 h-4 shrink-0" />
                  <span>{effectiveRole === UserRole.INSTRUTOR ? "Meus Alunos" : "Alunos"}</span>
                </button>

                {effectiveRole === UserRole.ADMIN && (
                  <>
                    <button
                      type="button"
                      onClick={() => setActiveBottomTab("financeiro")}
                      className={`w-full px-3 py-2 rounded-xl flex items-center gap-2.5 transition-colors cursor-pointer ${
                        activeBottomTab === "financeiro"
                          ? "bg-red-800 text-white font-bold"
                          : "text-zinc-400 hover:bg-zinc-900 hover:text-white"
                      }`}
                    >
                      <DollarSign className="w-4 h-4 shrink-0" />
                      <span>Financeiro</span>
                    </button>

                    <button
                      type="button"
                      onClick={() => setActiveBottomTab("graduacoes")}
                      className={`w-full px-3 py-2 rounded-xl flex items-center gap-2.5 transition-colors cursor-pointer ${
                        activeBottomTab === "graduacoes"
                          ? "bg-red-800 text-white font-bold"
                          : "text-zinc-400 hover:bg-zinc-900 hover:text-white"
                      }`}
                    >
                      <Award className="w-4 h-4 shrink-0" />
                      <span>Graduações</span>
                    </button>

                    <button
                      type="button"
                      onClick={() => setActiveBottomTab("relatorios")}
                      className={`w-full px-3 py-2 rounded-xl flex items-center gap-2.5 transition-colors cursor-pointer ${
                        activeBottomTab === "relatorios"
                          ? "bg-red-800 text-white font-bold"
                          : "text-zinc-400 hover:bg-zinc-900 hover:text-white"
                      }`}
                    >
                      <FileText className="w-4 h-4 shrink-0" />
                      <span>Relatórios</span>
                    </button>

                    <button
                      type="button"
                      onClick={() => setActiveBottomTab("eventos")}
                      className={`w-full px-3 py-2 rounded-xl flex items-center gap-2.5 transition-colors cursor-pointer ${
                        activeBottomTab === "eventos"
                          ? "bg-red-800 text-white font-bold"
                          : "text-zinc-400 hover:bg-zinc-900 hover:text-white"
                      }`}
                    >
                      <Trophy className="w-4 h-4 shrink-0" />
                      <span>Eventos</span>
                    </button>

                    <button
                      type="button"
                      onClick={() => setActiveBottomTab("configuracoes")}
                      className={`w-full px-3 py-2 rounded-xl flex items-center gap-2.5 transition-colors cursor-pointer ${
                        activeBottomTab === "configuracoes"
                          ? "bg-red-800 text-white font-bold"
                          : "text-zinc-400 hover:bg-zinc-900 hover:text-white"
                      }`}
                    >
                      <Settings className="w-4 h-4 shrink-0" />
                      <span>Configurações</span>
                    </button>
                  </>
                )}

                <button
                  type="button"
                  onClick={() => setActiveBottomTab("menu")}
                  className={`w-full px-3 py-2 rounded-xl flex items-center gap-2.5 transition-colors cursor-pointer ${
                    activeBottomTab === "menu"
                      ? "bg-red-800 text-white font-bold"
                      : "text-zinc-400 hover:bg-zinc-900 hover:text-white"
                  }`}
                >
                  <User className="w-4 h-4 shrink-0" />
                  <span>{effectiveRole === UserRole.ADMIN ? "Menu & Perfil" : "Meu Perfil"}</span>
                </button>
              </nav>
            </div>

            <div className="pt-3 border-t border-zinc-900 text-left space-y-2">
              <div className="px-2">
                <p className="text-[11px] font-bold text-white truncate">{userProfile?.nome || "Membro"}</p>
                <p className="text-[10px] font-mono text-zinc-500 uppercase">{effectiveRole}</p>
              </div>
              <button
                type="button"
                onClick={() => logout()}
                className="w-full px-3 py-2 rounded-xl bg-zinc-900 hover:bg-red-950/50 border border-zinc-800 text-zinc-300 hover:text-red-300 text-xs font-semibold flex items-center gap-2 transition-colors cursor-pointer"
              >
                <LogOut className="w-3.5 h-3.5" />
                <span>Sair</span>
              </button>
            </div>
          </aside>
        )}

      {/* Main active frame area */}
      <main className={`flex-grow w-full mx-auto px-4 py-4 space-y-4 ${
        effectiveRole !== UserRole.ALUNO ? "max-w-7xl" : "max-w-sm sm:max-w-md md:max-w-xl lg:max-w-4xl xl:max-w-6xl"
      }`}>
        
        {isAdmin && effectiveRole === UserRole.ADMIN && showDocs && (
          <div className="animate-fadeIn">
            <DocumentationView />
          </div>
        )}

        <div className="space-y-4">
          
          {/* TAB 1: INÍCIO */}
          {activeBottomTab === "inicio" && (
            <div className="space-y-4 animate-fadeIn">
              {/* Greetings */}
              <div className="flex items-center justify-between">
                <div className="text-left space-y-0.5">
                  <h3 className="text-sm font-sans font-bold text-zinc-400">Resumo rápido</h3>
                  <h2 className="text-lg font-black font-sans text-white">
                    Olá, <span className="text-red-500 uppercase">{userProfile?.nome || "Administrador"}</span>!
                  </h2>
                </div>
                <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-emerald-950/20 border border-emerald-900/40 text-[9px] text-emerald-400 font-extrabold font-mono uppercase">
                  <span className="w-1.5 h-1.5 rounded-full bg-emerald-500 animate-pulse"></span>
                  ONLINE
                </span>
              </div>

              {/* Install PWA Prompt Banner */}
              <div className="bg-gradient-to-r from-red-950/20 to-neutral-950 border border-zinc-900 p-4 rounded-2xl flex flex-col md:flex-row justify-between items-start md:items-center gap-3">
                <div className="flex items-start gap-2.5">
                  <Smartphone className="w-8 h-8 text-red-500 flex-shrink-0 mt-0.5" />
                  <div className="text-left space-y-0.5">
                    <h4 className="text-xs font-black text-white uppercase tracking-wider">Instalar Aplicativo</h4>
                    <p className="text-[11px] text-zinc-400 leading-normal font-sans">
                      Instale o app da Garra de Águia PG e tenha acesso instantâneo na tela inicial.
                    </p>
                  </div>
                </div>
                <button
                  onClick={() => setPwaModalOpen(true)}
                  className="bg-red-800 hover:bg-red-750 text-white font-black text-[10px] tracking-wider uppercase px-4 py-2 rounded-xl transition-all self-stretch md:self-auto text-center"
                >
                  CONFIGURAR
                </button>
              </div>

              <Dashboard
                activeRole={effectiveRole}
                presencas={presencasExibidasNaAba}
                alunos={alunosExibidosNaAba}
                turmas={turmasExibidasNaAba}
                pagamentos={mensalidadesVisiveis}
                config={config}
                defaultStudent={defaultStudent}
                defaultStudentTurma={defaultStudentTurma}
                setActiveBottomTab={setActiveBottomTab}
                handleStudentCheckin={handleStudentCheckin}
                onSolicitarPresencaComAula={handleSolicitarPresencaComAula}
                studentStatusMsg={studentStatusMsg}
                graduacoes={graduacoes}
                exames={exames}
                produtos={produtos}
                vendas={vendas}
                familias={familias}
                isAdminUser={isAdmin}
                onAbrirCadastroAluno={() => {
                  setEditingAlunoForForm(null);
                  setShowAddForm(true);
                  setActiveBottomTab("alunos");
                }}
                onAbrirPagamentos={() => {
                  setFinanceiroFiltroInicial("TODAS");
                  setFinanceiroSearchInicial("");
                  setActiveBottomTab("financeiro");
                }}
                onAbrirPortalAluno={() => {
                  setActiveRole(UserRole.ALUNO);
                  setActiveBottomTab("inicio");
                }}
                onAprovarPresenca={async (presId) => {
                  await handleDecideCheckin(presId, "APPROVED");
                }}
                onDarBaixaMensalidade={async (pag) => {
                  const registroAtual = pagamentos.find((p) => p.id === pag.id) || pag;
                  if (isMensalidadePaga(registroAtual) || isMensalidadeIsenta(registroAtual)) {
                    return;
                  }
                  const hojeSp = getDataHojeSaoPaulo();
                  const baixada = prepararBaixaPagamento(registroAtual, {
                    dataPagamento: hojeSp,
                    valorPago: obterValorPrevisto(registroAtual),
                    formaPagamento: registroAtual.formaPagamento || "PIX",
                  });
                  await handleSaveMensalidade(baixada);
                }}
                onAbrirFichaAluno={(al) => {
                  setSelectedFichaAluno(al);
                }}
                onIrParaPresencas={(filtro) => {
                  if (filtro) setPresenceFilter(filtro);
                  setActiveBottomTab("presencas");
                }}
                onIrParaFinanceiro={(filtro) => {
                  setFinanceiroFiltroInicial(filtro || "TODAS");
                  setFinanceiroSearchInicial("");
                  setActiveBottomTab("financeiro");
                }}
                onIrParaAulas={(turmaId) => {
                  setTurmaSelecionadaParaGrade(turmaId || "");
                  setActiveBottomTab("aulas");
                }}
              />
            </div>
          )}

          {/* TAB 2: ALUNOS (Matrículas / Quadro de Linha) */}
          {activeBottomTab === "alunos" && effectiveRole !== UserRole.ALUNO && (
            <div className="space-y-4 animate-fadeIn">
              {/* Header and Add button if Admin */}
              <div className="flex items-center justify-between">
                <div className="text-left">
                  <h2 className="text-base font-black font-sans text-white uppercase tracking-wider">
                    {effectiveRole === UserRole.INSTRUTOR ? "Meus Alunos (Turmas Vinculadas)" : "Quadro de Alunos"}
                  </h2>
                  <p className="text-[10px] text-zinc-400">
                    Total de {alunosExibidosNaAba.length} {alunosExibidosNaAba.length === 1 ? "aluno vinculado" : "fichas cadastradas"}
                  </p>
                </div>
                {effectiveRole === UserRole.ADMIN && (
                  <div className="flex gap-2">
                    <button
                      onClick={handleSyncUsersAsAlunosDirect}
                      disabled={isSyncingUsers}
                      className="p-2 py-1.5 bg-amber-500 hover:bg-amber-450 disabled:opacity-50 text-zinc-950 font-black rounded-xl flex items-center gap-1.5 text-[11px] transition-colors uppercase cursor-pointer"
                      id="btn-sync-users-as-alunos"
                      title="Sincronizar usuários da autenticação que não possuem ficha acadêmica"
                    >
                      <RefreshCw className={`w-3.5 h-3.5 text-zinc-950 ${isSyncingUsers ? "animate-spin" : ""}`} />
                      {isSyncingUsers ? "Sincronizando..." : "Sincronizar Usuários"}
                    </button>
                    <button
                      onClick={() => setShowAddForm(!showAddForm)}
                      className="p-2 py-1.5 bg-red-700 hover:bg-red-650 text-white rounded-xl flex items-center gap-1.5 text-[11px] font-bold transition-colors uppercase cursor-pointer"
                    >
                      <Plus className="w-4 h-4 text-white" />
                      Novo Aluno
                    </button>
                  </div>
                )}
              </div>

              {/* Search bar */}
              <div className="relative">
                <input
                  type="text"
                  placeholder="Pesquisar por nome de aluno..."
                  value={searchTerm}
                  onChange={(e) => setSearchTerm(e.target.value)}
                  className="w-full bg-zinc-950 border border-zinc-900 focus:border-red-700 p-3 pr-10 text-xs rounded-xl focus:outline-none text-zinc-200 placeholder-zinc-650"
                />
                <Search className="w-4 h-4 text-zinc-600 absolute right-3.5 top-1/2 -translate-y-1/2" />
              </div>

              {/* Filtros de Aluno por Status operacional & Ordenação */}
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2.5 pt-1">
                <div className="flex flex-wrap items-center gap-1.5">
                  {(["ATIVOS", "INATIVOS", "PENDENTES", "TODOS"] as const).map((fs) => {
                    const isSel = filterStatus === fs;
                    const count = alunosExibidosNaAba.filter((a) => {
                      const norm = (a.status || "").toUpperCase().trim();
                      if (fs === "ATIVOS") return norm === "ATIVO" || norm === "" || !a.status;
                      if (fs === "INATIVOS") return norm === "INATIVO";
                      if (fs === "PENDENTES") return norm === "PENDENTE";
                      return true;
                    }).filter(a => (a?.nome || "").toLowerCase().includes((searchTerm || "").toLowerCase())).length;

                    return (
                      <button
                        key={fs}
                        onClick={() => setFilterStatus(fs)}
                        className={`px-3 py-1.5 rounded-xl border text-[10px] font-mono font-bold transition-all duration-150 flex items-center gap-1.5 cursor-pointer ${
                          isSel
                            ? "bg-red-950/40 text-red-500 border-red-900 shadow-sm animate-fadeIn"
                            : "bg-zinc-950 text-zinc-500 border-zinc-900/60 hover:text-zinc-400"
                        }`}
                      >
                        <span>{fs}</span>
                        <span className={`px-1.5 py-0.2 rounded-md text-[8.5px] font-sans ${
                          isSel ? "bg-red-900/60 text-red-300" : "bg-zinc-900 text-zinc-650"
                        }`}>
                          {count}
                        </span>
                      </button>
                    );
                  })}
                </div>

                <div className="flex items-center gap-1 bg-zinc-950 border border-zinc-900 rounded-xl p-1 text-[10px] font-mono font-bold shrink-0">
                  <span className="text-zinc-500 px-1">Ordem:</span>
                  <button
                    type="button"
                    onClick={() => setOrdemAlunos("AZ")}
                    className={`px-2.5 py-1 rounded-lg transition-colors cursor-pointer ${ordemAlunos === "AZ" ? "bg-red-800 text-white" : "text-zinc-400 hover:text-white"}`}
                  >
                    A–Z
                  </button>
                  <button
                    type="button"
                    onClick={() => setOrdemAlunos("ZA")}
                    className={`px-2.5 py-1 rounded-lg transition-colors cursor-pointer ${ordemAlunos === "ZA" ? "bg-red-800 text-white" : "text-zinc-400 hover:text-white"}`}
                  >
                    Z–A
                  </button>
                </div>
              </div>

              {/* Add Aluno inline modal form */}
              {showAddForm && effectiveRole === UserRole.ADMIN && (
                <div className="bg-[#141414] border border-zinc-900 p-4.5 rounded-2xl text-left space-y-4 animate-fadeIn">
                  <h4 className="text-xs font-black uppercase text-amber-500 tracking-wider">Formulário de Matrícula Regular</h4>
                  
                  <AdminPanel
                    alunos={alunos}
                    turmas={turmas}
                    instrutores={instrutores}
                    pagamentos={pagamentos}
                    config={config}
                    produtos={produtos}
                    vendas={vendas}
                    familias={familias}
                    presencas={presencas}
                    onSaveProduto={handleSaveProduto}
                    onDeleteProduto={handleDeleteProduto}
                    onSaveVenda={handleSaveVenda}
                    onSaveFamilia={handleSaveFamilia}
                    onDeleteFamilia={handleDeleteFamilia}
                    onSaveMensalidade={handleSaveMensalidade}
                    onDeleteMensalidade={handleDeleteMensalidade}
                    onGenerateMensalidadesLote={handleGenerateMensalidadesLote}
                    activeRole={effectiveRole}
                    initialEditAluno={editingAlunoForForm || undefined}
                    onCancelEdit={() => {
                      setEditingAlunoForForm(null);
                      setShowAddForm(false);
                    }}
                    onAddAluno={(newStu) => {
                      handleAddAluno(newStu);
                      setEditingAlunoForForm(null);
                      setShowAddForm(false);
                    }}
                    onDeleteAluno={handleDeleteAluno}
                    onUpdateStatusFinanceiro={handleUpdateStatusFinanceiro}
                    onUpdateConfig={handleUpdateConfig}
                  />
                </div>
              )}

              {/* Student list elements em Grade Bento Premium */}
              <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 gap-4" id="students-bento-grid">
                {alunosFiltradosEOrdenados.length === 0 ? (
                  <p className="col-span-full text-center text-xs text-zinc-550 py-8 font-mono">
                    {effectiveRole === UserRole.INSTRUTOR
                      ? "Nenhum aluno encontrado nas suas turmas com esses filtros."
                      : "Nenhum aluno encontrado com esses filtros."}
                  </p>
                ) : (
                  alunosFiltradosEOrdenados.map(a => (
                    <div 
                      key={a.id}
                      className="bg-zinc-950 border border-zinc-900 rounded-3xl p-5 text-left flex flex-col justify-between gap-4 hover:border-zinc-800 transition-all shadow-md group relative overflow-hidden"
                    >
                      {/* Indicador visual de faixa na rebarba lateral esquerda do cartão para luxo extra! */}
                      <div className={`absolute left-0 top-0 bottom-0 w-1 ${
                        (a.graduacao || "").toLowerCase().includes("preta") ? "bg-black" :
                        (a.graduacao || "").toLowerCase().includes("vermelha") ? "bg-red-600" :
                        (a.graduacao || "").toLowerCase().includes("amarela") ? "bg-yellow-500" :
                        (a.graduacao || "").toLowerCase().includes("azul") ? "bg-blue-600" :
                        (a.graduacao || "").toLowerCase().includes("verde") ? "bg-emerald-600" :
                        (a.graduacao || "").toLowerCase().includes("marrom") ? "bg-amber-800" : "bg-zinc-400"
                      }`} />

                      <div className="flex items-start gap-3.5">
                        {/* Avatar inteligente com cores baseadas na faixa (clique abre Ficha 360) */}
                        <button
                          type="button"
                          onClick={() => setSelectedFichaAluno(a)}
                          title="Abrir Ficha 360 do aluno"
                          className={`w-11 h-11 rounded-2xl flex items-center justify-center text-xs font-black uppercase text-white shadow-inner bg-gradient-to-br from-zinc-900 to-black border-2 shrink-0 cursor-pointer ${
                            (a.graduacao || "").toLowerCase().includes("preta") ? "border-red-650 text-amber-500" :
                            (a.graduacao || "").toLowerCase().includes("vermelha") ? "border-red-650 text-red-500" :
                            (a.graduacao || "").toLowerCase().includes("amarela") ? "border-yellow-500 text-yellow-400" :
                            (a.graduacao || "").toLowerCase().includes("azul") ? "border-blue-500 text-blue-400" :
                            (a.graduacao || "").toLowerCase().includes("verde") ? "border-emerald-500 text-emerald-400" :
                            (a.graduacao || "").toLowerCase().includes("marrom") ? "border-amber-750 text-amber-600" : "border-zinc-700 text-zinc-300"
                          }`}
                        >
                          {a.nome?.substring(0, 2)}
                        </button>

                        <div className="leading-tight text-left space-y-1.5 flex-1 min-w-0">
                          <button
                            type="button"
                            onClick={() => setSelectedFichaAluno(a)}
                            title="Abrir Ficha 360 do aluno"
                            className="text-[12.5px] font-extrabold text-white uppercase tracking-wide group-hover:text-amber-500 hover:underline transition-colors leading-snug truncate block max-w-full text-left cursor-pointer"
                          >
                            {a.nome}
                          </button>
                          <div className="flex flex-wrap gap-1">
                            <span className="inline-flex py-0.5 px-2 rounded-md bg-zinc-900 text-[8.5px] font-bold text-amber-400 border border-zinc-800 font-mono">
                              🥋 {a.graduacao ? a.graduacao : "BRANCA"}
                            </span>
                            {effectiveRole === UserRole.ADMIN && (
                              <span className={`inline-flex px-2 py-0.5 rounded-md text-[8.5px] uppercase font-bold leading-none border font-mono ${
                                a.statusFinanceiro === "Em Dia" ? "bg-emerald-[#1c2e22]/50 text-emerald-400 border-emerald-900/40" :
                                a.statusFinanceiro === "Atrasado" ? "bg-red-[#331818]/50 text-red-500 border-red-900/40" : "bg-zinc-900 text-zinc-400 border-zinc-805"
                              }`}>
                                {a.statusFinanceiro}
                              </span>
                            )}
                          </div>
                        </div>
                      </div>

                      {/* Dados adicionais com rótulo minimalista */}
                      <div className="space-y-1 text-[11px] font-sans text-zinc-400 border-t border-zinc-900/60 pt-3">
                        <div className="font-mono text-zinc-550 text-[10px] flex flex-col sm:flex-row sm:justify-between gap-1">
                          <span>Modalidade: <strong className="text-zinc-300">{a.modalidade || "Kung Fu"}</strong></span>
                          <span>Celular: <strong className="text-zinc-400">{a.celular || "-"}</strong></span>
                        </div>
                        {effectiveRole === UserRole.ADMIN && a.endereco && (
                          <p className="text-zinc-400 flex items-center gap-1.5 leading-snug mt-1 text-[10px]">
                            <span className="text-zinc-555 shrink-0">📍</span>
                            <span className="truncate">{a.endereco}</span>
                          </p>
                        )}
                      </div>

                      {/* Ações do Card por papel */}
                      <div className="flex flex-wrap gap-1 mt-1 border-t border-zinc-900/60 pt-3">
                        <button
                          onClick={() => setSelectedFichaAluno(a)}
                          className="flex-1 min-w-[55px] text-zinc-350 hover:text-white hover:bg-zinc-900 duration-150 p-2 text-[10px] font-black uppercase bg-zinc-900 rounded-xl border border-zinc-850 cursor-pointer text-center"
                        >
                          Ficha
                        </button>
                        {effectiveRole === UserRole.ADMIN && (
                          <>
                            <button
                              onClick={() => {
                                setAlunoSelecionadoExame(a);
                                setExameGradPretendida(a.graduacao || "Preparatória - Branca");
                                setExameData(new Date().toISOString().split("T")[0]);
                                setExameNotaTec(8);
                                setExameNotaTeor(8);
                                setExameAvaliador("Professor Décio");
                                setExameStatus("Aprovado");
                                setExameObs("");
                              }}
                              className="flex-1 min-w-[55px] text-amber-500 hover:text-amber-400 hover:bg-amber-950/40 duration-150 p-2 text-[10px] font-black uppercase bg-amber-950/20 rounded-xl border border-amber-900/30 cursor-pointer text-center"
                            >
                              Exame
                            </button>
                            <button
                              onClick={() => {
                                setEditingAlunoForForm(a);
                                setShowAddForm(true);
                                setTimeout(() => {
                                  const formElement = document.getElementById("btn-sync-users-as-alunos") || document.getElementById("form-add-aluno");
                                  if (formElement) {
                                    formElement.scrollIntoView({ behavior: "smooth" });
                                  }
                                }, 100);
                              }}
                              className="flex-1 min-w-[55px] text-blue-500 hover:text-blue-400 hover:bg-blue-955/40 duration-150 p-2 text-[10px] font-black uppercase bg-blue-900 rounded-xl border border-blue-900/30 cursor-pointer text-center"
                            >
                              Editar
                            </button>
                            <button
                              onClick={() => {
                                if (confirm(`Tem certeza de que deseja INATIVAR o aluno ${a.nome}? O acesso será suspenso, mas seu histórico completo (mensalidades, presenças, exames e graduações) permanecerá preservado.`)) {
                                  handleDeleteAluno(a.id);
                                }
                              }}
                              className="text-red-500 hover:text-red-400 hover:bg-red-955/40 duration-150 p-2 text-[10px] font-black uppercase bg-red-900 rounded-xl border border-red-900/30 cursor-pointer text-center"
                            >
                              Excluir
                            </button>
                          </>
                        )}
                      </div>
                    </div>
                  ))
                )}
              </div>

              {/* Modal de Lançamento de Exame de Faixa Real no Firestore */}
              {alunoSelecionadoExame && (
                <div className="fixed inset-0 bg-black/80 backdrop-blur-sm z-50 flex items-center justify-center p-4">
                  <div className="bg-zinc-950 border border-zinc-900 rounded-3xl p-6 max-w-sm w-full space-y-4 text-left animate-fadeIn">
                    <div className="flex justify-between items-center border-b border-zinc-900 pb-3">
                      <div>
                        <h4 className="text-xs font-black uppercase text-amber-500 tracking-wider">Lançar Exame de Faixa</h4>
                        <p className="text-[10px] text-zinc-400 font-mono">Aluno: {alunoSelecionadoExame.nome}</p>
                      </div>
                      <button
                        onClick={() => setAlunoSelecionadoExame(null)}
                        className="text-zinc-500 hover:text-white font-extrabold text-[10px] uppercase font-mono"
                      >
                        [Fechar]
                      </button>
                    </div>

                    <div className="space-y-2.5 text-xs">
                      <div>
                        <label className="block text-[9px] uppercase font-mono font-bold text-zinc-500 mb-1">Nova Faixa Pretendida</label>
                        <select
                          value={exameGradPretendida}
                          onChange={(e) => setExameGradPretendida(e.target.value)}
                          className="w-full bg-zinc-900 border border-zinc-800 p-2 rounded-lg focus:border-red-700 outline-none text-white font-mono text-[11px]"
                        >
                          {(() => {
                            const studentMods: string[] = [];
                            const rawModStr = alunoSelecionadoExame.modalidade || "";
                            const rawModsArr = alunoSelecionadoExame.modalidades || [];
                            
                            // Parse modalities
                            const list = rawModsArr.length > 0 
                              ? rawModsArr 
                              : rawModStr.split(",").map((x: string) => x.trim()).filter(Boolean);
                              
                            const normalized = list.map((m: string) => {
                              if (m.toLowerCase().includes("tai chi") || m.toLowerCase().includes("taichi")) return "Tai Chi Chuan";
                              if (m.toLowerCase().includes("boxe") || m.toLowerCase().includes("sanda")) return "Boxe Chinês";
                              return "Kung Fu";
                            });

                            const uniqueMods = Array.from(new Set(normalized.length > 0 ? normalized : ["Kung Fu"]));

                            const gradsByMod = (m: string) => {
                              if (m === "Kung Fu") {
                                return [
                                  "Preparatória - Branca",
                                  "1ª Fase - Branca Ponta Amarela",
                                  "2ª Fase - Branca Ponta Verde",
                                  "3ª Fase - Verde",
                                  "4ª Fase - Verde Ponta Marrom",
                                  "5ª Fase - Marrom",
                                  "6ª Fase - Marrom Ponta Preta",
                                  "7ª Fase - Preta",
                                  "1º Dhuen - Preta",
                                  "2º Dhuen - Preta",
                                  "3º Dhuen - Preta",
                                  "4º Dhuen - Preta",
                                  "5º Dhuen - Preta",
                                  "6º Dhuen - Preta",
                                  "7º Dhuen - Preta",
                                  "8º Dhuen - Preta",
                                  "9º Dhuen - Preta"
                                ];
                              }
                              if (m === "Tai Chi Chuan") {
                                return [
                                  "Preparatória - Branca",
                                  "1ª Fase - Branca Ponta Amarela",
                                  "2ª Fase - Branca Ponta Verde",
                                  "3ª Fase - Verde"
                                ];
                              }
                              if (m === "Boxe Chinês") {
                                return [
                                  "Preparatória - Branca",
                                  "1ª Fase - Laranja",
                                  "2ª Fase - Vermelha",
                                  "3ª Fase - Azul",
                                  "4ª Fase - Marrom",
                                  "5ª Fase - Preta"
                                ];
                              }
                              return ["Preparatória - Branca"];
                            };

                            const allOptions = Array.from(new Set(
                              (uniqueMods as string[]).flatMap((m: string) => gradsByMod(m))
                            ));

                            return allOptions.map(opt => (
                              <option key={opt} value={opt}>{opt}</option>
                            ));
                          })()}
                        </select>
                      </div>

                      <div className="grid grid-cols-2 gap-2">
                        <div>
                          <label className="block text-[9px] uppercase font-mono font-bold text-zinc-500 mb-1">Nota Téc. (0-10)</label>
                          <input
                            type="number"
                            min="0"
                            max="10"
                            step="0.1"
                            value={exameNotaTec}
                            onChange={(e) => setExameNotaTec(parseFloat(e.target.value) || 0)}
                            className="w-full bg-zinc-900 border border-zinc-800 p-2 rounded-lg focus:border-red-700 outline-none text-white font-mono text-[11px]"
                          />
                        </div>
                        <div>
                          <label className="block text-[9px] uppercase font-mono font-bold text-zinc-500 mb-1">Nota Teor. (0-10)</label>
                          <input
                            type="number"
                            min="0"
                            max="10"
                            step="0.1"
                            value={exameNotaTeor}
                            onChange={(e) => setExameNotaTeor(parseFloat(e.target.value) || 0)}
                            className="w-full bg-zinc-900 border border-zinc-800 p-2 rounded-lg focus:border-red-700 outline-none text-white font-mono text-[11px]"
                          />
                        </div>
                      </div>

                      <div className="grid grid-cols-2 gap-2">
                        <div>
                          <label className="block text-[9px] uppercase font-mono font-bold text-zinc-500 mb-1">Data Exame</label>
                          <input
                            type="date"
                            value={exameData}
                            onChange={(e) => setExameData(e.target.value)}
                            className="w-full bg-zinc-900 border border-zinc-800 p-2 rounded-lg focus:border-red-700 outline-none text-white font-mono text-[11px]"
                          />
                        </div>
                        <div>
                          <label className="block text-[9px] uppercase font-mono font-bold text-zinc-500 mb-1">Resultado</label>
                          <select
                            value={exameStatus}
                            onChange={(e) => setExameStatus(e.target.value as any)}
                            className="w-full bg-zinc-900 border border-zinc-800 p-2 rounded-lg focus:border-red-700 outline-none text-white font-mono text-[11px]"
                          >
                            <option value="Aprovado">Aprovado (Promover)</option>
                            <option value="Reprovado">Reprovado</option>
                            <option value="Pendente">Pendente / Agendado</option>
                          </select>
                        </div>
                      </div>

                      <div>
                        <label className="block text-[9px] uppercase font-mono font-bold text-zinc-500 mb-1">Avaliador</label>
                        <input
                          type="text"
                          value={exameAvaliador}
                          onChange={(e) => setExameAvaliador(e.target.value)}
                          className="w-full bg-zinc-900 border border-zinc-800 p-2 rounded-lg focus:border-red-700 outline-none text-white font-mono text-[11px]"
                        />
                      </div>

                      <div>
                        <label className="block text-[9px] uppercase font-mono font-bold text-zinc-500 mb-1">Observações Gerais</label>
                        <textarea
                          rows={1.5}
                          value={exameObs}
                          onChange={(e) => setExameObs(e.target.value)}
                          className="w-full bg-zinc-900 border border-zinc-800 p-2 rounded-lg focus:border-red-700 outline-none text-white font-mono text-[11px] resize-none"
                          placeholder="Manejo das posturas..."
                        />
                      </div>
                    </div>

                    <div className="flex gap-2 pt-1.5">
                      <button
                        onClick={() => setAlunoSelecionadoExame(null)}
                        className="flex-1 p-2 bg-zinc-900 hover:bg-zinc-800 border border-zinc-800 text-zinc-405 rounded-xl font-bold uppercase transition-colors text-[10px] text-center"
                      >
                        Cancelar
                      </button>
                      <button
                        onClick={async () => {
                          const dataObj = {
                            graduacaoPretendida: exameGradPretendida,
                            dataExame: exameData,
                            notaTecnica: exameNotaTec,
                            notaTeorica: exameNotaTeor,
                            avaliador: exameAvaliador,
                            resultado: exameStatus,
                            observacoes: exameObs
                          };
                          await handleSaveExame(dataObj, alunoSelecionadoExame);
                          setAlunoSelecionadoExame(null);
                        }}
                        className="flex-1 p-2 bg-red-700 hover:bg-red-650 text-white rounded-xl font-black uppercase transition-colors text-[10px] text-center"
                      >
                        Gravar
                      </button>
                    </div>
                  </div>
                </div>
              )}
            </div>
          )}

          {/* TAB: AULAS (GRADE) & CHAMADA INTELIGENTE (Admin / Instrutor) */}
          {activeBottomTab === "aulas" && effectiveRole !== UserRole.ALUNO && (
            <AulasGradeChamada
              alunos={alunosExibidosNaAba}
              turmas={turmasExibidasNaAba}
              presencas={presencasExibidasNaAba}
              activeRole={effectiveRole}
              initialTurmaId={turmaSelecionadaParaGrade}
              onRegistrarPresencaAula={handleRegistrarPresencaAula}
              onDecideCheckin={handleDecideCheckin}
              onDecideCheckinBatch={handleDecideCheckinBatch}
              onSalvarChamadaEmLote={handleSalvarChamadaEmLote}
              onAbrirFichaAluno={(al) => setSelectedFichaAluno(al)}
              onIrParaHomologacao={(filtro) => {
                if (filtro) setPresenceFilter(filtro);
                setActiveBottomTab("presencas");
              }}
            />
          )}

          {/* TAB 3: PRESENÇAS */}
          {activeBottomTab === "presencas" && (
            <Presencas
              activeRole={effectiveRole}
              presenceFilter={presenceFilter}
              setPresenceFilter={setPresenceFilter}
              presencas={presencasExibidasNaAba}
              alunos={alunosExibidosNaAba}
              turmas={turmasExibidasNaAba}
              graduacoes={graduacoes}
              selectedCheckinDate={selectedCheckinDate}
              setSelectedCheckinDate={setSelectedCheckinDate}
              studentStatusMsg={studentStatusMsg}
              handleStudentCheckin={handleStudentCheckin}
              handleDecideCheckin={handleDecideCheckin}
              onDecideCheckinBatch={handleDecideCheckinBatch}
              onSalvarChamadaEmLote={handleSalvarChamadaEmLote}
              handleAddPresenca={handleAddPresenca}
              handleUpdateGraduacao={handleUpdateGraduacao}
              defaultStudent={defaultStudent}
              defaultStudentTurma={defaultStudentTurma}
              pagamentos={mensalidadesVisiveis}
              handleSolicitarPresenca={handleSolicitarPresenca}
              handleSolicitarPresencaComAula={handleSolicitarPresencaComAula}
              onUpdatePresenca={handleUpdatePresenca}
              onAbrirAulasGrade={() => setActiveBottomTab("aulas")}
              onAbrirFichaAluno={(al) => setSelectedFichaAluno(al)}
              chavePix={config.chavePix}
            />
          )}

          {/* TAB: FINANCEIRO (EXCLUSIVO ADMIN) */}
          {activeBottomTab === "financeiro" && effectiveRole === UserRole.ADMIN && (
            <div className="space-y-4 animate-fadeIn text-left">
              <div className="bg-zinc-950 border border-zinc-900 p-4 rounded-2xl flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div>
                  <h2 className="text-sm font-black text-white uppercase tracking-wider flex items-center gap-2">
                    <DollarSign className="w-4 h-4 text-amber-500" />
                    Financeiro, Mensalidades &amp; Pagamentos
                  </h2>
                  <p className="text-[11px] text-zinc-400">
                    Controle de mensalidades, lançamentos manuais, geração em lote, vendas e planos familiares.
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => setActiveBottomTab("relatorios")}
                  className="px-3 py-2 rounded-xl bg-zinc-900 hover:bg-zinc-800 border border-zinc-800 text-[11px] font-bold text-amber-400 shrink-0 cursor-pointer transition-colors"
                >
                  Abrir Todos os Relatórios
                </button>
              </div>

              <div className="bg-zinc-950 border border-zinc-900 p-4 rounded-3xl">
                <AdminPanel
                  alunos={alunos}
                  turmas={turmas}
                  instrutores={instrutores}
                  pagamentos={pagamentos}
                  config={config}
                  produtos={produtos}
                  vendas={vendas}
                  familias={familias}
                  presencas={presencas}
                  onSaveProduto={handleSaveProduto}
                  onDeleteProduto={handleDeleteProduto}
                  onSaveVenda={handleSaveVenda}
                  onSaveFamilia={handleSaveFamilia}
                  onDeleteFamilia={handleDeleteFamilia}
                  onSaveMensalidade={handleSaveMensalidade}
                  onDeleteMensalidade={handleDeleteMensalidade}
                  onGenerateMensalidadesLote={handleGenerateMensalidadesLote}
                  onGerarLembretes3Dias={handleGerarLembretes3Dias}
                  onRegistrarCobrancaWhatsApp={handleRegistrarCobrancaWhatsApp}
                  onConciliarPix={handleConciliarPix}
                  activeRole={effectiveRole}
                  onAddAluno={handleAddAluno}
                  onDeleteAluno={handleDeleteAluno}
                  onUpdateStatusFinanceiro={handleUpdateStatusFinanceiro}
                  onSaveInstrutor={handleSaveInstrutor}
                  onDeleteInstrutor={handleDeleteInstrutor}
                  onUpdateTurma={handleUpdateTurmaInstrutor}
                  onUpdateConfig={(newCfg) => {
                    handleUpdateConfig(newCfg);
                    alert("Configurações atualizadas!");
                  }}
                  initialTab="financeiro"
                  initialFiltroFinanceiro={financeiroFiltroInicial}
                  initialSearchFinanceiro={financeiroSearchInicial}
                  onAbrirFichaAluno={(al) => setSelectedFichaAluno(al)}
                />
              </div>
            </div>
          )}

          {/* TAB: GRADUAÇÕES & EXAMES (EXCLUSIVO ADMIN) */}
          {activeBottomTab === "graduacoes" && effectiveRole === UserRole.ADMIN && (
            <div className="space-y-4 animate-fadeIn text-left">
              <div className="bg-zinc-950 border border-zinc-900 p-4 rounded-2xl flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div>
                  <h2 className="text-sm font-black text-white uppercase tracking-wider flex items-center gap-2">
                    <Award className="w-4 h-4 text-amber-500" />
                    Graduações, Faixas &amp; Exames Oficiais
                  </h2>
                  <p className="text-[11px] text-zinc-400">
                    Consulte progressões por modalidade, histórico de exames e acesse o lançamento de avaliações.
                  </p>
                </div>
                <div className="flex flex-wrap gap-2">
                  <button
                    type="button"
                    onClick={() => setActiveBottomTab("alunos")}
                    className="px-3 py-2 rounded-xl bg-red-800 hover:bg-red-700 text-white text-[11px] font-bold cursor-pointer transition-colors"
                  >
                    Registrar Exame por Aluno
                  </button>
                  <button
                    type="button"
                    onClick={() => setActiveBottomTab("presencas")}
                    className="px-3 py-2 rounded-xl bg-zinc-900 hover:bg-zinc-800 border border-zinc-800 text-amber-400 text-[11px] font-bold cursor-pointer transition-colors"
                  >
                    Banca Examinadora
                  </button>
                </div>
              </div>

              <Relatorios
                pagamentos={pagamentos}
                handleCopyPixKey={handleCopyPixKey}
                alunos={alunos}
                turmas={turmas}
                presencas={presencas}
                produtos={produtos}
                vendas={vendas}
                familias={familias}
                activeRole={effectiveRole}
                alunoModalidades={alunoModalidades}
                exames={exames}
                initialReport="graduacoes_exames"
              />
            </div>
          )}

          {/* TAB 4: RELATÓRIOS (ADMIN) ou MINHAS MENSALIDADES (ALUNO) */}
          {activeBottomTab === "relatorios" && effectiveRole === UserRole.ADMIN && (
            <Relatorios
              pagamentos={pagamentos}
              handleCopyPixKey={handleCopyPixKey}
              alunos={alunos}
              turmas={turmas}
              presencas={presencas}
              produtos={produtos}
              vendas={vendas}
              familias={familias}
              activeRole={effectiveRole}
              alunoModalidades={alunoModalidades}
              exames={exames}
            />
          )}

          {activeBottomTab === "relatorios" && effectiveRole === UserRole.ALUNO && (
            <div className="space-y-4 animate-fadeIn text-left" id="aluno-minhas-mensalidades">
              <div className="bg-zinc-950 border border-zinc-900 rounded-3xl p-5 space-y-4">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-zinc-900 pb-3">
                  <div>
                    <span className="text-[10px] font-mono uppercase tracking-widest text-amber-500 font-bold block">
                      Portal Financeiro do Aluno
                    </span>
                    <h2 className="text-base font-black text-white">Minhas Mensalidades</h2>
                    <p className="text-xs text-zinc-400">
                      Competências (MM/AAAA), vencimentos e chave Pix oficial da academia.
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={handleCopyPixKey}
                    className="min-h-[40px] px-4 py-2 rounded-xl bg-emerald-700 hover:bg-emerald-600 text-white text-xs font-black uppercase tracking-wider cursor-pointer shrink-0 transition-colors"
                  >
                    Copiar Chave Pix
                  </button>
                </div>

                {(() => {
                  const hojeSp = getDataHojeSaoPaulo();
                  const ordenadas = [...mensalidadesVisiveis].sort((a, b) =>
                    obterDataVencimento(b).localeCompare(obterDataVencimento(a))
                  );
                  const pagasCount = ordenadas.filter((p) => isMensalidadePaga(p)).length;
                  const vencidasCount = ordenadas.filter(
                    (p) => !isMensalidadePaga(p) && !isMensalidadeIsenta(p) && obterDataVencimento(p) < hojeSp
                  ).length;
                  const abertasCount = ordenadas.filter(
                    (p) => !isMensalidadePaga(p) && !isMensalidadeIsenta(p) && obterDataVencimento(p) >= hojeSp
                  ).length;

                  return (
                    <>
                      <div className="grid grid-cols-3 gap-2.5 font-mono text-center">
                        <div className="bg-emerald-950/20 border border-emerald-900/50 rounded-2xl p-3">
                          <span className="text-[10px] uppercase text-zinc-400 block">Pagas</span>
                          <span className="text-lg font-black text-emerald-400">{pagasCount}</span>
                        </div>
                        <div className="bg-amber-950/20 border border-amber-900/50 rounded-2xl p-3">
                          <span className="text-[10px] uppercase text-zinc-400 block">A Vencer</span>
                          <span className="text-lg font-black text-amber-400">{abertasCount}</span>
                        </div>
                        <div className="bg-rose-950/20 border border-rose-900/50 rounded-2xl p-3">
                          <span className="text-[10px] uppercase text-zinc-400 block">Vencidas</span>
                          <span className="text-lg font-black text-rose-400">{vencidasCount}</span>
                        </div>
                      </div>

                      {ordenadas.length === 0 ? (
                        <p className="text-xs text-zinc-400 font-mono text-center py-6 bg-black/40 border border-zinc-900 rounded-2xl">
                          Nenhuma mensalidade registrada para a sua matrícula até o momento.
                        </p>
                      ) : (
                        <div className="space-y-2.5">
                          {ordenadas.map((pag) => {
                            const sit = classificarSituacaoMensalidade(pag, hojeSp);
                            const comp = obterCompetencia(pag) || "-";
                            const venc = obterDataVencimento(pag);
                            const dtPag = obterDataPagamento(pag);
                            const valPrev = obterValorPrevisto(pag);
                            const valPago = obterValorPago(pag);
                            return (
                              <div
                                key={pag.id}
                                className="p-3.5 rounded-2xl bg-black/60 border border-zinc-900 flex flex-col sm:flex-row sm:items-center justify-between gap-2.5"
                              >
                                <div className="space-y-0.5">
                                  <div className="flex items-center gap-2 flex-wrap">
                                    <span className="text-xs font-black text-white font-mono">
                                      Comp. {comp}
                                    </span>
                                    <span
                                      className={`px-2 py-0.5 rounded-md text-[10px] font-mono font-bold border ${
                                        sit.isPago
                                          ? "bg-emerald-950/60 border-emerald-800 text-emerald-300"
                                          : sit.isVencida
                                          ? "bg-rose-950/60 border-rose-800 text-rose-300"
                                          : sit.isIsento
                                          ? "bg-zinc-900 border-zinc-700 text-zinc-300"
                                          : "bg-amber-950/60 border-amber-800 text-amber-300"
                                      }`}
                                    >
                                      {sit.label}
                                    </span>
                                  </div>
                                  <p className="text-[11px] font-mono text-zinc-400">
                                    Vencimento: {venc ? formatarDataBR(venc) : "-"}
                                    {dtPag ? ` · Pago em ${formatarDataBR(dtPag)}` : ""}
                                    {pag.formaPagamento && sit.isPago ? ` (${pag.formaPagamento})` : ""}
                                  </p>
                                </div>
                                <div className="text-left sm:text-right font-mono">
                                  <span className="text-sm font-black text-white block">
                                    R$ {(sit.isPago ? valPago : valPrev).toFixed(2)}
                                  </span>
                                  {pag.desconto && pag.desconto > 0 ? (
                                    <span className="text-[10px] text-emerald-400">
                                      Desc. família: R$ {Number(pag.desconto).toFixed(2)}
                                    </span>
                                  ) : null}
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
            </div>
          )}

          {/* TAB: EVENTOS & MURAL OFICIAL (EXCLUSIVO ADMIN) */}
          {activeBottomTab === "eventos" && effectiveRole === UserRole.ADMIN && (
            <div className="space-y-4 animate-fadeIn text-left">
              <div className="bg-zinc-950 border border-zinc-900 p-4 rounded-2xl flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div>
                  <h2 className="text-sm font-black text-white uppercase tracking-wider flex items-center gap-2">
                    <Trophy className="w-4 h-4 text-amber-500" />
                    Eventos, Exames &amp; Mural da Associação
                  </h2>
                  <p className="text-[11px] text-zinc-400">
                    Comunicados gerais, cronograma oficial de exames e acesso rápido à grade semanal.
                  </p>
                </div>
                <div className="flex flex-wrap gap-2">
                  <button
                    type="button"
                    onClick={() => setActiveBottomTab("aulas")}
                    className="px-3 py-2 rounded-xl bg-zinc-900 hover:bg-zinc-800 border border-zinc-800 text-amber-400 text-[11px] font-bold cursor-pointer transition-colors"
                  >
                    Abrir Grade de Aulas
                  </button>
                  <button
                    type="button"
                    onClick={() => setActiveBottomTab("configuracoes")}
                    className="px-3 py-2 rounded-xl bg-red-800 hover:bg-red-700 text-white text-[11px] font-bold cursor-pointer transition-colors"
                  >
                    Editar Mural nas Config.
                  </button>
                </div>
              </div>

              <div className="bg-zinc-950 border border-zinc-900 rounded-2xl p-4 space-y-2">
                <div className="flex items-center gap-2 text-amber-500 text-xs font-black uppercase tracking-wider">
                  <Megaphone className="w-4 h-4" />
                  <span>Mural de Avisos Oficiais</span>
                </div>
                <p className="text-xs text-zinc-200 leading-relaxed bg-black/50 border border-zinc-900 rounded-xl p-3">
                  {config.avisoMural || "Nenhum comunicado oficial publicado no mural no momento."}
                </p>
              </div>

              <div className="bg-zinc-950 border border-zinc-900 rounded-2xl p-4 space-y-3">
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-2 text-white text-xs font-black uppercase tracking-wider">
                    <Calendar className="w-4 h-4 text-red-500" />
                    <span>Exames &amp; Promoções Registrados ({exames.length})</span>
                  </div>
                  <button
                    type="button"
                    onClick={() => setActiveBottomTab("graduacoes")}
                    className="text-[11px] font-bold text-amber-400 hover:underline cursor-pointer"
                  >
                    Ver painel de Graduações
                  </button>
                </div>

                {exames.length === 0 ? (
                  <p className="text-xs text-zinc-500 py-6 text-center">
                    Nenhum exame cadastrado até o momento. Os exames registrados na ficha dos alunos aparecem aqui automaticamente.
                  </p>
                ) : (
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-2.5">
                    {[...exames]
                      .sort((a, b) => (b.dataExame || "").localeCompare(a.dataExame || ""))
                      .slice(0, 20)
                      .map((ex) => (
                        <div key={ex.id} className="bg-black/60 border border-zinc-900 rounded-xl p-3 flex items-start justify-between gap-3">
                          <div className="space-y-0.5 min-w-0">
                            <p className="text-xs font-bold text-white truncate">{ex.alunoNome}</p>
                            <p className="text-[11px] text-amber-400 font-semibold">
                              {ex.modalidade || "Kung Fu"} • {ex.graduacaoPretendida}
                            </p>
                            <p className="text-[10px] text-zinc-400">
                              Data: {ex.dataExame || "-"} • Avaliador: {ex.avaliador || "Banca"}
                            </p>
                          </div>
                          <span className={`text-[10px] font-bold px-2 py-0.5 rounded-md border shrink-0 ${
                            ex.resultado === "Aprovado"
                              ? "bg-emerald-950/60 border-emerald-800 text-emerald-400"
                              : ex.resultado === "Reprovado"
                              ? "bg-red-950/60 border-red-800 text-red-400"
                              : "bg-amber-950/60 border-amber-800 text-amber-400"
                          }`}>
                            {ex.resultado}
                          </span>
                        </div>
                      ))}
                  </div>
                )}
              </div>
            </div>
          )}

          {/* TAB: CONFIGURAÇÕES DO SISTEMA (ADMIN ONLY) */}
          {activeBottomTab === "configuracoes" && effectiveRole === UserRole.ADMIN && (
            <div className="bg-zinc-950 border border-zinc-900 p-4 space-y-4 rounded-3xl text-left animate-fadeIn">
              <div className="flex items-center justify-between gap-2 text-amber-500">
                <div className="flex items-center gap-2">
                  <Settings className="w-4.5 h-4.5 text-red-550" />
                  <span className="text-xs font-black uppercase tracking-wider">Configurações do Sistema</span>
                </div>
                <span className="text-[10px] font-mono text-zinc-500">{APP_VERSION_LABEL}</span>
              </div>
              <AdminPanel
                alunos={alunos}
                turmas={turmas}
                instrutores={instrutores}
                pagamentos={pagamentos}
                config={config}
                produtos={produtos}
                vendas={vendas}
                familias={familias}
                presencas={presencas}
                onSaveProduto={handleSaveProduto}
                onDeleteProduto={handleDeleteProduto}
                onSaveVenda={handleSaveVenda}
                onSaveFamilia={handleSaveFamilia}
                onDeleteFamilia={handleDeleteFamilia}
                onSaveMensalidade={handleSaveMensalidade}
                onDeleteMensalidade={handleDeleteMensalidade}
                onGenerateMensalidadesLote={handleGenerateMensalidadesLote}
                activeRole={effectiveRole}
                onAddAluno={handleAddAluno}
                onDeleteAluno={handleDeleteAluno}
                onUpdateStatusFinanceiro={handleUpdateStatusFinanceiro}
                onSaveInstrutor={handleSaveInstrutor}
                onDeleteInstrutor={handleDeleteInstrutor}
                onUpdateTurma={handleUpdateTurmaInstrutor}
                onUpdateConfig={(newCfg) => {
                  handleUpdateConfig(newCfg);
                  alert("Configurações atualizadas!");
                }}
                initialTab="configuracoes"
              />
            </div>
          )}

          {/* TAB 5: MENU (Meu Perfil, Settings, System Audit) */}
          {activeBottomTab === "menu" && (
            <div className="space-y-4 animate-fadeIn">
              <Perfil
                user={user}
                userProfile={userProfile}
                activeRole={effectiveRole}
                sendPasswordReset={sendPasswordReset}
                logout={logout}
                onUpdateCadastro={handleUpdateCadastroProfile}
                alunoFicha={effectiveRole === UserRole.ALUNO ? defaultStudent : undefined}
              />

              {/* Global Config Settings Form ONLY if ADMIN */}
              {effectiveRole === UserRole.ADMIN && (
                <div className="bg-zinc-950 border border-zinc-900 p-4 space-y-4 rounded-3xl text-left">
                  <div className="flex items-center justify-between gap-2 text-amber-500">
                    <div className="flex items-center gap-2">
                      <Settings className="w-4.5 h-4.5 text-red-550" />
                      <span className="text-xs font-black uppercase tracking-wider">Configurações do Sistema</span>
                    </div>
                    <span className="text-[10px] font-mono text-zinc-500">{APP_VERSION_LABEL}</span>
                  </div>
                  <AdminPanel
                    alunos={alunos}
                    turmas={turmas}
                    instrutores={instrutores}
                    pagamentos={pagamentos}
                    config={config}
                    produtos={produtos}
                    vendas={vendas}
                    familias={familias}
                    presencas={presencas}
                    onSaveProduto={handleSaveProduto}
                    onDeleteProduto={handleDeleteProduto}
                    onSaveVenda={handleSaveVenda}
                    onSaveFamilia={handleSaveFamilia}
                    onDeleteFamilia={handleDeleteFamilia}
                    onSaveMensalidade={handleSaveMensalidade}
                    onDeleteMensalidade={handleDeleteMensalidade}
                    onGenerateMensalidadesLote={handleGenerateMensalidadesLote}
                    onGerarLembretes3Dias={handleGerarLembretes3Dias}
                    onRegistrarCobrancaWhatsApp={handleRegistrarCobrancaWhatsApp}
                    onConciliarPix={handleConciliarPix}
                    activeRole={effectiveRole}
                    onAddAluno={handleAddAluno}
                    onDeleteAluno={handleDeleteAluno}
                    onUpdateStatusFinanceiro={handleUpdateStatusFinanceiro}
                    onSaveInstrutor={handleSaveInstrutor}
                    onDeleteInstrutor={handleDeleteInstrutor}
                    onUpdateTurma={handleUpdateTurmaInstrutor}
                    onUpdateConfig={(newCfg) => {
                      handleUpdateConfig(newCfg);
                      alert("Configurações atualizadas!");
                    }}
                    onAbrirFichaAluno={(al) => setSelectedFichaAluno(al)}
                  />
                </div>
              )}
            </div>
          )}

        </div>

        {/* Modal Global de Ficha 360 do Aluno (acessível de Alunos, Financeiro, Presenças e Central do Dia) */}
        {selectedFichaAluno && (
          <FichaAlunoModal
            aluno={alunos.find(a => a.id === selectedFichaAluno.id) || selectedFichaAluno}
            presencas={presencasExibidasNaAba}
            pagamentos={mensalidadesVisiveis}
            graduacoes={graduacoes}
            exames={exames}
            turmas={effectiveRole === UserRole.INSTRUTOR ? turmasDoInstrutor : turmas}
            config={config}
            alunoModalidades={alunoModalidades}
            canManage={effectiveRole !== UserRole.ALUNO}
            hideFinanceiro={effectiveRole === UserRole.INSTRUTOR}
            onDarBaixaMensalidade={handleDarBaixaMensalidadeFicha}
            onMudarTurma={handleMudarTurmaAluno}
            onEnviarMensagemAviso={handleEnviarMensagemAluno}
            onAprovarPresenca={async (presId) => {
              await handleDecideCheckin(presId, "APPROVED");
            }}
            onClose={() => setSelectedFichaAluno(null)}
          />
        )}

        <div className="pt-4 pb-1 text-center text-[10px] font-mono text-zinc-600">
          © 2026 Academia Garra de Águia Praia Grande · {APP_VERSION_LABEL}
        </div>
      </main>
      </div>

      {/* Persistent Bottom Fixed Navigation Bar (simplificada por papel) */}
      <footer className={`fixed bottom-0 left-0 right-0 z-30 bg-neutral-950/95 backdrop-blur-md border-t border-zinc-900 safe-bottom ${
        effectiveRole !== UserRole.ALUNO ? "lg:hidden" : ""
      }`}>
        <div className={`max-w-md mx-auto grid ${
          effectiveRole === UserRole.ALUNO
            ? "grid-cols-4"
            : effectiveRole === UserRole.INSTRUTOR
            ? "grid-cols-5"
            : "grid-cols-6"
        } py-2 text-[8px] font-black uppercase font-mono tracking-tight text-center`}>
          
          <button
            onClick={() => setActiveBottomTab("inicio")}
            className={`flex flex-col items-center gap-1 transition-all ${
              activeBottomTab === "inicio" ? "text-amber-500 filter drop-shadow-[0_0_5px_rgba(245,158,11,0.3)]" : "text-zinc-500 hover:text-zinc-300"
            }`}
          >
            <span className="text-base leading-none">🏠</span>
            <span>Início</span>
          </button>

          {effectiveRole !== UserRole.ALUNO && (
            <button
              onClick={() => setActiveBottomTab("alunos")}
              className={`flex flex-col items-center gap-1 transition-all ${
                activeBottomTab === "alunos" ? "text-amber-500 filter drop-shadow-[0_0_5px_rgba(245,158,11,0.3)]" : "text-zinc-500 hover:text-zinc-300"
              }`}
            >
              <span className="text-base leading-none">🥋</span>
              <span>{effectiveRole === UserRole.INSTRUTOR ? "Meus Alunos" : "Alunos"}</span>
            </button>
          )}

          {effectiveRole !== UserRole.ALUNO && (
            <button
              onClick={() => setActiveBottomTab("aulas")}
              className={`flex flex-col items-center gap-1 transition-all ${
                activeBottomTab === "aulas" ? "text-amber-500 filter drop-shadow-[0_0_5px_rgba(245,158,11,0.3)]" : "text-zinc-500 hover:text-zinc-300"
              }`}
            >
              <span className="text-base leading-none">📅</span>
              <span>{effectiveRole === UserRole.INSTRUTOR ? "Hoje" : "Aulas"}</span>
            </button>
          )}

          <button
            onClick={() => setActiveBottomTab("presencas")}
            className={`flex flex-col items-center gap-1 transition-all relative ${
              activeBottomTab === "presencas" ? "text-amber-500 filter drop-shadow-[0_0_5px_rgba(245,158,11,0.3)]" : "text-zinc-500 hover:text-zinc-300"
            }`}
          >
            <span className="text-base leading-none">📝</span>
            <span className="truncate max-w-[75px]">
              {effectiveRole === UserRole.ALUNO
                ? "Treinos/Turmas"
                : effectiveRole === UserRole.INSTRUTOR
                ? "Chamada"
                : "Presenças"}
            </span>
            {effectiveRole !== UserRole.ALUNO && pendingCheckinsCount > 0 && (
              <span className="absolute top-0.5 right-1.5 bg-red-650 text-white font-black font-mono text-[7px] w-3 h-3 rounded-full flex items-center justify-center animate-pulse">
                {pendingCheckinsCount}
              </span>
            )}
          </button>

          {effectiveRole !== UserRole.INSTRUTOR && (
            <button
              onClick={() => setActiveBottomTab("relatorios")}
              className={`flex flex-col items-center gap-1 transition-all ${
                activeBottomTab === "relatorios" ? "text-amber-500 filter drop-shadow-[0_0_5px_rgba(245,158,11,0.3)]" : "text-zinc-500 hover:text-zinc-300"
              }`}
            >
              <span className="text-base leading-none">💳</span>
              <span>{effectiveRole === UserRole.ALUNO ? "Mensalidades" : "Relatórios"}</span>
            </button>
          )}

          <button
            onClick={() => setActiveBottomTab("menu")}
            className={`flex flex-col items-center gap-1 transition-all ${
              ["menu", "financeiro", "graduacoes", "eventos", "configuracoes"].includes(activeBottomTab)
                ? "text-amber-500 filter drop-shadow-[0_0_5px_rgba(245,158,11,0.3)]"
                : "text-zinc-500 hover:text-zinc-300"
            }`}
          >
            <span className="text-base leading-none">⚙️</span>
            <span>{effectiveRole === UserRole.ADMIN ? "Menu" : "Perfil"}</span>
          </button>

        </div>
      </footer>

      {/* Desktop/Mobile extra spacing spacer to clear bottom bar */}
      <div className={`h-16 ${effectiveRole !== UserRole.ALUNO ? "lg:hidden" : ""}`}></div>

    </div>
  );
}
