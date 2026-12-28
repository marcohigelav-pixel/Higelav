import { useEffect, useMemo, useRef, useState } from 'react';
import { onAuthStateChanged, User } from 'firebase/auth';
import {
  Home,
  CalendarDays,
  CalendarCheck,
  History,
  Users,
  Briefcase,
  DollarSign,
  Settings,
  LogIn,
  LogOut,
  CheckCircle2,
  AlertCircle,
  Loader2,
} from 'lucide-react';
import {
  AdminAccount,
  AgendaViewMode,
  AppState,
  AppointmentRecord,
  BulletinPost,
  ClientRecord,
  CompanyProfile,
  PaymentMethod,
  SavedAddress,
  ServiceItem,
  ThemeMode,
  UserRole,
  WorkSchedule,
} from './types';
import { createInitialState } from './data/seed';
import { getTodayISO } from './utils/format';
import {
  auth,
  formatUserFriendlyError,
  isAdminEmail,
  isListedAdminEmail,
  logoutFirebase,
} from './firebase';
import {
  confirmAppointmentDepositAtomic,
  createAppointmentAtomic,
  createClientWithPhoneGuard,
  deleteAppointmentAtomic,
  deleteBulletinDoc,
  deletePaymentMethodDoc,
  deleteServiceDoc,
  fetchAdminPrivateData,
  fetchClientPrivateData,
  fetchPublicAppData,
  PublicAppData,
  saveAdminProfileDoc,
  saveBulletinDoc,
  saveClientAddressesDoc,
  savePaymentMethodDoc,
  saveProfileAndTheme,
  saveServiceDoc,
  saveWorkSchedule,
  seedInitialCatalogIfEmpty,
  toggleAppointmentPaidDoc,
  updateAppointmentAtomic,
  updateAppointmentStatusAtomic,
  updateClientDoc,
} from './utils/firestoreRepo';
import { HomeView } from './components/HomeView';
import { AgendaView } from './components/AgendaView';
import { ClientHistoryView } from './components/ClientHistoryView';
import { AdminServicesView } from './components/AdminServicesView';
import { AdminClientsView } from './components/AdminClientsView';
import { AdminFinanceView } from './components/AdminFinanceView';
import { AdminSettingsView } from './components/AdminSettingsView';
import { AuthModal, SignupProfileDraft } from './components/AuthModal';
import { BookingModal } from './components/BookingModal';
import { PixDepositModal } from './components/PixDepositModal';
import { OfflineIndicator } from './components/OfflineIndicator';

type AppTab =
  | 'inicio'
  | 'agenda'
  | 'historico'
  | 'servicos'
  | 'clientes'
  | 'financeiro'
  | 'ajustes';

function stripAppointmentPii(appointments: AppointmentRecord[]): AppointmentRecord[] {
  const today = getTodayISO();
  return appointments
    .filter((a) => a.date >= today)
    .map((a) => ({
      ...a,
      clientId: '',
      clientName: '',
      clientPhone: '',
      services: [],
      paymentMethodId: '',
      paymentMethodName: '',
      installments: 1,
      installmentValue: 0,
      totalAmount: 0,
      paymentStatus: 'pendente' as const,
      paidAt: undefined,
      depositPercent: undefined,
      depositAmount: undefined,
      depositPaid: undefined,
      depositPaidAt: undefined,
      serviceAddress: undefined,
      placeId: undefined,
      notes: undefined,
      travelMinutesBefore: undefined,
      travelDistanceKm: undefined,
    }));
}

export default function App() {
  const [state, setState] = useState<AppState>(() => {
    const base = createInitialState();
    return { ...base, clients: [], appointments: [] };
  });
  const [loading, setLoading] = useState(true);
  const [authUser, setAuthUser] = useState<User | null>(null);
  const [role, setRole] = useState<UserRole>('visitor');
  const [currentClient, setCurrentClient] = useState<ClientRecord | null>(null);
  const [needsClientProfile, setNeedsClientProfile] = useState<{
    uid: string;
    email: string;
    displayName: string;
  } | null>(null);
  const [unverifiedAdminUser, setUnverifiedAdminUser] = useState<User | null>(null);
  const [authRefreshKey, setAuthRefreshKey] = useState(0);

  const [activeTab, setActiveTab] = useState<AppTab>('inicio');
  const [agendaMode, setAgendaMode] = useState<AgendaViewMode>('mes');
  const [agendaDate, setAgendaDate] = useState<string>(() => getTodayISO());

  const [authOpen, setAuthOpen] = useState(false);
  const [authReason, setAuthReason] = useState<string | undefined>(undefined);
  const [bookingOpen, setBookingOpen] = useState(false);
  const [pixModalAppointment, setPixModalAppointment] = useState<AppointmentRecord | null>(null);
  const [editingAppointment, setEditingAppointment] = useState<AppointmentRecord | null>(null);
  const [preselectedServiceId, setPreselectedServiceId] = useState<string | undefined>(undefined);
  const [preselectedDate, setPreselectedDate] = useState<string | undefined>(undefined);
  const [preselectedClientId, setPreselectedClientId] = useState<string | undefined>(undefined);
  const pendingBookingRef = useRef(false);
  const pendingSignupProfileRef = useRef<SignupProfileDraft | null>(null);
  const hasAutoNavigatedAdminRef = useRef(false);
  const seedCheckedRef = useRef(false);
  const publicLoadedRef = useRef(false);
  const publicDataRef = useRef<PublicAppData | null>(null);

  const [toast, setToast] = useState<{ message: string; type: 'ok' | 'err' } | null>(null);
  const toastTimerRef = useRef<number | null>(null);

  // Sync Tailwind dark class for Padrão 1 (dark/preto) vs Padrão 2 (light/branco)
  useEffect(() => {
    document.documentElement.classList.toggle('dark', state.theme === 'dark');
  }, [state.theme]);

  useEffect(() => {
    return () => {
      if (toastTimerRef.current) window.clearTimeout(toastTimerRef.current);
    };
  }, []);

  const notify = (message: string, type: 'ok' | 'err' = 'ok') => {
    setToast({ message, type });
    if (toastTimerRef.current) window.clearTimeout(toastTimerRef.current);
    toastTimerRef.current = window.setTimeout(() => setToast(null), type === 'err' ? 5000 : 3200);
  };

  // Single auth state listener that loads public data ONCE per session (no duplicate reads!)
  useEffect(() => {
    let active = true;
    const unsubscribe = onAuthStateChanged(auth, async (user) => {
      if (!active) return;
      setAuthUser(user);

      if (!user) {
        setRole('visitor');
        setCurrentClient(null);
        setNeedsClientProfile(null);
        setUnverifiedAdminUser(null);
        hasAutoNavigatedAdminRef.current = false;
        try {
          if (!publicLoadedRef.current) {
            const pub = await fetchPublicAppData();
            if (!active) return;
            publicLoadedRef.current = true;
            publicDataRef.current = pub;
            setState((prev) => ({
              ...prev,
              theme: pub.theme,
              profile: pub.profile,
              schedule: pub.schedule,
              bulletins: pub.bulletins,
              services: pub.services,
              paymentMethods: pub.paymentMethods,
              clients: [],
              appointments: pub.publicAppointments,
            }));
          } else {
            // Clear all private fields immediately on logout without repeating catalog reads
            setState((prev) => ({
              ...prev,
              clients: [],
              appointments: stripAppointmentPii(prev.appointments),
            }));
          }
        } catch (err) {
          console.error('Public fetch failed:', err);
        } finally {
          if (active) setLoading(false);
        }
        return;
      }

      if (isAdminEmail(user.email, user.emailVerified)) {
        setRole('admin');
        setNeedsClientProfile(null);
        setUnverifiedAdminUser(null);
        setCurrentClient(null);
        try {
          const [pub, priv] = await Promise.all([
            publicDataRef.current
              ? Promise.resolve(publicDataRef.current)
              : fetchPublicAppData({ skipPublicSlots: true }),
            fetchAdminPrivateData(user.uid),
          ]);
          if (!active) return;
          publicLoadedRef.current = true;
          publicDataRef.current = pub;
          if (!seedCheckedRef.current && !pub.profileExists) {
            seedCheckedRef.current = true;
            await seedInitialCatalogIfEmpty(true);
          } else {
            seedCheckedRef.current = true;
          }
          setState((prev) => ({
            ...prev,
            theme: pub.theme,
            profile: pub.profile,
            schedule: pub.schedule,
            bulletins: pub.bulletins,
            services: pub.services,
            paymentMethods: pub.paymentMethods,
            clients: priv.clients,
            appointments: priv.appointments,
            admin: priv.adminProfile || {
              id: user.uid,
              fullName: user.displayName || 'Marco Oliveira — Higelav',
              email: user.email || 'marcohigelav@gmail.com',
              password: '',
              phone: pub.profile.whatsapp,
              instagram: pub.profile.instagram,
              createdAt: new Date().toISOString(),
            },
          }));
          if (!hasAutoNavigatedAdminRef.current) {
            hasAutoNavigatedAdminRef.current = true;
            setAgendaMode('mes');
            setActiveTab('agenda');
            notify('Bem-vindo ao painel admin da Higelav.');
          }
        } catch (err) {
          console.error('Admin load error:', err);
          if (active) notify('Erro ao carregar dados do painel. Recarregue a página.', 'err');
        } finally {
          if (active) setLoading(false);
        }
        return;
      }

      if (isListedAdminEmail(user.email) && !user.emailVerified) {
        setRole('visitor');
        setNeedsClientProfile(null);
        setCurrentClient(null);
        setUnverifiedAdminUser(user);
        setAuthOpen(true);
        if (active) setLoading(false);
        return;
      }

      // Regular authenticated client
      setUnverifiedAdminUser(null);
      setRole('client');
      try {
        const [pub, priv] = await Promise.all([
          publicDataRef.current ? Promise.resolve(publicDataRef.current) : fetchPublicAppData(),
          fetchClientPrivateData(user.uid),
        ]);
        if (!active) return;
        publicLoadedRef.current = true;
        publicDataRef.current = pub;
        const isProfileComplete = (c: ClientRecord | null) =>
          Boolean(
            c &&
              c.name.trim().length >= 2 &&
              c.phone.replace(/\D/g, '').length >= 10 &&
              c.birthDate?.trim().length >= 8
          );

        if (!priv.client) {
          const draft = pendingSignupProfileRef.current;
          if (draft && draft.firstName && draft.phone && draft.birthDate) {
            pendingSignupProfileRef.current = null;
            const newClient: ClientRecord = {
              id: user.uid,
              name: `${draft.firstName} ${draft.lastName}`.trim(),
              birthDate: draft.birthDate,
              phone: draft.phone,
              address: '',
              savedAddresses: [],
              createdAt: new Date().toISOString(),
            };
            try {
              await createClientWithPhoneGuard(newClient, user.uid, user.email || '');
              if (!active) return;
              setNeedsClientProfile(null);
              setCurrentClient(newClient);
              setAuthOpen(false);
              if (pendingBookingRef.current) {
                pendingBookingRef.current = false;
                setBookingOpen(true);
              }
              notify('Conta criada com sucesso!');
            } catch (saveErr) {
              console.error('Auto client profile save failed:', saveErr);
              setNeedsClientProfile({
                uid: user.uid,
                email: user.email || '',
                displayName: newClient.name,
              });
              setAuthOpen(true);
              notify(
                formatUserFriendlyError(
                  saveErr,
                  'Este telefone já está em uso ou precisa ser revisado.'
                ),
                'err'
              );
            }
          } else {
            setNeedsClientProfile({
              uid: user.uid,
              email: user.email || '',
              displayName: user.displayName || '',
            });
            setAuthOpen(true);
          }
        } else if (!isProfileComplete(priv.client)) {
          pendingSignupProfileRef.current = null;
          setCurrentClient(priv.client);
          setNeedsClientProfile({
            uid: user.uid,
            email: user.email || '',
            displayName: priv.client.name || user.displayName || '',
          });
          setAuthOpen(true);
        } else {
          pendingSignupProfileRef.current = null;
          setNeedsClientProfile(null);
          setCurrentClient(priv.client);
          setAuthOpen(false);
          if (pendingBookingRef.current) {
            pendingBookingRef.current = false;
            setBookingOpen(true);
          }
        }
        // Merge own full appointments with non-PII occupied slots for other people
        const ownIds = new Set(priv.appointments.map((a) => a.id));
        const otherPublicSlots = pub.publicAppointments.filter((s) => !ownIds.has(s.id));
        setState((prev) => ({
          ...prev,
          theme: pub.theme,
          profile: pub.profile,
          schedule: pub.schedule,
          bulletins: pub.bulletins,
          services: pub.services,
          paymentMethods: pub.paymentMethods,
          clients: priv.client ? [priv.client] : [],
          appointments: [...priv.appointments, ...otherPublicSlots],
        }));
      } catch (err) {
        console.error('Client load error:', err);
        if (active) notify('Erro ao carregar seus dados. Tente novamente.', 'err');
      } finally {
        if (active) setLoading(false);
      }
    });

    return () => {
      active = false;
      unsubscribe();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [authRefreshKey]);

  const openBookingFlow = (serviceId?: string, date?: string) => {
    setEditingAppointment(null);
    setPreselectedClientId(undefined);
    setPreselectedServiceId(serviceId);
    setPreselectedDate(date || getTodayISO());

    if (role === 'visitor') {
      pendingBookingRef.current = true;
      setAuthReason('Para concluir seu agendamento, entre na sua conta ou faça um cadastro rápido.');
      setAuthOpen(true);
      return;
    }
    const clientIncomplete =
      role === 'client' &&
      (!currentClient ||
        currentClient.name.trim().length < 2 ||
        currentClient.phone.replace(/\D/g, '').length < 10 ||
        !currentClient.birthDate?.trim());

    if (role === 'client' && (needsClientProfile || clientIncomplete)) {
      pendingBookingRef.current = true;
      setAuthReason(
        'Complete seus dados (nome, telefone e nascimento) para poder agendar um serviço.'
      );
      if (!needsClientProfile && authUser) {
        setNeedsClientProfile({
          uid: authUser.uid,
          email: authUser.email || '',
          displayName: currentClient?.name || authUser.displayName || '',
        });
      }
      setAuthOpen(true);
      return;
    }
    setBookingOpen(true);
  };

  const handleScheduleClient = (clientId: string) => {
    if (role !== 'admin') return;
    setEditingAppointment(null);
    setPreselectedServiceId(undefined);
    setPreselectedDate(agendaDate < getTodayISO() ? getTodayISO() : agendaDate);
    setPreselectedClientId(clientId);
    setBookingOpen(true);
  };

  const handleEditAppointment = (apt: AppointmentRecord) => {
    if (role !== 'admin') return;
    setEditingAppointment(apt);
    setPreselectedClientId(undefined);
    setPreselectedServiceId(undefined);
    setPreselectedDate(apt.date);
    setBookingOpen(true);
  };

  const goToTodayShortcut = () => {
    setAgendaDate(getTodayISO());
    setAgendaMode('hoje');
    setActiveTab('agenda');
  };

  const handleCompleteClientProfile = async (
    client: ClientRecord,
    uid: string,
    email: string
  ) => {
    if (currentClient && currentClient.id === uid) {
      await updateClientDoc(client);
    } else {
      await createClientWithPhoneGuard(client, uid, email);
    }
    setCurrentClient(client);
    setNeedsClientProfile(null);
    setState((prev) => ({ ...prev, clients: [client] }));
    if (pendingBookingRef.current) {
      pendingBookingRef.current = false;
      setBookingOpen(true);
    }
    notify('Cadastro concluído na nuvem!');
  };

  const handleConfirmBooking = async (
    appointment: AppointmentRecord,
    newClient?: ClientRecord
  ) => {
    const ownerUid =
      role === 'client' && authUser ? authUser.uid : newClient ? newClient.id : appointment.clientId;
    await createAppointmentAtomic(appointment, ownerUid, newClient);
    setState((prev) => ({
      ...prev,
      clients: newClient ? [...prev.clients, newClient] : prev.clients,
      appointments: [...prev.appointments, appointment],
    }));
    notify(
      appointment.status === 'aguardando_sinal'
        ? `Pré-reserva feita para ${appointment.startTime}. Pague o sinal via Pix para confirmar.`
        : `Agendamento salvo na nuvem para ${appointment.startTime}.`
    );
    if (role === 'client') {
      setActiveTab('historico');
      setPixModalAppointment(appointment);
    } else {
      setAgendaDate(appointment.date);
      setAgendaMode('hoje');
      setActiveTab('agenda');
    }
  };

  const handleUpdateBooking = async (appointment: AppointmentRecord) => {
    if (role !== 'admin') return;
    await updateAppointmentAtomic(appointment);
    setState((prev) => ({
      ...prev,
      appointments: prev.appointments.map((apt) =>
        apt.id === appointment.id ? appointment : apt
      ),
    }));
    setEditingAppointment(null);
    setAgendaDate(appointment.date);
    setAgendaMode('hoje');
    notify('Agendamento atualizado!');
  };

  const handleDeleteAppointment = async (appointmentId: string) => {
    if (role !== 'admin') return;
    try {
      await deleteAppointmentAtomic(appointmentId);
      setState((prev) => ({
        ...prev,
        appointments: prev.appointments.filter((apt) => apt.id !== appointmentId),
      }));
      notify('Agendamento removido.');
    } catch (err) {
      notify(formatUserFriendlyError(err, 'Erro ao remover agendamento.'), 'err');
    }
  };

  // ONLY Admin can toggle payment status to "pago" (enforced in Firestore rules too!)
  const handleTogglePaid = async (appointmentId: string) => {
    if (role !== 'admin') return;
    const target = state.appointments.find((a) => a.id === appointmentId);
    if (!target) return;
    const nextStatus = target.paymentStatus === 'pago' ? 'pendente' : 'pago';
    try {
      await toggleAppointmentPaidDoc(appointmentId, nextStatus);
      setState((prev) => ({
        ...prev,
        appointments: prev.appointments.map((apt) =>
          apt.id === appointmentId
            ? {
                ...apt,
                paymentStatus: nextStatus,
                paidAt: nextStatus === 'pago' ? new Date().toISOString() : undefined,
              }
            : apt
        ),
      }));
      notify(nextStatus === 'pago' ? 'Marcado como Pago!' : 'Voltou para Pendente.');
    } catch (err) {
      notify(formatUserFriendlyError(err, 'Erro ao atualizar pagamento.'), 'err');
    }
  };

  const handleConfirmDeposit = async (appointmentId: string) => {
    if (role !== 'admin') return;
    const paidAtIso = new Date().toISOString();
    try {
      await confirmAppointmentDepositAtomic(appointmentId, paidAtIso);
      setState((prev) => ({
        ...prev,
        appointments: prev.appointments.map((apt) =>
          apt.id === appointmentId
            ? {
                ...apt,
                status: 'agendado',
                depositPaid: true,
                depositPaidAt: paidAtIso,
              }
            : apt
        ),
      }));
      notify('Sinal confirmado! Agendamento liberado como confirmado.');
    } catch (err) {
      notify(formatUserFriendlyError(err, 'Erro ao confirmar sinal.'), 'err');
    }
  };

  const handleUpdateAppointmentStatus = async (
    appointmentId: string,
    status: AppointmentRecord['status']
  ) => {
    if (role !== 'admin') return;
    try {
      await updateAppointmentStatusAtomic(appointmentId, status);
      setState((prev) => ({
        ...prev,
        appointments: prev.appointments.map((apt) =>
          apt.id === appointmentId ? { ...apt, status } : apt
        ),
      }));
      notify(
        status === 'cancelado'
          ? 'Agendamento cancelado.'
          : status === 'concluido'
          ? 'Serviço marcado como concluído!'
          : 'Agendamento reaberto como agendado.'
      );
    } catch (err) {
      notify(formatUserFriendlyError(err, 'Erro ao atualizar status do serviço.'), 'err');
    }
  };

  const handleSaveService = async (service: ServiceItem) => {
    await saveServiceDoc(service);
    setState((prev) => {
      const exists = prev.services.some((s) => s.id === service.id);
      return {
        ...prev,
        services: exists
          ? prev.services.map((s) => (s.id === service.id ? service : s))
          : [...prev.services, service],
      };
    });
    notify('Serviço salvo no banco de dados.');
  };

  const handleDeleteService = async (id: string) => {
    try {
      await deleteServiceDoc(id);
      setState((prev) => ({
        ...prev,
        services: prev.services.filter((s) => s.id !== id),
      }));
      notify('Serviço excluído.');
    } catch (err) {
      notify(formatUserFriendlyError(err, 'Erro ao excluir serviço.'), 'err');
    }
  };

  const handleClearAllServices = async () => {
    if (role !== 'admin') return;
    try {
      const ids = state.services.map((s) => s.id);
      await Promise.all(ids.map((id) => deleteServiceDoc(id)));
      setState((prev) => ({ ...prev, services: [] }));
      notify('Todos os serviços foram removidos.');
    } catch (err) {
      notify(formatUserFriendlyError(err, 'Erro ao limpar serviços.'), 'err');
    }
  };

  const handleSaveClient = async (client: ClientRecord) => {
    const exists = state.clients.some((c) => c.id === client.id);
    if (exists) {
      await updateClientDoc(client);
    } else {
      await createClientWithPhoneGuard(client, client.id);
    }
    setState((prev) => ({
      ...prev,
      clients: exists
        ? prev.clients.map((c) => (c.id === client.id ? client : c))
        : [...prev.clients, client],
    }));
    notify('Cliente salvo no banco de dados.');
  };

  const handleSaveClientAddresses = async (
    clientId: string,
    savedAddresses: SavedAddress[],
    primaryAddress?: string
  ) => {
    await saveClientAddressesDoc(clientId, savedAddresses, primaryAddress);
    setState((prev) => ({
      ...prev,
      clients: prev.clients.map((c) =>
        c.id === clientId
          ? {
              ...c,
              savedAddresses,
              ...(primaryAddress ? { address: primaryAddress } : {}),
            }
          : c
      ),
    }));
    setCurrentClient((prev) =>
      prev && prev.id === clientId
        ? {
            ...prev,
            savedAddresses,
            ...(primaryAddress ? { address: primaryAddress } : {}),
          }
        : prev
    );
  };

  const handleLogout = async () => {
    await logoutFirebase();
    setRole('visitor');
    setCurrentClient(null);
    setNeedsClientProfile(null);
    setUnverifiedAdminUser(null);
    setEditingAppointment(null);
    setPixModalAppointment(null);
    setPreselectedClientId(undefined);
    setState((prev) => ({
      ...prev,
      clients: [],
      appointments: stripAppointmentPii(prev.appointments),
    }));
    setActiveTab('inicio');
    notify('Você saiu da sua conta.');
  };

  const desktopNavItems: { id: AppTab | 'hoje'; label: string }[] =
    role === 'admin'
      ? [
          { id: 'inicio', label: 'Início' },
          { id: 'hoje', label: 'Hoje' },
          { id: 'agenda', label: 'Agenda' },
          { id: 'servicos', label: 'Serviços' },
          { id: 'clientes', label: 'Clientes' },
          { id: 'financeiro', label: 'Financeiro' },
          { id: 'ajustes', label: 'Ajustes' },
        ]
      : role === 'client'
      ? [
          { id: 'inicio', label: 'Início' },
          { id: 'agenda', label: 'Agenda' },
          { id: 'historico', label: 'Histórico' },
        ]
      : [
          { id: 'inicio', label: 'Início' },
          { id: 'agenda', label: 'Agenda' },
        ];

  const isViewingToday =
    activeTab === 'agenda' && agendaMode === 'hoje' && agendaDate === getTodayISO();

  const defaultServiceDuration = state.services.find((s) => s.active)?.durationMinutes || 30;

  // For client view, only show their own appointments in ClientHistoryView
  const visibleClientAppointments = useMemo(() => {
    if (!currentClient) return [];
    return state.appointments.filter((a) => a.clientId === currentClient.id);
  }, [state.appointments, currentClient]);

  return (
    <div className="min-h-screen app-canvas flex flex-col">
      {/* Top Bar */}
      <header className="sticky top-0 z-30 h-14 sm:h-16 border-b app-border backdrop-blur-md bg-[var(--bg-canvas)]/90">
        <div className="max-w-7xl mx-auto h-full px-4 sm:px-6 flex items-center justify-between gap-4 sm:gap-8">
          <button
            type="button"
            onClick={() => setActiveTab('inicio')}
            className="font-display text-base sm:text-lg font-extrabold title-cyan whitespace-nowrap shrink-0 truncate max-w-[200px] sm:max-w-none"
          >
            {state.profile.companyName}
          </button>

          <nav className="hidden md:flex items-center gap-6 text-sm font-semibold">
            {desktopNavItems.map((item) => {
              const isItemActive =
                item.id === 'hoje'
                  ? isViewingToday
                  : item.id === 'agenda'
                  ? activeTab === 'agenda' && !isViewingToday
                  : activeTab === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => {
                    if (item.id === 'hoje') {
                      goToTodayShortcut();
                      return;
                    }
                    if (item.id === 'agenda') setAgendaMode('mes');
                    setActiveTab(item.id);
                  }}
                  className={`whitespace-nowrap shrink-0 transition-colors py-1 border-b-2 ${
                    isItemActive
                      ? 'border-[#02AAFE] title-cyan'
                      : 'border-transparent text-subtle hover:text-body'
                  }`}
                >
                  {item.label}
                </button>
              );
            })}
          </nav>

          <div className="flex items-center gap-2 shrink-0">
            {role === 'visitor' ? (
              <button
                type="button"
                onClick={() => {
                  pendingBookingRef.current = false;
                  setAuthReason(undefined);
                  setAuthOpen(true);
                }}
                className="min-h-[40px] px-4 rounded-2xl bg-[#02AAFE] hover:bg-[#0296e0] text-white text-xs sm:text-sm font-bold flex items-center gap-1.5 whitespace-nowrap shrink-0 transition-colors"
              >
                <LogIn className="w-4 h-4" />
                Entrar
              </button>
            ) : (
              <button
                type="button"
                onClick={handleLogout}
                className="min-h-[40px] px-3.5 rounded-2xl app-surface hover:opacity-80 text-body text-xs sm:text-sm font-bold flex items-center gap-1.5 whitespace-nowrap shrink-0 transition-colors"
              >
                <LogOut className="w-4 h-4 title-cyan" />
                Sair
              </button>
            )}
          </div>
        </div>
      </header>

      <main className="flex-1 w-full max-w-7xl mx-auto px-4 sm:px-6 pt-5 sm:pt-7 pb-24 md:pb-10">
        {toast && (
          <div
            role="status"
            className={`fixed top-16 sm:top-20 left-1/2 -translate-x-1/2 z-[60] px-4 py-2.5 rounded-2xl text-white text-sm font-bold shadow-xl flex items-center gap-2 max-w-[92vw] ${
              toast.type === 'err' ? 'bg-red-600' : 'bg-[#02AAFE]'
            }`}
          >
            {toast.type === 'err' ? (
              <AlertCircle className="w-4 h-4 shrink-0" />
            ) : (
              <CheckCircle2 className="w-4 h-4 shrink-0" />
            )}
            <span>{toast.message}</span>
          </div>
        )}

        {loading ? (
          <div className="flex items-center justify-center py-24 text-subtle gap-2">
            <Loader2 className="w-5 h-5 animate-spin title-cyan" />
            <span className="text-sm font-semibold">Carregando dados da Higelav...</span>
          </div>
        ) : (
          <>
            {role === 'admin' && (
              <div className="flex md:hidden gap-2 overflow-x-auto pb-4">
                <button
                  type="button"
                  onClick={() => openBookingFlow()}
                  className="min-h-[38px] px-3.5 rounded-xl bg-[#02AAFE] text-white text-xs font-bold whitespace-nowrap shrink-0 flex items-center gap-1.5"
                >
                  <CalendarCheck className="w-3.5 h-3.5" />
                  Agendar Cliente
                </button>
                <button
                  type="button"
                  onClick={() => setActiveTab('servicos')}
                  className={`min-h-[38px] px-3.5 rounded-xl text-xs font-bold whitespace-nowrap shrink-0 flex items-center gap-1.5 ${
                    activeTab === 'servicos' ? 'bg-[#02AAFE] text-white' : 'app-surface text-subtle'
                  }`}
                >
                  <Briefcase className="w-3.5 h-3.5" />
                  Serviços
                </button>
              </div>
            )}

            {activeTab === 'inicio' && (
              <HomeView
                profile={state.profile}
                bulletins={state.bulletins}
                services={state.services}
                schedule={state.schedule}
                appointments={state.appointments}
                clients={state.clients}
                role={role}
                onRequestBook={openBookingFlow}
                onOpenAgenda={(date) => {
                  if (date) setAgendaDate(date);
                  setAgendaMode('mes');
                  setActiveTab('agenda');
                }}
              />
            )}

            {activeTab === 'agenda' && (
              <AgendaView
                role={role}
                mode={agendaMode}
                onModeChange={setAgendaMode}
                selectedDate={agendaDate}
                onSelectDate={setAgendaDate}
                appointments={state.appointments}
                clients={state.clients}
                schedule={state.schedule}
                defaultServiceDuration={defaultServiceDuration}
                companyAddress={state.profile.address}
                companyPlaceId={state.profile.placeId}
                companyWhatsapp={state.profile.whatsapp}
                ownerName={state.profile.ownerName}
                onRequestBook={openBookingFlow}
                onTogglePaid={handleTogglePaid}
                onConfirmDeposit={role === 'admin' ? handleConfirmDeposit : undefined}
                onUpdateStatus={handleUpdateAppointmentStatus}
                onEditAppointment={role === 'admin' ? handleEditAppointment : undefined}
                onDeleteAppointment={role === 'admin' ? handleDeleteAppointment : undefined}
              />
            )}

            {activeTab === 'historico' && currentClient && (
              <ClientHistoryView
                client={currentClient}
                appointments={visibleClientAppointments}
                profile={state.profile}
                onRequestBook={() => openBookingFlow()}
                onOpenPixDeposit={(apt) => setPixModalAppointment(apt)}
              />
            )}

            {activeTab === 'servicos' && role === 'admin' && (
              <AdminServicesView
                services={state.services}
                onSaveService={handleSaveService}
                onDeleteService={handleDeleteService}
                onClearAllServices={handleClearAllServices}
              />
            )}

            {activeTab === 'clientes' && role === 'admin' && (
              <AdminClientsView
                clients={state.clients}
                appointments={state.appointments}
                onSaveClient={handleSaveClient}
                onScheduleClient={handleScheduleClient}
              />
            )}

            {activeTab === 'financeiro' && role === 'admin' && (
              <AdminFinanceView
                appointments={state.appointments}
                clients={state.clients}
                profile={state.profile}
                onTogglePaid={handleTogglePaid}
              />
            )}

            {activeTab === 'ajustes' && role === 'admin' && (
              <AdminSettingsView
                theme={state.theme}
                onChangeTheme={async (theme: ThemeMode) => {
                  await saveProfileAndTheme(state.profile, theme);
                  setState((prev) => ({ ...prev, theme }));
                  notify(theme === 'dark' ? 'Tema Padrão 1 (Preto) salvo!' : 'Tema Padrão 2 (Branco) salvo!');
                }}
                profile={state.profile}
                onSaveProfile={async (profile: CompanyProfile) => {
                  await saveProfileAndTheme(profile, state.theme);
                  setState((prev) => ({ ...prev, profile }));
                  notify('Perfil e imagens salvos com sucesso!');
                }}
                admin={state.admin}
                onSaveAdmin={async (admin: AdminAccount) => {
                  if (!authUser) {
                    throw new Error('Sua sessão expirou. Faça login novamente.');
                  }
                  await saveAdminProfileDoc(admin, authUser.uid);
                  setState((prev) => ({ ...prev, admin }));
                  notify('Dados do administrador salvos!');
                }}
                bulletins={state.bulletins}
                onAddBulletin={async (post: BulletinPost) => {
                  await saveBulletinDoc(post);
                  setState((prev) => ({ ...prev, bulletins: [post, ...prev.bulletins] }));
                  notify('Aviso publicado no mural!');
                }}
                onDeleteBulletin={async (id: string) => {
                  await deleteBulletinDoc(id);
                  setState((prev) => ({
                    ...prev,
                    bulletins: prev.bulletins.filter((b) => b.id !== id),
                  }));
                  notify('Aviso removido.');
                }}
                schedule={state.schedule}
                onSaveSchedule={async (schedule: WorkSchedule) => {
                  await saveWorkSchedule(schedule);
                  setState((prev) => ({ ...prev, schedule }));
                  notify('Expediente salvo na nuvem!');
                }}
                paymentMethods={state.paymentMethods}
                onAddPaymentMethod={async (method: PaymentMethod) => {
                  await savePaymentMethodDoc(method);
                  setState((prev) => ({
                    ...prev,
                    paymentMethods: [...prev.paymentMethods, method],
                  }));
                  notify('Forma de pagamento adicionada!');
                }}
                onDeletePaymentMethod={async (id: string) => {
                  await deletePaymentMethodDoc(id);
                  setState((prev) => ({
                    ...prev,
                    paymentMethods: prev.paymentMethods.filter((m) => m.id !== id),
                  }));
                  notify('Forma de pagamento removida.');
                }}
              />
            )}
          </>
        )}
      </main>

      {/* Mobile Fixed Bottom Navigation Bar */}
      <nav
        aria-label="Navegação inferior"
        className="md:hidden fixed bottom-0 left-0 right-0 z-40 border-t app-border backdrop-blur-md bg-[var(--bg-canvas)]/95 pb-safe"
      >
        {role === 'admin' ? (
          <div className="grid grid-cols-6 h-16 items-center">
            <button
              type="button"
              onClick={() => setActiveTab('inicio')}
              className={`min-h-[48px] flex flex-col items-center justify-center gap-0.5 ${
                activeTab === 'inicio' ? 'title-cyan' : 'text-quiet'
              }`}
            >
              <Home className="w-5 h-5" />
              <span className="text-[9px] sm:text-[10px] font-bold whitespace-nowrap">Início</span>
            </button>
            <button
              type="button"
              onClick={goToTodayShortcut}
              className={`min-h-[48px] flex flex-col items-center justify-center gap-0.5 ${
                activeTab === 'agenda' && agendaMode === 'hoje' && agendaDate === getTodayISO()
                  ? 'title-cyan'
                  : 'text-quiet'
              }`}
            >
              <CalendarCheck className="w-5 h-5" />
              <span className="text-[9px] sm:text-[10px] font-bold whitespace-nowrap">Hoje</span>
            </button>
            <button
              type="button"
              onClick={() => {
                setAgendaMode('mes');
                setActiveTab('agenda');
              }}
              className={`min-h-[48px] flex flex-col items-center justify-center gap-0.5 ${
                activeTab === 'agenda' && !(agendaMode === 'hoje' && agendaDate === getTodayISO())
                  ? 'title-cyan'
                  : 'text-quiet'
              }`}
            >
              <CalendarDays className="w-5 h-5" />
              <span className="text-[9px] sm:text-[10px] font-bold whitespace-nowrap">Agenda</span>
            </button>
            <button
              type="button"
              onClick={() => setActiveTab('clientes')}
              className={`min-h-[48px] flex flex-col items-center justify-center gap-0.5 ${
                activeTab === 'clientes' ? 'title-cyan' : 'text-quiet'
              }`}
            >
              <Users className="w-5 h-5" />
              <span className="text-[9px] sm:text-[10px] font-bold whitespace-nowrap">Clientes</span>
            </button>
            <button
              type="button"
              onClick={() => setActiveTab('financeiro')}
              className={`min-h-[48px] flex flex-col items-center justify-center gap-0.5 ${
                activeTab === 'financeiro' ? 'title-cyan' : 'text-quiet'
              }`}
            >
              <DollarSign className="w-5 h-5" />
              <span className="text-[9px] sm:text-[10px] font-bold whitespace-nowrap">Caixa</span>
            </button>
            <button
              type="button"
              onClick={() => setActiveTab('ajustes')}
              className={`min-h-[48px] flex flex-col items-center justify-center gap-0.5 ${
                activeTab === 'ajustes' ? 'title-cyan' : 'text-quiet'
              }`}
            >
              <Settings className="w-5 h-5" />
              <span className="text-[9px] sm:text-[10px] font-bold whitespace-nowrap">Ajustes</span>
            </button>
          </div>
        ) : (
          <div className="grid grid-cols-4 h-16 items-center">
            <button
              type="button"
              onClick={() => setActiveTab('inicio')}
              className={`min-h-[48px] flex flex-col items-center justify-center gap-0.5 ${
                activeTab === 'inicio' ? 'title-cyan' : 'text-quiet'
              }`}
            >
              <Home className="w-5 h-5" />
              <span className="text-[10px] font-bold">Início</span>
            </button>
            <button
              type="button"
              onClick={goToTodayShortcut}
              className={`min-h-[48px] flex flex-col items-center justify-center gap-0.5 ${
                activeTab === 'agenda' && agendaMode === 'hoje' && agendaDate === getTodayISO()
                  ? 'title-cyan'
                  : 'text-quiet'
              }`}
            >
              <CalendarCheck className="w-5 h-5" />
              <span className="text-[10px] font-bold">Hoje</span>
            </button>
            <button
              type="button"
              onClick={() => {
                setAgendaMode('mes');
                setActiveTab('agenda');
              }}
              className={`min-h-[48px] flex flex-col items-center justify-center gap-0.5 ${
                activeTab === 'agenda' && agendaMode !== 'hoje' ? 'title-cyan' : 'text-quiet'
              }`}
            >
              <CalendarDays className="w-5 h-5" />
              <span className="text-[10px] font-bold">Agenda</span>
            </button>
            {role === 'client' ? (
              <button
                type="button"
                onClick={() => setActiveTab('historico')}
                className={`min-h-[48px] flex flex-col items-center justify-center gap-0.5 ${
                  activeTab === 'historico' ? 'title-cyan' : 'text-quiet'
                }`}
              >
                <History className="w-5 h-5" />
                <span className="text-[10px] font-bold">Histórico</span>
              </button>
            ) : (
              <button
                type="button"
                onClick={() => openBookingFlow()}
                className="min-h-[48px] flex flex-col items-center justify-center gap-0.5 subtitle-green"
              >
                <LogIn className="w-5 h-5" />
                <span className="text-[10px] font-bold">Agendar</span>
              </button>
            )}
          </div>
        )}
      </nav>

      {authOpen && (
        <AuthModal
          isOpen={authOpen}
          onClose={() => {
            setAuthOpen(false);
            pendingBookingRef.current = false;
          }}
          reasonMessage={authReason}
          needsClientProfile={needsClientProfile}
          unverifiedAdminUser={unverifiedAdminUser}
          onAdminVerified={() => {
            setUnverifiedAdminUser(null);
            setAuthRefreshKey((k) => k + 1);
          }}
          onPrepareSignupProfile={(draft) => {
            pendingSignupProfileRef.current =
              draft.firstName && draft.phone && draft.birthDate ? draft : null;
          }}
          onCompleteClientProfile={handleCompleteClientProfile}
        />
      )}

      {bookingOpen && (
        <BookingModal
          isOpen={bookingOpen}
          onClose={() => {
            setBookingOpen(false);
            setEditingAppointment(null);
            setPreselectedClientId(undefined);
          }}
          role={role}
          currentClient={currentClient}
          clients={state.clients}
          services={state.services}
          paymentMethods={state.paymentMethods}
          schedule={state.schedule}
          appointments={state.appointments}
          preselectedServiceId={preselectedServiceId}
          preselectedDate={preselectedDate}
          preselectedClientId={preselectedClientId}
          editingAppointment={editingAppointment}
          companyProfile={state.profile}
          onConfirmBooking={handleConfirmBooking}
          onUpdateBooking={handleUpdateBooking}
          onSaveClientAddresses={handleSaveClientAddresses}
        />
      )}

      {pixModalAppointment && (
        <PixDepositModal
          isOpen={Boolean(pixModalAppointment)}
          appointment={pixModalAppointment}
          profile={state.profile}
          onClose={() => setPixModalAppointment(null)}
        />
      )}
      <OfflineIndicator />
    </div>
  );
}
