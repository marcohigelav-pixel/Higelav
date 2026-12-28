export type ThemeMode = 'dark' | 'light';

export type UserRole = 'visitor' | 'client' | 'admin';

export type PaymentCategory = 'avista' | 'parcelado';

export type PaymentStatus = 'pendente' | 'pago';

export type AppointmentStatus = 'aguardando_sinal' | 'agendado' | 'concluido' | 'cancelado';

export type PixKeyType = 'telefone' | 'cpf' | 'cnpj' | 'email' | 'aleatoria';

export type AgendaViewMode = 'hoje' | 'semana' | 'mes' | 'ano';

export type RankingPeriod = 'mensal' | 'anual' | 'geral';

export type FinancePeriod = 'semana' | 'mes' | 'ano' | 'personalizado';

export interface AdminAccount {
  id: string;
  fullName: string; // Functions as admin login
  email: string;
  password: string; // Stored locally for client-only demo mode
  phone: string;
  instagram: string;
  createdAt: string;
}

export interface CompanyProfile {
  companyName: string;
  ownerName: string;
  tagline: string;
  story: string;
  logoUrl: string;
  ownerPhotoUrl: string;
  bannerUrl: string;
  whatsapp: string;
  instagram: string;
  address: string;
  placeId?: string;
  depositEnabled?: boolean;
  depositPercent?: number;
  pixKey?: string;
  pixKeyType?: PixKeyType;
  pixRecipientName?: string;
  pixCity?: string;
}

export interface BulletinPost {
  id: string;
  title: string;
  message: string;
  date: string; // YYYY-MM-DD
  pinned?: boolean;
}

export interface ServiceItem {
  id: string;
  name: string;
  cashPrice: number; // Valor à vista
  installmentPrice: number; // Valor parcelado
  durationMinutes: number;
  description: string;
  active: boolean;
}

export interface SavedAddress {
  id: string;
  label: string;
  address: string;
  placeId?: string;
}

export interface ClientRecord {
  id: string;
  name: string;
  birthDate: string; // YYYY-MM-DD
  phone: string; // Normalized digits for uniqueness check
  address: string;
  placeId?: string;
  savedAddresses?: SavedAddress[];
  createdAt: string;
}

export interface PaymentMethod {
  id: string;
  name: string;
  category: PaymentCategory;
  maxInstallments?: number; // Relevant when category === 'parcelado'
}

export interface WorkSchedule {
  workDays: number[]; // 0 = Sun, 1 = Mon, ..., 6 = Sat
  startTime: string; // HH:MM
  endTime: string; // HH:MM
  lunchStart: string; // HH:MM or ''
  lunchEnd: string; // HH:MM or ''
  slotStepMinutes: number; // Interval granularity to propose slots (e.g., 15)
  defaultTravelBufferMinutes?: number; // Default buffer between appointments (0..120)
}

export interface AppointmentServiceSnapshot {
  serviceId: string;
  name: string;
  cashPrice: number;
  installmentPrice: number;
  durationMinutes: number;
}

export interface AppointmentRecord {
  id: string;
  clientId: string;
  clientName: string;
  clientPhone: string;
  date: string; // YYYY-MM-DD
  startTime: string; // HH:MM
  endTime: string; // HH:MM
  totalDurationMinutes: number;
  services: AppointmentServiceSnapshot[];
  paymentCategory: PaymentCategory;
  paymentMethodId: string;
  paymentMethodName: string;
  installments: number; // 1 for à vista
  installmentValue: number;
  totalAmount: number;
  paymentStatus: PaymentStatus;
  paidAt?: string;
  depositPercent?: number;
  depositAmount?: number;
  depositPaid?: boolean;
  depositPaidAt?: string;
  status: AppointmentStatus;
  notes?: string;
  serviceAddress?: string;
  placeId?: string;
  travelMinutesBefore?: number;
  travelDistanceKm?: number;
  createdAt: string;
  createdByRole: 'admin' | 'client';
}

export interface AppState {
  theme: ThemeMode;
  admin: AdminAccount | null;
  profile: CompanyProfile;
  bulletins: BulletinPost[];
  services: ServiceItem[];
  clients: ClientRecord[];
  paymentMethods: PaymentMethod[];
  schedule: WorkSchedule;
  appointments: AppointmentRecord[];
}

export interface SessionState {
  role: UserRole;
  clientId?: string;
}
