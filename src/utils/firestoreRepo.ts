import {
  collection,
  doc,
  getDoc,
  getDocs,
  limit,
  orderBy,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  deleteDoc,
  where,
  writeBatch,
  Timestamp,
} from 'firebase/firestore';
import { db, handleFirestoreError, OperationType } from '../firebase';
import {
  AdminAccount,
  AppointmentRecord,
  BulletinPost,
  ClientRecord,
  CompanyProfile,
  PaymentMethod,
  SavedAddress,
  ServiceItem,
  ThemeMode,
  WorkSchedule,
} from '../types';
import { createInitialState } from '../data/seed';
import { getTodayISO, normalizePhone, normalizeText } from './format';

export interface PublicAppData {
  profile: CompanyProfile;
  theme: ThemeMode;
  schedule: WorkSchedule;
  bulletins: BulletinPost[];
  services: ServiceItem[];
  paymentMethods: PaymentMethod[];
  publicAppointments: AppointmentRecord[];
}

function tsToIso(value: unknown): string {
  if (value instanceof Timestamp) return value.toDate().toISOString();
  if (typeof value === 'string') return value;
  return new Date().toISOString();
}

function parseSavedAddresses(raw: unknown): SavedAddress[] {
  if (!Array.isArray(raw)) return [];
  return raw
    .filter((item): item is Record<string, unknown> => Boolean(item && typeof item === 'object'))
    .map((item, idx) => ({
      id: typeof item.id === 'string' && item.id ? item.id : `addr_${idx}`,
      label: typeof item.label === 'string' && item.label.trim() ? item.label.trim().slice(0, 40) : 'Endereço salvo',
      address: typeof item.address === 'string' ? item.address.trim().slice(0, 240) : '',
      ...(typeof item.placeId === 'string' && item.placeId ? { placeId: item.placeId.slice(0, 256) } : {}),
    }))
    .filter((item) => item.address.length > 0)
    .slice(0, 20);
}

function sanitizeSavedAddressesForWrite(list?: SavedAddress[]): SavedAddress[] {
  if (!Array.isArray(list)) return [];
  return list
    .map((item, idx) => {
      const address = item.address.trim().slice(0, 240);
      const label = (item.label || 'Endereço salvo').trim().slice(0, 40);
      const clean: SavedAddress = {
        id: (item.id || `addr_${idx}`).slice(0, 64),
        label: label || 'Endereço salvo',
        address,
      };
      if (item.placeId) clean.placeId = item.placeId.slice(0, 256);
      return clean;
    })
    .filter((item) => item.address.length > 0)
    .slice(0, 20);
}

/**
 * Loads non-PII public storefront data in bounded one-time reads (quota-efficient!).
 */
export async function fetchPublicAppData(options?: {
  skipPublicSlots?: boolean;
}): Promise<PublicAppData> {
  const defaults = createInitialState();
  const skipSlots = Boolean(options?.skipPublicSlots);
  const todayISO = getTodayISO();

  const [profileSnap, scheduleSnap, bulletinsSnap, servicesSnap, pmSnap, slotsSnap] =
    await Promise.all([
      getDoc(doc(db, 'settings', 'profile')).catch((e) => {
        handleFirestoreError(e, OperationType.GET, 'settings/profile');
      }),
      getDoc(doc(db, 'settings', 'schedule')).catch((e) => {
        handleFirestoreError(e, OperationType.GET, 'settings/schedule');
      }),
      getDocs(query(collection(db, 'bulletins'), limit(30))).catch((e) => {
        handleFirestoreError(e, OperationType.LIST, 'bulletins');
      }),
      getDocs(query(collection(db, 'services'), limit(50))).catch((e) => {
        handleFirestoreError(e, OperationType.LIST, 'services');
      }),
      getDocs(query(collection(db, 'paymentMethods'), limit(30))).catch((e) => {
        handleFirestoreError(e, OperationType.LIST, 'paymentMethods');
      }),
      skipSlots
        ? Promise.resolve(null)
        : getDocs(
            query(collection(db, 'publicSlots'), where('date', '>=', todayISO), limit(200))
          ).catch((e) => {
            handleFirestoreError(e, OperationType.LIST, 'publicSlots');
          }),
    ]);

  let profile: CompanyProfile = defaults.profile;
  let theme: ThemeMode = defaults.theme;
  if (profileSnap && profileSnap.exists()) {
    const data = profileSnap.data();
    const rawCompanyName = String(data.companyName || '').trim();
    const normalizedCompany = rawCompanyName.toLowerCase();
    const resolvedCompanyName =
      !rawCompanyName ||
      normalizedCompany === 'higiene e lav' ||
      normalizedCompany === 'hig e lav'
        ? defaults.profile.companyName
        : rawCompanyName;
    const rawOwnerName = String(data.ownerName || '').trim();
    const resolvedOwnerName =
      !rawOwnerName || rawOwnerName.toLowerCase() === 'rafael mendes'
        ? defaults.profile.ownerName
        : rawOwnerName;
    const rawTagline = String(data.tagline ?? '').trim();
    const resolvedTagline =
      !rawTagline || rawTagline.includes('Atendimento sob medida com orçamento claro')
        ? defaults.profile.tagline
        : rawTagline;
    const rawStory = String(data.story ?? '').trim();
    const resolvedStory =
      !rawStory || rawStory.includes('Há mais de 8 anos dedicados')
        ? defaults.profile.story
        : rawStory;
    const rawOwnerPhoto = String(data.ownerPhotoUrl || '').trim();
    const resolvedOwnerPhoto =
      !rawOwnerPhoto || rawOwnerPhoto.includes('owner_portrait_')
        ? defaults.profile.ownerPhotoUrl
        : rawOwnerPhoto;
    const rawBanner = String(data.bannerUrl || '').trim();
    const resolvedBanner =
      !rawBanner || rawBanner.includes('studio_banner_')
        ? defaults.profile.bannerUrl
        : rawBanner;
    const rawInsta = String(data.instagram ?? '').trim();
    const resolvedInsta =
      !rawInsta ||
      rawInsta === '@rafaelmendes.studio' ||
      rawInsta === '@higieneelav' ||
      rawInsta === '@higelav'
        ? defaults.profile.instagram
        : rawInsta;
    theme = data.theme === 'light' ? 'light' : 'dark';
    profile = {
      companyName: resolvedCompanyName,
      ownerName: resolvedOwnerName,
      tagline: resolvedTagline,
      story: resolvedStory,
      logoUrl: String(data.logoUrl || defaults.profile.logoUrl),
      ownerPhotoUrl: resolvedOwnerPhoto,
      bannerUrl: resolvedBanner,
      whatsapp: String(data.whatsapp || defaults.profile.whatsapp),
      instagram: resolvedInsta,
      address: String(data.address ?? defaults.profile.address),
      placeId: typeof data.placeId === 'string' && data.placeId ? data.placeId : undefined,
    };
  }

  let schedule: WorkSchedule = defaults.schedule;
  if (scheduleSnap && scheduleSnap.exists()) {
    const s = scheduleSnap.data();
    schedule = {
      workDays: Array.isArray(s.workDays) ? s.workDays : defaults.schedule.workDays,
      startTime: String(s.startTime || defaults.schedule.startTime),
      endTime: String(s.endTime || defaults.schedule.endTime),
      lunchStart: String(s.lunchStart || ''),
      lunchEnd: String(s.lunchEnd || ''),
      slotStepMinutes: Number(s.slotStepMinutes) || defaults.schedule.slotStepMinutes,
      defaultTravelBufferMinutes:
        typeof s.defaultTravelBufferMinutes === 'number' ? s.defaultTravelBufferMinutes : 0,
    };
  }

  const bulletins: BulletinPost[] = bulletinsSnap.empty
    ? defaults.bulletins
    : bulletinsSnap.docs.map((d) => {
        const b = d.data();
        return {
          id: d.id,
          title: String(b.title || ''),
          message: String(b.message || ''),
          date: String(b.date || ''),
          pinned: Boolean(b.pinned),
        };
      });

  const services: ServiceItem[] = servicesSnap.empty
    ? defaults.services
    : servicesSnap.docs.map((d) => {
        const s = d.data();
        return {
          id: d.id,
          name: String(s.name || ''),
          cashPrice: Number(s.cashPrice) || 0,
          installmentPrice: Number(s.installmentPrice) || 0,
          durationMinutes: Number(s.durationMinutes) || 30,
          description: String(s.description || ''),
          active: s.active !== false,
        };
      });

  const paymentMethods: PaymentMethod[] = pmSnap.empty
    ? defaults.paymentMethods
    : pmSnap.docs.map((d) => {
        const pm = d.data();
        return {
          id: d.id,
          name: String(pm.name || ''),
          category: pm.category === 'parcelado' ? 'parcelado' : 'avista',
          maxInstallments: typeof pm.maxInstallments === 'number' ? pm.maxInstallments : undefined,
        };
      });

  // Non-PII occupied slots shaped as minimal AppointmentRecord for the availability engine
  const publicAppointments: AppointmentRecord[] = slotsSnap
    ? slotsSnap.docs.map((d) => {
        const sl = d.data();
        return {
          id: d.id,
          clientId: '',
          clientName: '',
          clientPhone: '',
          date: String(sl.date || ''),
          startTime: String(sl.startTime || '08:00'),
          endTime: String(sl.endTime || '08:30'),
          totalDurationMinutes: Number(sl.totalDurationMinutes) || 30,
          services: [],
          paymentCategory: 'avista',
          paymentMethodId: '',
          paymentMethodName: '',
          installments: 1,
          installmentValue: 0,
          totalAmount: 0,
          paymentStatus: 'pendente',
          status: sl.status === 'cancelado' ? 'cancelado' : sl.status === 'concluido' ? 'concluido' : 'agendado',
          createdAt: '',
          createdByRole: 'client',
        };
      })
    : [];

  return { profile, theme, schedule, bulletins, services, paymentMethods, publicAppointments };
}

/**
 * Seeds initial Higelav defaults ONCE (explicitly triggered by Admin when DB is empty).
 * Also migrates legacy saved company names ("Higiene e Lav" / "Hig e Lav") to "Higelav".
 */
export async function seedInitialCatalogIfEmpty(): Promise<void> {
  const defaults = createInitialState();
  const profileRef = doc(db, 'settings', 'profile');
  const existing = await getDoc(profileRef).catch((e) =>
    handleFirestoreError(e, OperationType.GET, 'settings/profile')
  );
  if (existing.exists()) {
    const d = existing.data();
    const patch: Record<string, unknown> = {};
    const currentName = String(d.companyName || '').trim().toLowerCase();
    if (currentName === 'higiene e lav' || currentName === 'hig e lav') {
      patch.companyName = defaults.profile.companyName;
    }
    const currentOwner = String(d.ownerName || '').trim().toLowerCase();
    if (!currentOwner || currentOwner === 'rafael mendes') {
      patch.ownerName = defaults.profile.ownerName;
    }
    const currentTagline = String(d.tagline || '').trim();
    if (!currentTagline || currentTagline.includes('Atendimento sob medida com orçamento claro')) {
      patch.tagline = defaults.profile.tagline;
    }
    const currentStory = String(d.story || '').trim();
    if (!currentStory || currentStory.includes('Há mais de 8 anos dedicados')) {
      patch.story = defaults.profile.story;
    }
    const currentOwnerPhoto = String(d.ownerPhotoUrl || '').trim();
    if (!currentOwnerPhoto || currentOwnerPhoto.includes('owner_portrait_')) {
      patch.ownerPhotoUrl = defaults.profile.ownerPhotoUrl;
    }
    const currentBanner = String(d.bannerUrl || '').trim();
    if (!currentBanner || currentBanner.includes('studio_banner_')) {
      patch.bannerUrl = defaults.profile.bannerUrl;
    }
    const currentInsta = String(d.instagram || '').trim();
    if (
      !currentInsta ||
      currentInsta === '@rafaelmendes.studio' ||
      currentInsta === '@higieneelav' ||
      currentInsta === '@higelav'
    ) {
      patch.instagram = defaults.profile.instagram;
    }
    if (Object.keys(patch).length > 0) {
      patch.updatedAt = serverTimestamp();
      await updateDoc(profileRef, patch).catch((e) =>
        handleFirestoreError(e, OperationType.UPDATE, 'settings/profile')
      );
    }
    return;
  }

  const batch = writeBatch(db);
  batch.set(profileRef, {
    ...defaults.profile,
    theme: defaults.theme,
    updatedAt: serverTimestamp(),
  });
  batch.set(doc(db, 'settings', 'schedule'), {
    ...defaults.schedule,
    updatedAt: serverTimestamp(),
  });
  for (const b of defaults.bulletins.slice(0, 2)) {
    batch.set(doc(db, 'bulletins', b.id), {
      title: b.title,
      message: b.message,
      date: b.date,
      pinned: Boolean(b.pinned),
      createdAt: serverTimestamp(),
    });
  }
  for (const s of defaults.services.slice(0, 4)) {
    batch.set(doc(db, 'services', s.id), {
      name: s.name,
      normalizedName: normalizeText(s.name),
      cashPrice: s.cashPrice,
      installmentPrice: s.installmentPrice,
      durationMinutes: s.durationMinutes,
      description: s.description,
      active: s.active,
      updatedAt: serverTimestamp(),
    });
  }
  for (const pm of defaults.paymentMethods.slice(0, 4)) {
    const payload: Record<string, unknown> = {
      name: pm.name,
      category: pm.category,
    };
    if (pm.category === 'parcelado' && pm.maxInstallments) {
      payload.maxInstallments = pm.maxInstallments;
    }
    batch.set(doc(db, 'paymentMethods', pm.id), payload);
  }

  await batch.commit().catch((e) => handleFirestoreError(e, OperationType.WRITE, 'initial_seed'));
}

export async function saveProfileAndTheme(profile: CompanyProfile, theme: ThemeMode): Promise<void> {
  const companyName = profile.companyName.trim().slice(0, 100);
  const ownerName = profile.ownerName.trim().slice(0, 100);
  const whatsapp = profile.whatsapp.trim().slice(0, 30);

  if (!companyName) {
    throw new Error('Informe o nome da empresa.');
  }
  if (!ownerName) {
    throw new Error('Informe o nome do proprietário.');
  }
  if (whatsapp.length < 8) {
    throw new Error('Informe um WhatsApp válido com pelo menos 8 dígitos.');
  }
  if (profile.logoUrl.length > 290000) {
    throw new Error('A logo é muito grande. Escolha uma imagem mais leve.');
  }
  if (profile.ownerPhotoUrl.length > 290000) {
    throw new Error('A foto do proprietário é muito grande. Escolha uma imagem mais leve.');
  }
  if (profile.bannerUrl.length > 290000) {
    throw new Error('A imagem de fundo é muito grande. Escolha uma imagem mais leve.');
  }

  try {
    const payload: Record<string, unknown> = {
      companyName,
      ownerName,
      tagline: profile.tagline.trim().slice(0, 180),
      story: profile.story.trim().slice(0, 1500),
      logoUrl: profile.logoUrl,
      ownerPhotoUrl: profile.ownerPhotoUrl,
      bannerUrl: profile.bannerUrl,
      whatsapp,
      instagram: profile.instagram.trim().slice(0, 80),
      address: profile.address.trim().slice(0, 240),
      theme,
      updatedAt: serverTimestamp(),
    };
    if (profile.placeId) payload.placeId = profile.placeId.slice(0, 256);
    await setDoc(doc(db, 'settings', 'profile'), payload);
  } catch (e) {
    handleFirestoreError(e, OperationType.WRITE, 'settings/profile');
  }
}

export async function saveWorkSchedule(schedule: WorkSchedule): Promise<void> {
  if (!/^[0-2][0-9]:[0-5][0-9]$/.test(schedule.startTime) || !/^[0-2][0-9]:[0-5][0-9]$/.test(schedule.endTime)) {
    throw new Error('Informe horários de início e fim válidos (HH:MM).');
  }
  if (schedule.endTime <= schedule.startTime) {
    throw new Error('O fim do expediente precisa ser depois do início.');
  }
  const slotStep = Math.max(15, Math.min(60, Math.round(Number(schedule.slotStepMinutes) || 30)));
  try {
    const payload: Record<string, unknown> = {
      workDays: schedule.workDays,
      startTime: schedule.startTime,
      endTime: schedule.endTime,
      lunchStart: (schedule.lunchStart || '').slice(0, 5),
      lunchEnd: (schedule.lunchEnd || '').slice(0, 5),
      slotStepMinutes: slotStep,
      updatedAt: serverTimestamp(),
    };
    if (typeof schedule.defaultTravelBufferMinutes === 'number') {
      payload.defaultTravelBufferMinutes = Math.max(0, Math.min(120, Math.round(schedule.defaultTravelBufferMinutes)));
    }
    await setDoc(doc(db, 'settings', 'schedule'), payload);
  } catch (e) {
    handleFirestoreError(e, OperationType.WRITE, 'settings/schedule');
  }
}

export async function saveBulletinDoc(post: BulletinPost): Promise<void> {
  const title = post.title.trim().slice(0, 120);
  const message = post.message.trim().slice(0, 1000);
  if (!title || !message) {
    throw new Error('Preencha o título e a mensagem do aviso.');
  }
  try {
    await setDoc(doc(db, 'bulletins', post.id), {
      title,
      message,
      date: post.date,
      pinned: Boolean(post.pinned),
      createdAt: serverTimestamp(),
    });
  } catch (e) {
    handleFirestoreError(e, OperationType.WRITE, `bulletins/${post.id}`);
  }
}

export async function deleteBulletinDoc(id: string): Promise<void> {
  try {
    await deleteDoc(doc(db, 'bulletins', id));
  } catch (e) {
    handleFirestoreError(e, OperationType.DELETE, `bulletins/${id}`);
  }
}

export async function saveServiceDoc(srv: ServiceItem): Promise<void> {
  const name = srv.name.trim().slice(0, 100);
  const normalizedName = normalizeText(name).slice(0, 100);
  if (name.length < 2 || normalizedName.length < 2) {
    throw new Error('O nome do serviço precisa ter pelo menos 2 caracteres.');
  }
  if (!Number.isFinite(srv.cashPrice) || srv.cashPrice <= 0 || srv.cashPrice > 100000) {
    throw new Error('O valor à vista deve ser maior que zero e até R$ 100.000.');
  }
  if (!Number.isFinite(srv.installmentPrice) || srv.installmentPrice <= 0 || srv.installmentPrice > 100000) {
    throw new Error('O valor parcelado deve ser maior que zero e até R$ 100.000.');
  }
  if (!Number.isFinite(srv.durationMinutes) || srv.durationMinutes < 10 || srv.durationMinutes > 600) {
    throw new Error('O tempo do serviço deve ser entre 10 e 600 minutos.');
  }
  try {
    await setDoc(doc(db, 'services', srv.id), {
      name,
      normalizedName,
      cashPrice: srv.cashPrice,
      installmentPrice: srv.installmentPrice,
      durationMinutes: Math.round(srv.durationMinutes),
      description: srv.description.trim().slice(0, 600),
      active: srv.active,
      updatedAt: serverTimestamp(),
    });
  } catch (e) {
    handleFirestoreError(e, OperationType.WRITE, `services/${srv.id}`);
  }
}

export async function deleteServiceDoc(id: string): Promise<void> {
  try {
    await deleteDoc(doc(db, 'services', id));
  } catch (e) {
    handleFirestoreError(e, OperationType.DELETE, `services/${id}`);
  }
}

export async function savePaymentMethodDoc(pm: PaymentMethod): Promise<void> {
  const name = pm.name.trim().slice(0, 60);
  if (name.length < 2) {
    throw new Error('O nome da forma de pagamento deve ter pelo menos 2 caracteres.');
  }
  try {
    const payload: Record<string, unknown> = {
      name,
      category: pm.category,
    };
    if (pm.category === 'parcelado') {
      payload.maxInstallments = Math.max(2, Math.min(24, Math.round(pm.maxInstallments || 6)));
    }
    await setDoc(doc(db, 'paymentMethods', pm.id), payload);
  } catch (e) {
    handleFirestoreError(e, OperationType.WRITE, `paymentMethods/${pm.id}`);
  }
}

export async function deletePaymentMethodDoc(id: string): Promise<void> {
  try {
    await deleteDoc(doc(db, 'paymentMethods', id));
  } catch (e) {
    handleFirestoreError(e, OperationType.DELETE, `paymentMethods/${id}`);
  }
}

export async function fetchAdminPrivateData(adminUid: string): Promise<{
  clients: ClientRecord[];
  appointments: AppointmentRecord[];
  adminProfile: AdminAccount | null;
}> {
  const [clientsSnap, aptsSnap, adminSnap] = await Promise.all([
    getDocs(query(collection(db, 'clients'), orderBy('createdAt', 'desc'), limit(200))).catch((e) => {
      handleFirestoreError(e, OperationType.LIST, 'clients');
    }),
    getDocs(query(collection(db, 'appointments'), orderBy('date', 'desc'), limit(250))).catch((e) => {
      handleFirestoreError(e, OperationType.LIST, 'appointments');
    }),
    getDoc(doc(db, 'admins', adminUid)).catch((e) => {
      handleFirestoreError(e, OperationType.GET, `admins/${adminUid}`);
    }),
  ]);

  const clients: ClientRecord[] = clientsSnap.docs.map((d) => {
    const c = d.data();
    return {
      id: d.id,
      name: String(c.name || ''),
      birthDate: String(c.birthDate || ''),
      phone: String(c.phone || ''),
      address: String(c.address || ''),
      placeId: typeof c.placeId === 'string' && c.placeId ? c.placeId : undefined,
      savedAddresses: parseSavedAddresses(c.savedAddresses),
      createdAt: tsToIso(c.createdAt),
    };
  });

  const appointments: AppointmentRecord[] = aptsSnap.docs.map((d) => {
    const a = d.data();
    return {
      id: d.id,
      clientId: String(a.clientId || ''),
      clientName: String(a.clientName || ''),
      clientPhone: String(a.clientPhone || ''),
      date: String(a.date || ''),
      startTime: String(a.startTime || ''),
      endTime: String(a.endTime || ''),
      totalDurationMinutes: Number(a.totalDurationMinutes) || 30,
      services: Array.isArray(a.services) ? a.services : [],
      paymentCategory: a.paymentCategory === 'parcelado' ? 'parcelado' : 'avista',
      paymentMethodId: String(a.paymentMethodId || ''),
      paymentMethodName: String(a.paymentMethodName || ''),
      installments: Number(a.installments) || 1,
      installmentValue: Number(a.installmentValue) || 0,
      totalAmount: Number(a.totalAmount) || 0,
      paymentStatus: a.paymentStatus === 'pago' ? 'pago' : 'pendente',
      paidAt: typeof a.paidAt === 'string' ? a.paidAt : undefined,
      status: a.status === 'cancelado' ? 'cancelado' : a.status === 'concluido' ? 'concluido' : 'agendado',
      notes: typeof a.notes === 'string' ? a.notes : undefined,
      serviceAddress: typeof a.serviceAddress === 'string' ? a.serviceAddress : undefined,
      placeId: typeof a.placeId === 'string' && a.placeId ? a.placeId : undefined,
      travelMinutesBefore: typeof a.travelMinutesBefore === 'number' ? a.travelMinutesBefore : undefined,
      travelDistanceKm: typeof a.travelDistanceKm === 'number' ? a.travelDistanceKm : undefined,
      createdAt: tsToIso(a.createdAt),
      createdByRole: a.createdByRole === 'admin' ? 'admin' : 'client',
    };
  });

  let adminProfile: AdminAccount | null = null;
  if (adminSnap.exists()) {
    const a = adminSnap.data();
    adminProfile = {
      id: adminSnap.id,
      fullName: String(a.fullName || ''),
      email: String(a.email || ''),
      password: '',
      phone: String(a.phone || ''),
      instagram: String(a.instagram || ''),
      createdAt: new Date().toISOString(),
    };
  }

  return { clients, appointments, adminProfile };
}

export async function fetchClientPrivateData(uid: string): Promise<{
  client: ClientRecord | null;
  appointments: AppointmentRecord[];
}> {
  const [clientSnap, aptsSnap] = await Promise.all([
    getDoc(doc(db, 'clients', uid)).catch((e) => {
      handleFirestoreError(e, OperationType.GET, `clients/${uid}`);
    }),
    getDocs(
      query(collection(db, 'appointments'), where('clientUid', '==', uid), limit(100))
    ).catch((e) => {
      handleFirestoreError(e, OperationType.LIST, 'appointments');
    }),
  ]);

  let client: ClientRecord | null = null;
  if (clientSnap.exists()) {
    const c = clientSnap.data();
    client = {
      id: clientSnap.id,
      name: String(c.name || ''),
      birthDate: String(c.birthDate || ''),
      phone: String(c.phone || ''),
      address: String(c.address || ''),
      placeId: typeof c.placeId === 'string' && c.placeId ? c.placeId : undefined,
      savedAddresses: parseSavedAddresses(c.savedAddresses),
      createdAt: tsToIso(c.createdAt),
    };
  }

  const appointments: AppointmentRecord[] = aptsSnap.docs.map((d) => {
    const a = d.data();
    return {
      id: d.id,
      clientId: String(a.clientId || ''),
      clientName: String(a.clientName || ''),
      clientPhone: String(a.clientPhone || ''),
      date: String(a.date || ''),
      startTime: String(a.startTime || ''),
      endTime: String(a.endTime || ''),
      totalDurationMinutes: Number(a.totalDurationMinutes) || 30,
      services: Array.isArray(a.services) ? a.services : [],
      paymentCategory: a.paymentCategory === 'parcelado' ? 'parcelado' : 'avista',
      paymentMethodId: String(a.paymentMethodId || ''),
      paymentMethodName: String(a.paymentMethodName || ''),
      installments: Number(a.installments) || 1,
      installmentValue: Number(a.installmentValue) || 0,
      totalAmount: Number(a.totalAmount) || 0,
      paymentStatus: a.paymentStatus === 'pago' ? 'pago' : 'pendente',
      paidAt: typeof a.paidAt === 'string' ? a.paidAt : undefined,
      status: a.status === 'cancelado' ? 'cancelado' : a.status === 'concluido' ? 'concluido' : 'agendado',
      notes: typeof a.notes === 'string' ? a.notes : undefined,
      serviceAddress: typeof a.serviceAddress === 'string' ? a.serviceAddress : undefined,
      placeId: typeof a.placeId === 'string' && a.placeId ? a.placeId : undefined,
      travelMinutesBefore: typeof a.travelMinutesBefore === 'number' ? a.travelMinutesBefore : undefined,
      travelDistanceKm: typeof a.travelDistanceKm === 'number' ? a.travelDistanceKm : undefined,
      createdAt: tsToIso(a.createdAt),
      createdByRole: a.createdByRole === 'admin' ? 'admin' : 'client',
    };
  });

  return { client, appointments };
}

export async function createClientWithPhoneGuard(
  client: ClientRecord,
  ownerUid: string,
  email?: string
): Promise<void> {
  const digits = normalizePhone(client.phone);
  if (digits.length < 10 || digits.length > 15) {
    throw new Error('Informe um telefone/WhatsApp válido entre 10 e 15 dígitos (com DDD).');
  }
  const cleanAddresses = sanitizeSavedAddressesForWrite(client.savedAddresses);
  const batch = writeBatch(db);
  batch.set(doc(db, 'clients', client.id), {
    uid: ownerUid,
    name: client.name.trim().slice(0, 120),
    birthDate: (client.birthDate || '').slice(0, 10),
    phone: digits,
    address: client.address.trim().slice(0, 240),
    ...(client.placeId ? { placeId: client.placeId.slice(0, 256) } : {}),
    ...(cleanAddresses.length > 0 ? { savedAddresses: cleanAddresses } : {}),
    ...(email ? { email: email.trim().slice(0, 160) } : {}),
    createdAt: serverTimestamp(),
  });
  batch.set(doc(db, 'phoneIndex', digits), {
    ownerUid,
    createdAt: serverTimestamp(),
  });
  try {
    await batch.commit();
  } catch (e) {
    handleFirestoreError(e, OperationType.WRITE, `clients/${client.id}`);
  }
}

export async function updateClientDoc(client: ClientRecord): Promise<void> {
  const digits = normalizePhone(client.phone);
  if (digits.length < 10 || digits.length > 15) {
    throw new Error('Informe um telefone/WhatsApp válido entre 10 e 15 dígitos (com DDD).');
  }
  const cleanAddresses = sanitizeSavedAddressesForWrite(client.savedAddresses);
  try {
    await updateDoc(doc(db, 'clients', client.id), {
      name: client.name.trim().slice(0, 120),
      birthDate: (client.birthDate || '').slice(0, 10),
      phone: digits,
      address: client.address.trim().slice(0, 240),
      ...(client.placeId ? { placeId: client.placeId.slice(0, 256) } : {}),
      ...(cleanAddresses.length > 0 ? { savedAddresses: cleanAddresses } : {}),
      updatedAt: serverTimestamp(),
    });
  } catch (e) {
    handleFirestoreError(e, OperationType.UPDATE, `clients/${client.id}`);
  }
}

export async function saveClientAddressesDoc(
  clientId: string,
  savedAddresses: SavedAddress[],
  primaryAddress?: string
): Promise<void> {
  const cleanAddresses = sanitizeSavedAddressesForWrite(savedAddresses);
  const payload: Record<string, unknown> = {
    savedAddresses: cleanAddresses,
    updatedAt: serverTimestamp(),
  };
  if (typeof primaryAddress === 'string' && primaryAddress.trim()) {
    payload.address = primaryAddress.trim().slice(0, 240);
  }
  try {
    await updateDoc(doc(db, 'clients', clientId), payload);
  } catch (e) {
    handleFirestoreError(e, OperationType.UPDATE, `clients/${clientId}`);
  }
}

export async function createAppointmentAtomic(
  apt: AppointmentRecord,
  clientUid: string,
  newClient?: ClientRecord
): Promise<void> {
  const batch = writeBatch(db);

  if (newClient) {
    const digits = normalizePhone(newClient.phone);
    const cleanAddresses = sanitizeSavedAddressesForWrite(newClient.savedAddresses);
    batch.set(doc(db, 'clients', newClient.id), {
      uid: newClient.id,
      name: newClient.name.slice(0, 120),
      birthDate: newClient.birthDate.slice(0, 10),
      phone: digits,
      address: newClient.address.slice(0, 240),
      ...(newClient.placeId ? { placeId: newClient.placeId.slice(0, 256) } : {}),
      ...(cleanAddresses.length > 0 ? { savedAddresses: cleanAddresses } : {}),
      createdAt: serverTimestamp(),
    });
    batch.set(doc(db, 'phoneIndex', digits), {
      ownerUid: newClient.id,
      createdAt: serverTimestamp(),
    });
  }

  const aptPayload: Record<string, unknown> = {
    clientUid,
    clientId: apt.clientId,
    clientName: apt.clientName.slice(0, 120),
    clientPhone: apt.clientPhone.slice(0, 20),
    date: apt.date,
    startTime: apt.startTime,
    endTime: apt.endTime,
    totalDurationMinutes: apt.totalDurationMinutes,
    services: apt.services,
    paymentCategory: apt.paymentCategory,
    paymentMethodId: apt.paymentMethodId,
    paymentMethodName: apt.paymentMethodName.slice(0, 60),
    installments: apt.installments,
    installmentValue: apt.installmentValue,
    totalAmount: apt.totalAmount,
    paymentStatus: apt.paymentStatus,
    status: apt.status,
    createdByRole: apt.createdByRole,
    createdAt: serverTimestamp(),
  };
  if (apt.notes) aptPayload.notes = apt.notes.slice(0, 400);
  if (apt.serviceAddress) aptPayload.serviceAddress = apt.serviceAddress.slice(0, 240);
  if (apt.placeId) aptPayload.placeId = apt.placeId.slice(0, 256);
  if (typeof apt.travelMinutesBefore === 'number' && Number.isFinite(apt.travelMinutesBefore)) {
    aptPayload.travelMinutesBefore = Math.max(0, Math.min(300, Math.round(apt.travelMinutesBefore)));
  }
  if (typeof apt.travelDistanceKm === 'number' && Number.isFinite(apt.travelDistanceKm)) {
    aptPayload.travelDistanceKm = Math.max(0, Math.min(1000, Number(apt.travelDistanceKm.toFixed(1))));
  }

  batch.set(doc(db, 'appointments', apt.id), aptPayload);
  batch.set(doc(db, 'publicSlots', apt.id), {
    appointmentId: apt.id,
    ownerUid: clientUid,
    date: apt.date,
    startTime: apt.startTime,
    endTime: apt.endTime,
    totalDurationMinutes: apt.totalDurationMinutes,
    status: apt.status,
  });

  try {
    await batch.commit();
  } catch (e) {
    handleFirestoreError(e, OperationType.WRITE, `appointments/${apt.id}`);
  }
}

export async function toggleAppointmentPaidDoc(
  aptId: string,
  nextStatus: 'pago' | 'pendente'
): Promise<void> {
  try {
    await updateDoc(doc(db, 'appointments', aptId), {
      paymentStatus: nextStatus,
      ...(nextStatus === 'pago' ? { paidAt: new Date().toISOString() } : { paidAt: '' }),
      updatedAt: serverTimestamp(),
    });
  } catch (e) {
    handleFirestoreError(e, OperationType.UPDATE, `appointments/${aptId}`);
  }
}

export async function updateAppointmentStatusAtomic(
  aptId: string,
  status: AppointmentRecord['status']
): Promise<void> {
  const batch = writeBatch(db);
  batch.update(doc(db, 'appointments', aptId), {
    status,
    updatedAt: serverTimestamp(),
  });
  batch.update(doc(db, 'publicSlots', aptId), {
    status,
  });
  try {
    await batch.commit();
  } catch (e) {
    handleFirestoreError(e, OperationType.UPDATE, `appointments/${aptId}`);
  }
}

export async function updateAppointmentAtomic(apt: AppointmentRecord): Promise<void> {
  const aptRef = doc(db, 'appointments', apt.id);
  const slotRef = doc(db, 'publicSlots', apt.id);
  const batch = writeBatch(db);
  const aptUpdate: Record<string, unknown> = {
    clientId: apt.clientId,
    clientName: apt.clientName.trim().slice(0, 120),
    clientPhone: apt.clientPhone.slice(0, 20),
    date: apt.date,
    startTime: apt.startTime,
    endTime: apt.endTime,
    totalDurationMinutes: apt.totalDurationMinutes,
    services: apt.services,
    paymentCategory: apt.paymentCategory,
    paymentMethodId: apt.paymentMethodId,
    paymentMethodName: apt.paymentMethodName.slice(0, 60),
    installments: apt.installments,
    installmentValue: apt.installmentValue,
    totalAmount: apt.totalAmount,
    paymentStatus: apt.paymentStatus,
    status: apt.status,
    notes: (apt.notes || '').slice(0, 400),
    serviceAddress: (apt.serviceAddress || '').slice(0, 240),
    updatedAt: serverTimestamp(),
  };
  if (apt.placeId) aptUpdate.placeId = apt.placeId.slice(0, 256);
  if (typeof apt.travelMinutesBefore === 'number' && Number.isFinite(apt.travelMinutesBefore)) {
    aptUpdate.travelMinutesBefore = Math.max(0, Math.min(300, Math.round(apt.travelMinutesBefore)));
  }

  const slotSnap = await getDoc(slotRef).catch(() => null);
  batch.update(aptRef, aptUpdate);
  if (slotSnap && slotSnap.exists()) {
    batch.update(slotRef, {
      date: apt.date,
      startTime: apt.startTime,
      endTime: apt.endTime,
      totalDurationMinutes: apt.totalDurationMinutes,
      status: apt.status,
    });
  } else {
    batch.set(slotRef, {
      appointmentId: apt.id,
      ownerUid: apt.clientId,
      date: apt.date,
      startTime: apt.startTime,
      endTime: apt.endTime,
      totalDurationMinutes: apt.totalDurationMinutes,
      status: apt.status,
    });
  }
  try {
    await batch.commit();
  } catch (e) {
    handleFirestoreError(e, OperationType.UPDATE, `appointments/${apt.id}`);
  }
}

export async function deleteAppointmentAtomic(aptId: string): Promise<void> {
  const batch = writeBatch(db);
  batch.delete(doc(db, 'appointments', aptId));
  batch.delete(doc(db, 'publicSlots', aptId));
  try {
    await batch.commit();
  } catch (e) {
    handleFirestoreError(e, OperationType.DELETE, `appointments/${aptId}`);
  }
}

export async function saveAdminProfileDoc(admin: AdminAccount, uid: string): Promise<void> {
  const fullName = admin.fullName.trim().slice(0, 120);
  const phone = normalizePhone(admin.phone).slice(0, 20);
  if (fullName.length < 2) {
    throw new Error('Informe o nome completo do administrador.');
  }
  if (phone.length < 8 || phone.length > 20) {
    throw new Error('Informe um telefone/WhatsApp válido com pelo menos 8 dígitos.');
  }
  try {
    await setDoc(doc(db, 'admins', uid), {
      uid,
      fullName,
      email: admin.email.trim().slice(0, 160),
      phone,
      instagram: admin.instagram.trim().slice(0, 80),
      updatedAt: serverTimestamp(),
    });
  } catch (e) {
    handleFirestoreError(e, OperationType.WRITE, `admins/${uid}`);
  }
}
