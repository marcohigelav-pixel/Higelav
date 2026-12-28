import React, { useEffect, useMemo, useRef, useState } from 'react';
import { X, Check, Clock, Calendar, CreditCard, Wallet, UserPlus, AlertCircle, Navigation, ExternalLink, MessageCircle, AlertTriangle, Loader2, MapPin, Plus, Trash2, QrCode } from 'lucide-react';
import { formatUserFriendlyError } from '../firebase';
import {
  AppointmentRecord,
  ClientRecord,
  CompanyProfile,
  PaymentCategory,
  PaymentMethod,
  SavedAddress,
  ServiceItem,
  UserRole,
  WorkSchedule,
} from '../types';
import {
  buildGoogleMapsDirectionsUrl,
  buildWhatsAppUrl,
  computeAvailableSlots,
  formatCurrency,
  formatDateBR,
  formatDuration,
  formatPhoneDisplay,
  formatWeekdayShort,
  generateId,
  getTodayISO,
  hasTimeConflict,
  isWorkingDay,
  normalizePhone,
  timeToMinutes,
} from '../utils/format';
import { AddressAutocompleteInput } from './AddressAutocompleteInput';
import { calculateDepositAmount } from '../utils/pix';

interface BookingModalProps {
  isOpen: boolean;
  onClose: () => void;
  role: UserRole;
  currentClient: ClientRecord | null;
  clients: ClientRecord[];
  services: ServiceItem[];
  paymentMethods: PaymentMethod[];
  schedule: WorkSchedule;
  appointments: AppointmentRecord[];
  preselectedServiceId?: string;
  preselectedDate?: string;
  preselectedClientId?: string;
  editingAppointment?: AppointmentRecord | null;
  companyProfile: CompanyProfile;
  onConfirmBooking: (appointment: AppointmentRecord, newClient?: ClientRecord) => void | Promise<void>;
  onUpdateBooking?: (appointment: AppointmentRecord) => void | Promise<void>;
  onSaveClientAddresses?: (clientId: string, savedAddresses: SavedAddress[], primaryAddress?: string) => Promise<void>;
}

export function BookingModal({
  isOpen,
  onClose,
  role,
  currentClient,
  clients,
  services,
  paymentMethods,
  schedule,
  appointments,
  preselectedServiceId,
  preselectedDate,
  preselectedClientId,
  editingAppointment,
  companyProfile,
  onConfirmBooking,
  onUpdateBooking,
  onSaveClientAddresses,
}: BookingModalProps) {
  const isEditing = Boolean(editingAppointment);

  const activeServices = useMemo(() => {
    const base = services.filter((s) => s.active);
    if (!editingAppointment) return base;
    const missing = editingAppointment.services
      .filter((es) => !base.some((s) => s.id === es.serviceId))
      .map(
        (es): ServiceItem => ({
          id: es.serviceId,
          name: es.name,
          cashPrice: es.cashPrice,
          installmentPrice: es.installmentPrice,
          durationMinutes: es.durationMinutes,
          description: '',
          active: true,
        })
      );
    return [...base, ...missing];
  }, [services, editingAppointment]);

  const [selectedServiceIds, setSelectedServiceIds] = useState<string[]>(() => {
    if (editingAppointment) return editingAppointment.services.map((s) => s.serviceId);
    return preselectedServiceId ? [preselectedServiceId] : activeServices[0] ? [activeServices[0].id] : [];
  });
  const todayISO = getTodayISO();
  const [date, setDate] = useState<string>(() => {
    if (editingAppointment) return editingAppointment.date;
    return preselectedDate && preselectedDate >= todayISO ? preselectedDate : todayISO;
  });
  const [selectedSlot, setSelectedSlot] = useState<string>(() => editingAppointment?.startTime || '');
  const [paymentCategory, setPaymentCategory] = useState<PaymentCategory>(
    () => editingAppointment?.paymentCategory || 'avista'
  );
  const [selectedMethodId, setSelectedMethodId] = useState<string>(() => {
    if (editingAppointment) return editingAppointment.paymentMethodId;
    const first = paymentMethods.find((p) => p.category === 'avista');
    return first ? first.id : '';
  });
  const [installments, setInstallments] = useState<number>(() =>
    editingAppointment?.installments && editingAppointment.installments >= 2
      ? editingAppointment.installments
      : 2
  );
  const [notes, setNotes] = useState(() => editingAppointment?.notes || '');

  // Admin client selection / inline quick create
  const initialClient =
    (preselectedClientId && clients.find((c) => c.id === preselectedClientId)) ||
    currentClient ||
    clients[0] ||
    null;

  const [selectedClientId, setSelectedClientId] = useState<string>(
    () => editingAppointment?.clientId || initialClient?.id || ''
  );
  const [createNewClient, setCreateNewClient] = useState(false);
  const [newCliName, setNewCliName] = useState('');
  const [newCliBirth, setNewCliBirth] = useState('');
  const [newCliPhone, setNewCliPhone] = useState('');
  const [newCliAddress, setNewCliAddress] = useState('');
  const [newCliPlaceId, setNewCliPlaceId] = useState<string | undefined>(undefined);

  // Service location & multiple saved addresses
  const [serviceAddress, setServiceAddress] = useState(
    () => editingAppointment?.serviceAddress || initialClient?.address || initialClient?.savedAddresses?.[0]?.address || ''
  );
  const [servicePlaceId, setServicePlaceId] = useState<string | undefined>(
    () => editingAppointment?.placeId || initialClient?.placeId || initialClient?.savedAddresses?.[0]?.placeId
  );
  const [addingNewAddress, setAddingNewAddress] = useState(() => {
    if (editingAppointment?.serviceAddress) return false;
    const hasSaved = Boolean(
      initialClient?.savedAddresses?.length || initialClient?.address?.trim()
    );
    return !hasSaved;
  });
  const [newAddressLabel, setNewAddressLabel] = useState('');
  const [saveAddressForFuture, setSaveAddressForFuture] = useState(true);
  const [manualTravelMinutes, setManualTravelMinutes] = useState<string>(() => {
    if (typeof editingAppointment?.travelMinutesBefore === 'number') {
      return String(editingAppointment.travelMinutesBefore);
    }
    return schedule.defaultTravelBufferMinutes ? String(schedule.defaultTravelBufferMinutes) : '';
  });

  const lastSyncedClientIdRef = useRef<string>(
    editingAppointment?.clientId || initialClient?.id || ''
  );

  const [error, setError] = useState('');
  const [saving, setSaving] = useState(false);

  const activeClientObj = useMemo(() => {
    if (role === 'admin') {
      if (createNewClient) return null;
      return clients.find((c) => c.id === selectedClientId) || null;
    }
    return currentClient;
  }, [role, createNewClient, clients, selectedClientId, currentClient]);

  const savedAddressList = useMemo<SavedAddress[]>(() => {
    if (!activeClientObj) return [];
    const list: SavedAddress[] = [...(activeClientObj.savedAddresses || [])];
    const primary = activeClientObj.address?.trim();
    if (
      primary &&
      !list.some((item) => item.address.trim().toLowerCase() === primary.toLowerCase())
    ) {
      list.unshift({
        id: 'primary',
        label: 'Principal',
        address: primary,
        placeId: activeClientObj.placeId,
      });
    }
    return list;
  }, [activeClientObj]);

  const selectedServices = useMemo(
    () => activeServices.filter((s) => selectedServiceIds.includes(s.id)),
    [activeServices, selectedServiceIds]
  );

  const totals = useMemo(() => {
    const cash = selectedServices.reduce((sum, s) => sum + s.cashPrice, 0);
    const installment = selectedServices.reduce((sum, s) => sum + s.installmentPrice, 0);
    const duration = selectedServices.reduce((sum, s) => sum + s.durationMinutes, 0);
    return { cash, installment, duration };
  }, [selectedServices]);

  const filteredMethods = useMemo(
    () => paymentMethods.filter((pm) => pm.category === paymentCategory),
    [paymentMethods, paymentCategory]
  );

  const activeMethod = useMemo(() => {
    return (
      filteredMethods.find((pm) => pm.id === selectedMethodId) || filteredMethods[0] || null
    );
  }, [filteredMethods, selectedMethodId]);

  const maxInstallments = Math.max(2, activeMethod?.maxInstallments || 6);
  const effectiveInstallments =
    paymentCategory === 'parcelado' ? Math.min(Math.max(2, installments), maxInstallments) : 1;

  const finalTotal = paymentCategory === 'avista' ? totals.cash : totals.installment;
  const installmentValue =
    paymentCategory === 'parcelado' && effectiveInstallments > 0
      ? finalTotal / effectiveInstallments
      : finalTotal;

  const depositPercent = Math.max(0, Math.min(100, Number(companyProfile.depositPercent ?? 10)));
  const depositActive =
    role !== 'admin' &&
    !isEditing &&
    Boolean(companyProfile.depositEnabled && depositPercent > 0 && companyProfile.pixKey?.trim());
  const depositAmount = depositActive ? calculateDepositAmount(finalTotal, depositPercent) : 0;

  const workingDay = useMemo(() => isWorkingDay(date, schedule), [date, schedule]);

  const parsedTravelMin =
    manualTravelMinutes.trim() !== '' ? Math.max(0, Number(manualTravelMinutes) || 0) : 0;
  const effectiveTravelBuffer =
    role === 'admin'
      ? manualTravelMinutes.trim() !== ''
        ? parsedTravelMin
        : schedule.defaultTravelBufferMinutes || 0
      : schedule.defaultTravelBufferMinutes || 0;

  const slots = useMemo(
    () =>
      computeAvailableSlots(
        date,
        totals.duration,
        schedule,
        appointments,
        editingAppointment?.id,
        effectiveTravelBuffer
      ),
    [date, totals.duration, schedule, appointments, editingAppointment?.id, effectiveTravelBuffer]
  );

  const chosenSlotObj = useMemo(
    () => slots.find((s) => s.startTime === selectedSlot && s.available) || null,
    [slots, selectedSlot]
  );

  // Keep serviceAddress synced only when admin actually switches client in dropdown
  useEffect(() => {
    if (role !== 'admin' || createNewClient) return;
    if (lastSyncedClientIdRef.current === selectedClientId) return;
    lastSyncedClientIdRef.current = selectedClientId;
    const found = clients.find((c) => c.id === selectedClientId);
    if (found) {
      const firstAddr = found.savedAddresses?.[0]?.address || found.address || '';
      setServiceAddress(firstAddr);
      setServicePlaceId(found.savedAddresses?.[0]?.placeId || found.placeId);
      setAddingNewAddress(!firstAddr);
    }
  }, [role, createNewClient, selectedClientId, clients]);

  // Identify previous active booking on selected date (ADMIN ONLY — privacy boundary!)
  const previousBooking = useMemo(() => {
    if (role !== 'admin' || !chosenSlotObj) return null;
    const slotStart = timeToMinutes(chosenSlotObj.startTime);
    const sameDay = appointments
      .filter(
        (a) =>
          a.date === date &&
          a.status !== 'cancelado' &&
          a.id !== editingAppointment?.id &&
          timeToMinutes(a.endTime) <= slotStart
      )
      .sort((a, b) => timeToMinutes(b.endTime) - timeToMinutes(a.endTime));
    return sameDay[0] || null;
  }, [role, appointments, date, chosenSlotObj, editingAppointment?.id]);

  // For Admin: previous client's address or company base. For Client: ONLY company base (never expose another client's address!)
  const routeOriginInfo = useMemo(() => {
    if (role === 'admin' && previousBooking) {
      const prevClient = clients.find((c) => c.id === previousBooking.clientId);
      const addr = (previousBooking.serviceAddress || prevClient?.address || '').trim();
      if (addr) {
        return {
          address: addr,
          label: `Após ${previousBooking.clientName} (${previousBooking.endTime})`,
          endMinutes: timeToMinutes(previousBooking.endTime),
        };
      }
    }
    if (companyProfile.address.trim()) {
      return {
        address: companyProfile.address.trim(),
        label: `Saída da base (${companyProfile.companyName})`,
        endMinutes: null as number | null,
      };
    }
    return null;
  }, [role, previousBooking, clients, companyProfile]);

  const gapFromPrevious =
    chosenSlotObj && routeOriginInfo && routeOriginInfo.endMinutes !== null
      ? timeToMinutes(chosenSlotObj.startTime) - routeOriginInfo.endMinutes
      : null;

  const destinationAddress = (createNewClient ? newCliAddress : serviceAddress).trim();
  const helpWhatsappUrl = buildWhatsAppUrl(
    companyProfile.whatsapp,
    `Olá ${companyProfile.ownerName}! Estou com uma dúvida sobre o agendamento na ${companyProfile.companyName}.`
  );
  const overtimeWhatsappUrl = chosenSlotObj?.overtime
    ? buildWhatsAppUrl(
        companyProfile.whatsapp,
        `Olá ${companyProfile.ownerName}! Gostaria de confirmar a disponibilidade para o horário ${formatDateBR(date)} das ${chosenSlotObj.startTime} às ${chosenSlotObj.endTime}, pois ultrapassa o fim do expediente (${schedule.endTime}).`
      )
    : helpWhatsappUrl;

  if (!isOpen) return null;

  const toggleService = (id: string) => {
    setError('');
    setSelectedSlot('');
    setSelectedServiceIds((prev) =>
      prev.includes(id) ? prev.filter((item) => item !== id) : [...prev, id]
    );
  };

  const handleCategoryChange = (cat: PaymentCategory) => {
    setPaymentCategory(cat);
    const first = paymentMethods.find((p) => p.category === cat);
    setSelectedMethodId(first ? first.id : '');
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');

    if (selectedServices.length === 0) {
      setError('Selecione pelo menos 1 serviço para agendar.');
      return;
    }

    if (date < getTodayISO()) {
      setError('Não é possível agendar em datas retroativas. Escolha hoje ou uma data futura.');
      return;
    }

    if (!workingDay) {
      setError('O dia selecionado não faz parte do expediente de atendimento.');
      return;
    }

    if (!chosenSlotObj) {
      setError('Selecione um horário disponível para evitar conflito com outro agendamento.');
      return;
    }

    if (!activeMethod) {
      setError('Selecione uma forma de pagamento.');
      return;
    }

    // Revalidate conflict rigorously before saving (Hipóteses 1, 2 e 3)
    const conflictError = hasTimeConflict(
      date,
      chosenSlotObj.startTime,
      chosenSlotObj.endTime,
      schedule,
      appointments,
      editingAppointment?.id,
      effectiveTravelBuffer
    );
    if (conflictError) {
      setError(conflictError);
      return;
    }

    let targetClient: ClientRecord | undefined;
    let newlyCreatedClient: ClientRecord | undefined;

    if (role === 'admin') {
      if (createNewClient) {
        const digits = normalizePhone(newCliPhone);
        if (newCliName.trim().length < 2 || digits.length < 10 || digits.length > 15) {
          setError('Preencha nome completo e WhatsApp válido com DDD (10 a 15 dígitos).');
          return;
        }
        if (clients.some((c) => normalizePhone(c.phone) === digits)) {
          setError('Este telefone já está cadastrado. Selecione o cliente na lista.');
          return;
        }
        const cleanNewAddr = newCliAddress.trim();
        newlyCreatedClient = {
          id: generateId('cli'),
          name: newCliName.trim(),
          birthDate: newCliBirth || '',
          phone: digits,
          address: cleanNewAddr,
          placeId: newCliPlaceId,
          savedAddresses: cleanNewAddr
            ? [{ id: generateId('addr'), label: 'Casa', address: cleanNewAddr, placeId: newCliPlaceId }]
            : [],
          createdAt: new Date().toISOString(),
        };
        targetClient = newlyCreatedClient;
      } else {
        targetClient = clients.find((c) => c.id === selectedClientId);
        if (!targetClient) {
          setError('Selecione um cliente cadastrado ou cadastre um novo.');
          return;
        }
      }
    } else if (currentClient) {
      targetClient = currentClient;
    }

    if (!targetClient) {
      setError('Identificação do cliente necessária para concluir o agendamento.');
      return;
    }

    const resolvedAddress = (createNewClient ? newCliAddress : serviceAddress).trim();
    if (resolvedAddress.length < 4) {
      setError('Informe o endereço completo onde o serviço será realizado.');
      return;
    }
    const resolvedPlaceId =
      (createNewClient ? newCliPlaceId : servicePlaceId) || targetClient.placeId;

    const persistAddressIfNeeded = async () => {
      if (createNewClient || !onSaveClientAddresses || !saveAddressForFuture || !targetClient) return;
      const alreadyExists = savedAddressList.some(
        (item) => item.address.trim().toLowerCase() === resolvedAddress.toLowerCase()
      );
      if (alreadyExists) return;
      const label = newAddressLabel.trim() || (savedAddressList.length === 0 ? 'Casa' : `Endereço ${savedAddressList.length + 1}`);
      const nextList: SavedAddress[] = [
        ...savedAddressList.filter((item) => item.id !== 'primary'),
        ...(savedAddressList.some((item) => item.id === 'primary')
          ? [{
              id: generateId('addr'),
              label: 'Principal',
              address: savedAddressList.find((item) => item.id === 'primary')!.address,
              placeId: savedAddressList.find((item) => item.id === 'primary')!.placeId,
            }]
          : []),
        {
          id: generateId('addr'),
          label: label.slice(0, 40),
          address: resolvedAddress,
          ...(resolvedPlaceId ? { placeId: resolvedPlaceId } : {}),
        },
      ].slice(0, 20);
      await onSaveClientAddresses(
        targetClient.id,
        nextList,
        targetClient.address?.trim() ? undefined : resolvedAddress
      );
    };

    if (editingAppointment && onUpdateBooking) {
      const updated: AppointmentRecord = {
        ...editingAppointment,
        clientId: targetClient.id,
        clientName: targetClient.name,
        clientPhone: targetClient.phone,
        date,
        startTime: chosenSlotObj.startTime,
        endTime: chosenSlotObj.endTime,
        totalDurationMinutes: totals.duration,
        services: selectedServices.map((s) => ({
          serviceId: s.id,
          name: s.name,
          cashPrice: s.cashPrice,
          installmentPrice: s.installmentPrice,
          durationMinutes: s.durationMinutes,
        })),
        paymentCategory,
        paymentMethodId: activeMethod.id,
        paymentMethodName: activeMethod.name,
        installments: effectiveInstallments,
        installmentValue: Number(installmentValue.toFixed(2)),
        totalAmount: Number(finalTotal.toFixed(2)),
        notes: notes.trim() || undefined,
        serviceAddress: resolvedAddress,
        placeId: resolvedPlaceId,
        travelMinutesBefore: effectiveTravelBuffer > 0 ? effectiveTravelBuffer : undefined,
      };
      setSaving(true);
      try {
        await persistAddressIfNeeded();
        await onUpdateBooking(updated);
        onClose();
      } catch (err) {
        setError(formatUserFriendlyError(err, 'Erro ao atualizar agendamento. Tente novamente.'));
      } finally {
        setSaving(false);
      }
      return;
    }

    const appointment: AppointmentRecord = {
      id: generateId('apt'),
      clientId: targetClient.id,
      clientName: targetClient.name,
      clientPhone: targetClient.phone,
      date,
      startTime: chosenSlotObj.startTime,
      endTime: chosenSlotObj.endTime,
      totalDurationMinutes: totals.duration,
      services: selectedServices.map((s) => ({
        serviceId: s.id,
        name: s.name,
        cashPrice: s.cashPrice,
        installmentPrice: s.installmentPrice,
        durationMinutes: s.durationMinutes,
      })),
      paymentCategory,
      paymentMethodId: activeMethod.id,
      paymentMethodName: activeMethod.name,
      installments: effectiveInstallments,
      installmentValue: Number(installmentValue.toFixed(2)),
      totalAmount: Number(finalTotal.toFixed(2)),
      paymentStatus: 'pendente',
      ...(depositActive && depositAmount > 0
        ? {
            depositPercent,
            depositAmount,
            depositPaid: false,
            status: 'aguardando_sinal' as const,
          }
        : {
            status: 'agendado' as const,
          }),
      notes: notes.trim() || undefined,
      serviceAddress: resolvedAddress,
      placeId: resolvedPlaceId,
      travelMinutesBefore: effectiveTravelBuffer > 0 ? effectiveTravelBuffer : undefined,
      createdAt: new Date().toISOString(),
      createdByRole: role === 'admin' ? 'admin' : 'client',
    };

    setSaving(true);
    try {
      await persistAddressIfNeeded();
      await onConfirmBooking(appointment, newlyCreatedClient);
      onClose();
    } catch (err) {
      setError(formatUserFriendlyError(err, 'Erro ao salvar agendamento. Tente novamente.'));
    } finally {
      setSaving(false);
    }
  };

  const workDaysLabel = schedule.workDays.map(formatWeekdayShort).join(', ');
  const availableCount = slots.filter((s) => s.available).length;

  return (
    <div className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/75 backdrop-blur-sm p-0 sm:p-4">
      <form
        onSubmit={handleSubmit}
        className="app-surface w-full sm:max-w-2xl rounded-t-3xl sm:rounded-3xl max-h-[92vh] flex flex-col overflow-hidden shadow-2xl"
      >
        {/* Header */}
        <div className="px-5 pt-3 pb-4 sm:p-6 border-b app-border shrink-0">
          <div className="w-10 h-1.5 rounded-full bg-slate-500/40 mx-auto mb-3 sm:hidden" />
          <div className="flex items-start justify-between gap-4">
            <div>
              <h2 className="text-xl font-bold title-cyan">
                {isEditing ? 'Editar Agendamento' : 'Novo Agendamento'}
              </h2>
              <p className="text-xs sm:text-sm text-subtle mt-0.5">
                {isEditing
                  ? 'Atualize os serviços, data, horário ou endereço. O sistema verifica conflitos automaticamente.'
                  : 'Selecione um ou mais serviços para somar valores e tempo automaticamente.'}
              </p>
            </div>
            <button
              type="button"
              onClick={onClose}
              className="min-w-[44px] min-h-[44px] rounded-2xl flex items-center justify-center hover:bg-slate-500/15 text-subtle shrink-0"
              aria-label="Fechar"
            >
              <X className="w-5 h-5" />
            </button>
          </div>
        </div>

        {/* Scrollable body */}
        <div className="flex-1 overflow-y-auto p-5 sm:p-6 space-y-6">
          {error && (
            <div className="flex items-start gap-2.5 p-3.5 rounded-2xl bg-red-500/15 border border-red-500/30 text-sm text-red-400">
              <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
              <span>{error}</span>
            </div>
          )}

          {/* Admin: Client selection */}
          {role === 'admin' && (
            <section className="space-y-3">
              <div className="flex items-center justify-between gap-2">
                <h3 className="text-sm font-bold subtitle-green">1. Cliente</h3>
                <button
                  type="button"
                  onClick={() => setCreateNewClient((v) => !v)}
                  className="text-xs font-bold title-cyan flex items-center gap-1 min-h-[36px] px-2.5 rounded-xl hover:bg-[#02AAFE]/10"
                >
                  <UserPlus className="w-3.5 h-3.5" />
                  {createNewClient ? 'Escolher existente' : 'Cadastrar novo'}
                </button>
              </div>

              {!createNewClient ? (
                <select
                  value={selectedClientId}
                  onChange={(e) => setSelectedClientId(e.target.value)}
                  className="w-full min-h-[48px] px-4 rounded-2xl bg-slate-500/10 border app-border text-sm text-body focus:outline-none focus:ring-2 focus:ring-[#02AAFE]"
                >
                  {clients.length === 0 && <option value="">Nenhum cliente cadastrado</option>}
                  {clients.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.name} — {formatPhoneDisplay(c.phone)}
                    </option>
                  ))}
                </select>
              ) : (
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 p-4 rounded-2xl bg-slate-500/5 border app-border">
                  <input
                    type="text"
                    placeholder="Nome completo *"
                    value={newCliName}
                    onChange={(e) => setNewCliName(e.target.value)}
                    className="min-h-[44px] px-3.5 rounded-xl bg-slate-500/10 border app-border text-sm text-body focus:outline-none focus:ring-2 focus:ring-[#02AAFE]"
                  />
                  <input
                    type="tel"
                    placeholder="WhatsApp (com DDD) *"
                    value={newCliPhone}
                    onChange={(e) => setNewCliPhone(e.target.value)}
                    className="min-h-[44px] px-3.5 rounded-xl bg-slate-500/10 border app-border text-sm text-body focus:outline-none focus:ring-2 focus:ring-[#02AAFE]"
                  />
                  <input
                    type="date"
                    placeholder="Data de nascimento"
                    value={newCliBirth}
                    onChange={(e) => setNewCliBirth(e.target.value)}
                    className="min-h-[44px] px-3.5 rounded-xl bg-slate-500/10 border app-border text-sm text-body focus:outline-none focus:ring-2 focus:ring-[#02AAFE]"
                  />
                  <div className="sm:col-span-2">
                    <AddressAutocompleteInput
                      value={newCliAddress}
                      onChange={(val) => {
                        setNewCliAddress(val);
                        setNewCliPlaceId(undefined);
                      }}
                      placeholder="Endereço do atendimento"
                    />
                  </div>
                </div>
              )}
            </section>
          )}

          {/* Services multi-select */}
          <section className="space-y-3">
            <div className="flex items-center justify-between">
              <h3 className="text-sm font-bold subtitle-green">
                {role === 'admin' ? '2.' : '1.'} Serviços desejados
              </h3>
              <span className="text-xs text-subtle tabular">
                {selectedServices.length} selecionado(s) · {formatDuration(totals.duration)}
              </span>
            </div>

            <div className="space-y-2">
              {activeServices.length === 0 ? (
                <div className="p-4 rounded-2xl bg-slate-500/5 border app-border text-center space-y-3">
                  <p className="text-xs sm:text-sm text-subtle leading-relaxed">
                    Nenhum serviço disponível no momento. Fale conosco pelo WhatsApp para solicitar um orçamento.
                  </p>
                  <a
                    href={helpWhatsappUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="min-h-[42px] px-4 rounded-xl bg-[#22C55E] hover:bg-[#16A34A] text-white text-xs font-bold inline-flex items-center justify-center gap-1.5"
                  >
                    <MessageCircle className="w-4 h-4" />
                    Falar no WhatsApp
                  </a>
                </div>
              ) : (
                activeServices.map((srv) => {
                  const checked = selectedServiceIds.includes(srv.id);
                  return (
                    <button
                      key={srv.id}
                      type="button"
                      onClick={() => toggleService(srv.id)}
                      className={`w-full text-left p-3.5 rounded-2xl border transition-all flex items-start gap-3 ${
                        checked
                          ? 'border-[#02AAFE] bg-[#02AAFE]/10'
                          : 'app-border hover:bg-slate-500/10'
                      }`}
                    >
                      <span
                        className={`w-6 h-6 rounded-lg flex items-center justify-center shrink-0 mt-0.5 transition-colors ${
                          checked
                            ? 'bg-[#02AAFE] text-white'
                            : 'border app-border bg-transparent'
                        }`}
                      >
                        {checked && <Check className="w-4 h-4" />}
                      </span>
                      <div className="flex-1 min-w-0">
                        <div className="flex flex-wrap items-baseline justify-between gap-2">
                          <span className="text-sm font-bold text-body">{srv.name}</span>
                          <span className="text-sm font-bold title-cyan tabular whitespace-nowrap">
                            {formatCurrency(srv.cashPrice)}
                          </span>
                        </div>
                        <p className="text-xs text-subtle mt-0.5 line-clamp-2">{srv.description}</p>
                        <p className="text-xs text-quiet mt-1 tabular">
                          {formatDuration(srv.durationMinutes)} · Parcelado: {formatCurrency(srv.installmentPrice)}
                        </p>
                      </div>
                    </button>
                  );
                })
              )}
            </div>
          </section>

          {/* Date & Time Slot */}
          <section className="space-y-3">
            <h3 className="text-sm font-bold subtitle-green">
              {role === 'admin' ? '3.' : '2.'} Dia e Horário disponível
            </h3>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 items-center">
              <div className="relative">
                <Calendar className="w-4 h-4 text-quiet absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                <input
                  type="date"
                  min={getTodayISO()}
                  value={date}
                  onChange={(e) => {
                    setDate(e.target.value);
                    setSelectedSlot('');
                  }}
                  className="w-full min-h-[48px] pl-10 pr-4 rounded-2xl bg-slate-500/10 border app-border text-sm text-body focus:outline-none focus:ring-2 focus:ring-[#02AAFE]"
                />
              </div>
              <p className="text-xs text-subtle leading-relaxed">
                Expediente: <strong className="text-body">{schedule.startTime} às {schedule.endTime}</strong>
                {schedule.lunchStart && schedule.lunchEnd && (
                  <> · Intervalo {schedule.lunchStart}–{schedule.lunchEnd}</>
                )}
                <br />
                Dias: {workDaysLabel || 'Nenhum'}
              </p>
            </div>

            {selectedServices.length === 0 ? (
              <p className="text-xs text-subtle py-3 px-4 rounded-2xl bg-slate-500/10">
                Selecione ao menos 1 serviço para calcular os horários compatíveis com a duração total.
              </p>
            ) : !workingDay ? (
              <p className="text-xs text-amber-400 py-3 px-4 rounded-2xl bg-amber-500/10 border border-amber-500/20">
                Não há expediente neste dia da semana. Escolha outra data.
              </p>
            ) : availableCount === 0 ? (
              <p className="text-xs text-amber-400 py-3 px-4 rounded-2xl bg-amber-500/10 border border-amber-500/20">
                Não há horários livres que comportem {formatDuration(totals.duration)} nesta data sem conflitar com outros agendamentos ou com o fim do expediente.
              </p>
            ) : (
              <div className="space-y-3">
                <p className="text-xs text-subtle">
                  Horários que comportam {formatDuration(totals.duration)}
                  {effectiveTravelBuffer > 0 ? ` (+ ${effectiveTravelBuffer} min de deslocamento entre clientes)` : ''}:
                </p>
                <div className="grid grid-cols-3 sm:grid-cols-4 gap-2">
                  {slots.map((slot) => {
                    const isSelected = selectedSlot === slot.startTime && slot.available;
                    const isOvertime = Boolean(slot.overtime && slot.available);
                    return (
                      <button
                        key={slot.startTime}
                        type="button"
                        disabled={!slot.available}
                        onClick={() => setSelectedSlot(slot.startTime)}
                        className={`min-h-[48px] px-2 rounded-2xl border text-center transition-all tabular ${
                          isSelected
                            ? isOvertime
                              ? 'bg-amber-500 border-amber-500 text-black font-bold shadow-sm'
                              : 'bg-[#02AAFE] border-[#02AAFE] text-white font-bold shadow-sm'
                            : isOvertime
                            ? 'border-amber-500/60 text-amber-300 hover:border-amber-400 font-semibold'
                            : slot.available
                            ? 'app-border hover:border-[#02AAFE] text-body font-semibold'
                            : 'app-border opacity-35 cursor-not-allowed line-through text-quiet'
                        }`}
                      >
                        <div className="text-sm">{slot.startTime}</div>
                        <div className="text-[10px] opacity-85">
                          até {slot.endTime}
                          {isOvertime ? '*' : ''}
                        </div>
                      </button>
                    );
                  })}
                </div>
                {slots.some((s) => s.available && s.overtime) && (
                  <p className="text-[11px] text-amber-400/90">
                    * Horário ultrapassa o fim do expediente ({schedule.endTime}).
                  </p>
                )}

                {chosenSlotObj?.overtime && (
                  <div className="p-3.5 rounded-2xl bg-amber-500/15 border border-amber-500/40 space-y-2.5">
                    <div className="flex items-start gap-2.5 text-xs text-amber-200 leading-relaxed">
                      <AlertTriangle className="w-4 h-4 text-amber-400 shrink-0 mt-0.5" />
                      <span>
                        <strong>Atenção:</strong> este serviço termina às <strong>{chosenSlotObj.endTime}</strong>, após o fim do expediente (<strong>{schedule.endTime}</strong>). Você pode confirmar o agendamento, mas fale com o profissional para confirmar a disponibilidade.
                      </span>
                    </div>
                    <a
                      href={overtimeWhatsappUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="min-h-[40px] px-3.5 rounded-xl bg-amber-500 hover:bg-amber-400 text-black text-xs font-bold inline-flex items-center gap-1.5 transition-colors"
                    >
                      <MessageCircle className="w-4 h-4" />
                      Confirmar disponibilidade no WhatsApp
                    </a>
                  </div>
                )}
              </div>
            )}

            {/* Service address + 100% free travel margin & external Google Maps link */}
            <div className="p-4 rounded-2xl bg-slate-500/5 border app-border space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <label className="text-xs font-bold subtitle-green flex items-center gap-1.5">
                  <Navigation className="w-3.5 h-3.5" />
                  Endereço do atendimento e deslocamento (100% gratuito)
                </label>
                {schedule.defaultTravelBufferMinutes ? (
                  <span className="text-[11px] text-quiet tabular">
                    Margem padrão: {schedule.defaultTravelBufferMinutes} min
                  </span>
                ) : null}
              </div>

              {!createNewClient && (
                <div className="space-y-2.5">
                  {savedAddressList.length > 0 && (
                    <div className="space-y-2">
                      <p className="text-[11px] font-semibold text-subtle">
                        Endereços salvos — toque para selecionar:
                      </p>
                      <div className="space-y-1.5">
                        {savedAddressList.map((item) => {
                          const isSelected =
                            !addingNewAddress &&
                            serviceAddress.trim().toLowerCase() === item.address.trim().toLowerCase();
                          return (
                            <div
                              key={item.id}
                              className={`rounded-xl border px-3 py-2.5 flex items-center justify-between gap-2 transition-colors ${
                                isSelected
                                  ? 'border-[#02AAFE] bg-[#02AAFE]/10'
                                  : 'app-border hover:bg-slate-500/10'
                              }`}
                            >
                              <button
                                type="button"
                                onClick={() => {
                                  setServiceAddress(item.address);
                                  setServicePlaceId(item.placeId);
                                  setAddingNewAddress(false);
                                }}
                                className="flex items-start gap-2 min-w-0 flex-1 text-left"
                              >
                                <MapPin className={`w-4 h-4 shrink-0 mt-0.5 ${isSelected ? 'title-cyan' : 'text-quiet'}`} />
                                <span className="min-w-0">
                                  <span className="block text-xs font-bold text-body truncate">
                                    {item.label}
                                  </span>
                                  <span className="block text-[11px] text-subtle break-words">
                                    {item.address}
                                  </span>
                                </span>
                              </button>
                              {onSaveClientAddresses && activeClientObj && item.id !== 'primary' && (
                                <button
                                  type="button"
                                  onClick={async () => {
                                    const filtered = (activeClientObj.savedAddresses || []).filter(
                                      (a) => a.id !== item.id
                                    );
                                    try {
                                      await onSaveClientAddresses(activeClientObj.id, filtered);
                                      if (isSelected) {
                                        const fallback = filtered[0]?.address || activeClientObj.address || '';
                                        setServiceAddress(fallback);
                                        setAddingNewAddress(!fallback);
                                      }
                                    } catch (err) {
                                      setError(formatUserFriendlyError(err, 'Não foi possível remover o endereço.'));
                                    }
                                  }}
                                  className="w-8 h-8 rounded-lg hover:bg-red-500/15 text-red-400 flex items-center justify-center shrink-0"
                                  aria-label={`Remover ${item.label}`}
                                >
                                  <Trash2 className="w-3.5 h-3.5" />
                                </button>
                              )}
                            </div>
                          );
                        })}
                      </div>

                      <button
                        type="button"
                        onClick={() => {
                          if (!addingNewAddress) {
                            setServiceAddress('');
                            setServicePlaceId(undefined);
                            setNewAddressLabel('');
                            setSaveAddressForFuture(true);
                          }
                          setAddingNewAddress((v) => !v);
                        }}
                        className="text-xs font-bold title-cyan inline-flex items-center gap-1 hover:underline"
                      >
                        <Plus className="w-3.5 h-3.5" />
                        {addingNewAddress ? 'Cancelar novo endereço' : 'Usar / cadastrar novo endereço'}
                      </button>
                    </div>
                  )}

                  {(addingNewAddress || savedAddressList.length === 0) && (
                    <div className="space-y-2.5 pt-1">
                      <input
                        type="text"
                        maxLength={40}
                        value={newAddressLabel}
                        onChange={(e) => setNewAddressLabel(e.target.value)}
                        placeholder="Apelido (opcional — ex.: Casa, Apartamento, Trabalho)"
                        className="w-full min-h-[42px] px-3.5 rounded-xl bg-slate-500/10 border app-border text-xs text-body focus:outline-none focus:ring-2 focus:ring-[#02AAFE]"
                      />
                      <AddressAutocompleteInput
                        value={serviceAddress}
                        onChange={(val) => {
                          setServiceAddress(val);
                          setServicePlaceId(undefined);
                        }}
                        placeholder="Rua, número, bairro, cidade *"
                      />
                      {onSaveClientAddresses && (
                        <label className="flex items-center gap-2 text-xs text-subtle cursor-pointer select-none">
                          <input
                            type="checkbox"
                            checked={saveAddressForFuture}
                            onChange={(e) => setSaveAddressForFuture(e.target.checked)}
                            className="w-4 h-4 rounded accent-[#02AAFE]"
                          />
                          <span>Salvar este endereço para próximos agendamentos</span>
                        </label>
                      )}
                    </div>
                  )}
                </div>
              )}

              {role === 'admin' ? (
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 items-end">
                  <div>
                    <label className="block text-[11px] font-semibold text-subtle mb-1">
                      Tempo estimado de deslocamento (min)
                    </label>
                    <input
                      type="number"
                      min="0"
                      max="180"
                      placeholder={schedule.defaultTravelBufferMinutes ? String(schedule.defaultTravelBufferMinutes) : 'Ex.: 30'}
                      value={manualTravelMinutes}
                      onChange={(e) => {
                        setManualTravelMinutes(e.target.value);
                        setSelectedSlot('');
                      }}
                      className="w-full min-h-[40px] px-3.5 rounded-xl bg-slate-500/10 border app-border text-xs text-body tabular focus:outline-none focus:ring-2 focus:ring-[#02AAFE]"
                    />
                  </div>

                  {routeOriginInfo && destinationAddress && (
                    <a
                      href={buildGoogleMapsDirectionsUrl(routeOriginInfo.address, destinationAddress)}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="min-h-[40px] px-3.5 rounded-xl bg-[#02AAFE]/15 hover:bg-[#02AAFE]/25 title-cyan text-xs font-bold flex items-center justify-center gap-1.5"
                    >
                      <ExternalLink className="w-3.5 h-3.5" />
                      Ver trajeto no Google Maps
                    </a>
                  )}
                </div>
              ) : (
                routeOriginInfo && destinationAddress && (
                  <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 pt-1">
                    <span className="text-[11px] text-subtle">
                      Veja o trajeto estimado saindo da base da {companyProfile.companyName}:
                    </span>
                    <a
                      href={buildGoogleMapsDirectionsUrl(routeOriginInfo.address, destinationAddress)}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="min-h-[40px] px-3.5 rounded-xl bg-[#02AAFE]/15 hover:bg-[#02AAFE]/25 title-cyan text-xs font-bold inline-flex items-center justify-center gap-1.5 whitespace-nowrap"
                    >
                      <ExternalLink className="w-3.5 h-3.5" />
                      Ver trajeto no Google Maps
                    </a>
                  </div>
                )
              )}

              {role === 'admin' && routeOriginInfo && (
                <p className="text-[11px] text-quiet">
                  Origem do trajeto: <strong className="text-subtle">{routeOriginInfo.label}</strong>
                </p>
              )}

              {role === 'admin' && gapFromPrevious !== null && effectiveTravelBuffer > 0 && (
                <div
                  className={`p-2.5 rounded-xl border text-xs ${
                    gapFromPrevious < effectiveTravelBuffer
                      ? 'bg-red-500/15 border-red-500/30 text-red-300'
                      : 'bg-[#22C55E]/15 border-[#22C55E]/30 subtitle-green'
                  }`}
                >
                  {gapFromPrevious < effectiveTravelBuffer
                    ? `Atenção: intervalo livre desde o atendimento anterior (${gapFromPrevious} min) é menor que o deslocamento (${effectiveTravelBuffer} min).`
                    : `Intervalo livre desde o atendimento anterior: ${gapFromPrevious} min (comporta ${effectiveTravelBuffer} min de trajeto).`}
                </div>
              )}
            </div>
          </section>

          {/* Payment */}
          <section className="space-y-3">
            <h3 className="text-sm font-bold subtitle-green">
              {role === 'admin' ? '4.' : '3.'} Forma de Pagamento
            </h3>

            <div className="grid grid-cols-2 gap-2 p-1 rounded-2xl bg-slate-500/10">
              <button
                type="button"
                onClick={() => handleCategoryChange('avista')}
                className={`min-h-[44px] rounded-xl text-sm font-bold flex items-center justify-center gap-2 transition-colors ${
                  paymentCategory === 'avista'
                    ? 'bg-[#02AAFE] text-white'
                    : 'text-subtle hover:text-body'
                }`}
              >
                <Wallet className="w-4 h-4" />
                À vista · {formatCurrency(totals.cash)}
              </button>
              <button
                type="button"
                onClick={() => handleCategoryChange('parcelado')}
                className={`min-h-[44px] rounded-xl text-sm font-bold flex items-center justify-center gap-2 transition-colors ${
                  paymentCategory === 'parcelado'
                    ? 'bg-[#02AAFE] text-white'
                    : 'text-subtle hover:text-body'
                }`}
              >
                <CreditCard className="w-4 h-4" />
                Parcelado · {formatCurrency(totals.installment)}
              </button>
            </div>

            <div className="flex flex-wrap gap-2">
              {filteredMethods.map((pm) => {
                const active = activeMethod?.id === pm.id;
                return (
                  <button
                    key={pm.id}
                    type="button"
                    onClick={() => setSelectedMethodId(pm.id)}
                    className={`min-h-[44px] px-4 rounded-2xl border text-sm font-semibold transition-colors whitespace-nowrap ${
                      active
                        ? 'border-[#02AAFE] bg-[#02AAFE]/15 title-cyan'
                        : 'app-border text-body hover:bg-slate-500/10'
                    }`}
                  >
                    {pm.name}
                  </button>
                );
              })}
            </div>

            {paymentCategory === 'parcelado' && totals.installment > 0 && (
              <div className="p-4 rounded-2xl bg-slate-500/5 border app-border space-y-2.5">
                <label className="block text-xs font-bold text-subtle">
                  Escolha o número de parcelas:
                </label>
                <select
                  value={effectiveInstallments}
                  onChange={(e) => setInstallments(Number(e.target.value))}
                  className="w-full min-h-[46px] px-4 rounded-2xl bg-slate-500/10 border app-border text-sm text-body tabular focus:outline-none focus:ring-2 focus:ring-[#02AAFE]"
                >
                  {Array.from({ length: maxInstallments - 1 }, (_, i) => i + 2).map((n) => (
                    <option key={n} value={n}>
                      {n}x de {formatCurrency(totals.installment / n)} (Total: {formatCurrency(totals.installment)})
                    </option>
                  ))}
                </select>
                <p className="text-xs subtitle-green font-semibold tabular">
                  Cada parcela ficará {formatCurrency(installmentValue)} em {effectiveInstallments}x no {activeMethod?.name}.
                </p>
              </div>
            )}

            {depositActive && finalTotal > 0 && (
              <div className="p-4 rounded-2xl bg-amber-500/10 border border-amber-500/35 flex items-start gap-3">
                <QrCode className="w-5 h-5 text-amber-400 shrink-0 mt-0.5" />
                <div className="space-y-2 text-xs">
                  <div className="font-bold text-amber-300">
                    Sinal antecipado via Pix ({depositPercent}%):{' '}
                    <span className="tabular">{formatCurrency(depositAmount)}</span>
                  </div>
                  <p className="text-subtle leading-relaxed">
                    Ao confirmar, abriremos o QR Code e o Pix Copia e Cola para você pagar o sinal e enviar o comprovante no WhatsApp. Restante no atendimento:{' '}
                    <strong className="text-body tabular">
                      {formatCurrency(Math.max(0, finalTotal - depositAmount))}
                    </strong>.
                  </p>
                  <a
                    href={buildWhatsAppUrl(
                      companyProfile.whatsapp,
                      `Olá ${companyProfile.ownerName}! Gostaria de conversar sobre o valor e a forma de pagamento do agendamento na ${companyProfile.companyName} (${selectedServices.map((s) => s.name).join(' + ')} · ${formatDateBR(date)} · Total ${formatCurrency(finalTotal)} · Sinal ${formatCurrency(depositAmount)}).`
                    )}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-1.5 font-bold title-cyan hover:underline"
                  >
                    <MessageCircle className="w-3.5 h-3.5" />
                    Converse conosco para negociar valor ou pagamento
                  </a>
                </div>
              </div>
            )}

            <div>
              <label className="block text-xs font-semibold text-subtle mb-1">
                Observação (opcional)
              </label>
              <input
                type="text"
                value={notes}
                onChange={(e) => setNotes(e.target.value)}
                placeholder="Ex.: preferência de atendimento ou detalhe importante"
                className="w-full min-h-[44px] px-4 rounded-2xl bg-slate-500/10 border app-border text-sm text-body focus:outline-none focus:ring-2 focus:ring-[#02AAFE]"
              />
            </div>
          </section>
        </div>

        {/* Sticky footer summary */}
        <div className="px-5 py-3.5 sm:px-6 border-t app-border shrink-0 space-y-2.5 pb-safe">
          {role !== 'admin' && (
            <div className="text-center">
              <a
                href={helpWhatsappUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="text-xs subtitle-green hover:underline inline-flex items-center gap-1.5 font-semibold"
              >
                <MessageCircle className="w-3.5 h-3.5" />
                Qualquer dúvida, clique aqui para falar com o profissional
              </a>
            </div>
          )}
          <div className="flex items-center justify-between gap-3">
            <div>
              <div className="text-xs text-subtle flex items-center gap-1.5 tabular">
                <Clock className="w-3.5 h-3.5" />
                {formatDuration(totals.duration)}
                {chosenSlotObj && ` · ${chosenSlotObj.startTime}–${chosenSlotObj.endTime}`}
                {chosenSlotObj?.overtime && (
                  <span className="text-amber-400 font-bold">· extra</span>
                )}
              </div>
              <div className="text-lg sm:text-xl font-extrabold title-cyan tabular">
                {formatCurrency(finalTotal)}
                {paymentCategory === 'parcelado' && (
                  <span className="text-xs font-semibold subtitle-green ml-2">
                    ({effectiveInstallments}x de {formatCurrency(installmentValue)})
                  </span>
                )}
              </div>
              {depositActive && finalTotal > 0 && (
                <div className="text-[11px] font-bold text-amber-400 tabular">
                  Sinal agora ({depositPercent}%): {formatCurrency(depositAmount)}
                </div>
              )}
            </div>
            <button
              type="submit"
              disabled={saving}
              className="min-h-[48px] px-6 rounded-2xl bg-[#02AAFE] hover:bg-[#0296e0] text-white font-bold text-sm whitespace-nowrap transition-colors shrink-0 flex items-center gap-2 disabled:opacity-60"
            >
              {saving && <Loader2 className="w-4 h-4 animate-spin" />}
              {saving
                ? 'Salvando...'
                : isEditing
                ? 'Salvar Alterações'
                : depositActive
                ? 'Confirmar e Pagar Sinal'
                : 'Confirmar'}
            </button>
          </div>
        </div>
      </form>
    </div>
  );
}
