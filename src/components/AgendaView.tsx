import { useMemo, useState } from 'react';
import {
  ChevronLeft,
  ChevronRight,
  Plus,
  MessageCircle,
  CheckCircle2,
  Clock,
  XCircle,
  RotateCcw,
  CalendarDays,
  MapPin,
  Navigation,
  Pencil,
  Trash2,
  CheckCheck,
  AlertTriangle,
  X,
  QrCode,
} from 'lucide-react';
import {
  AgendaViewMode,
  AppointmentRecord,
  ClientRecord,
  UserRole,
  WorkSchedule,
} from '../types';
import {
  addDays,
  buildGoogleMapsDirectionsUrl,
  buildWazeUrl,
  buildWhatsAppUrl,
  computeAvailableSlots,
  formatCurrency,
  formatDateBR,
  formatDateLongBR,
  formatDuration,
  formatMonthName,
  formatWeekdayShort,
  getTodayISO,
  getWeekDaysISO,
  isWorkingDay,
  parseISODate,
  toISODate,
} from '../utils/format';
import { BirthdayBoard } from './BirthdayBoard';

interface AgendaViewProps {
  role: UserRole;
  mode: AgendaViewMode;
  onModeChange: (mode: AgendaViewMode) => void;
  selectedDate: string;
  onSelectDate: (iso: string) => void;
  appointments: AppointmentRecord[];
  clients?: ClientRecord[];
  schedule: WorkSchedule;
  defaultServiceDuration: number;
  companyAddress?: string;
  companyPlaceId?: string;
  companyWhatsapp?: string;
  ownerName?: string;
  onRequestBook: (serviceId?: string, date?: string) => void;
  onTogglePaid: (appointmentId: string) => void;
  onConfirmDeposit?: (appointmentId: string) => void;
  onUpdateStatus: (appointmentId: string, status: AppointmentRecord['status']) => void;
  onEditAppointment?: (appointment: AppointmentRecord) => void;
  onDeleteAppointment?: (appointmentId: string) => void;
}

export function AgendaView({
  role,
  mode,
  onModeChange,
  selectedDate,
  onSelectDate,
  appointments,
  clients = [],
  schedule,
  defaultServiceDuration,
  companyAddress,
  companyWhatsapp,
  ownerName,
  onRequestBook,
  onTogglePaid,
  onConfirmDeposit,
  onUpdateStatus,
  onEditAppointment,
  onDeleteAppointment,
}: AgendaViewProps) {
  const isAdmin = role === 'admin';
  const [selectedYear, setSelectedYear] = useState(() => parseISODate(selectedDate).getFullYear());
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);
  const [routeChoice, setRouteChoice] = useState<{
    clientName: string;
    destination: string;
    origin: string;
    originLabel: string;
  } | null>(null);
  const selectedMonth = parseISODate(selectedDate).getMonth();

  const shiftDate = (delta: number) => {
    if (mode === 'hoje') onSelectDate(addDays(selectedDate, delta));
    else if (mode === 'semana') onSelectDate(addDays(selectedDate, delta * 7));
    else if (mode === 'mes') {
      const d = parseISODate(selectedDate);
      onSelectDate(toISODate(new Date(d.getFullYear(), d.getMonth() + delta, 1)));
    } else {
      setSelectedYear((y) => y + delta);
    }
  };

  const dayAppointments = useMemo(
    () =>
      appointments
        .filter((a) => a.date === selectedDate)
        .sort((a, b) => a.startTime.localeCompare(b.startTime)),
    [appointments, selectedDate]
  );

  const weekDays = useMemo(() => getWeekDaysISO(selectedDate), [selectedDate]);

  const monthCells = useMemo(() => {
    const d = parseISODate(selectedDate);
    const year = d.getFullYear();
    const month = d.getMonth();
    const first = new Date(year, month, 1);
    const startPad = first.getDay();
    const daysInMonth = new Date(year, month + 1, 0).getDate();
    const cells: (string | null)[] = Array.from({ length: startPad }, () => null);
    for (let day = 1; day <= daysInMonth; day++) {
      cells.push(toISODate(new Date(year, month, day)));
    }
    return cells;
  }, [selectedDate]);

  const appointmentsByDate = useMemo(() => {
    const map = new Map<string, AppointmentRecord[]>();
    for (const apt of appointments) {
      if (apt.status === 'cancelado' && !isAdmin) continue;
      const list = map.get(apt.date) || [];
      list.push(apt);
      map.set(apt.date, list);
    }
    return map;
  }, [appointments, isAdmin]);

  const countForMonth = (year: number, monthIdx: number) => {
    const prefix = `${year}-${String(monthIdx + 1).padStart(2, '0')}-`;
    return appointments.filter((a) => a.date.startsWith(prefix) && a.status !== 'cancelado').length;
  };

  const freeSlotsForDay = useMemo(
    () =>
      computeAvailableSlots(selectedDate, defaultServiceDuration || 30, schedule, appointments).filter(
        (s) => s.available
      ),
    [selectedDate, defaultServiceDuration, schedule, appointments]
  );

  const todayISO = getTodayISO();
  const headerTitle =
    mode === 'hoje'
      ? `${formatDateLongBR(selectedDate)}${selectedDate === todayISO ? ' (Hoje)' : ''}`
      : mode === 'semana'
      ? `${formatDateBR(weekDays[0])} a ${formatDateBR(weekDays[6])}`
      : mode === 'mes'
      ? `${formatMonthName(selectedMonth)} de ${parseISODate(selectedDate).getFullYear()}`
      : `Ano de ${selectedYear}`;

  return (
    <div className="space-y-6 pb-8">
      {/* Header & Controls */}
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold title-cyan">
            {isAdmin ? 'Agenda e Calendário' : 'Agenda de Disponibilidade'}
          </h1>
          <p className="text-sm subtitle-green mt-0.5 capitalize">{headerTitle}</p>
        </div>

        <button
          type="button"
          onClick={() => onRequestBook(undefined, selectedDate < getTodayISO() ? getTodayISO() : selectedDate)}
          className="min-h-[46px] px-5 rounded-2xl bg-[#02AAFE] hover:bg-[#0296e0] text-white font-bold text-sm flex items-center justify-center gap-2 transition-colors whitespace-nowrap"
        >
          <Plus className="w-4 h-4" />
          {role === 'visitor' ? 'Entrar e Agendar' : 'Novo Agendamento'}
        </button>
      </div>

      {/* Mode segmented tabs + date navigation */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="grid grid-cols-4 gap-1 p-1 rounded-2xl bg-slate-500/10 sm:w-auto">
          {([
            ['hoje', 'Dia'],
            ['semana', 'Semana'],
            ['mes', 'Mês'],
            ['ano', 'Ano'],
          ] as [AgendaViewMode, string][]).map(([val, label]) => (
            <button
              key={val}
              type="button"
              onClick={() => onModeChange(val)}
              className={`min-h-[40px] px-3 sm:px-4 rounded-xl text-xs sm:text-sm font-bold transition-colors whitespace-nowrap ${
                mode === val ? 'bg-[#02AAFE] text-white' : 'text-subtle hover:text-body'
              }`}
            >
              {label}
            </button>
          ))}
        </div>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => shiftDate(-1)}
            className="min-w-[44px] min-h-[44px] rounded-2xl app-surface flex items-center justify-center hover:opacity-80"
            aria-label="Anterior"
          >
            <ChevronLeft className="w-5 h-5" />
          </button>
          <button
            type="button"
            onClick={() => {
              const t = getTodayISO();
              onSelectDate(t);
              setSelectedYear(parseISODate(t).getFullYear());
              if (mode === 'ano') onModeChange('mes');
            }}
            className="min-h-[44px] px-4 rounded-2xl app-surface text-xs font-bold text-body hover:opacity-80 whitespace-nowrap"
          >
            Ir para Hoje
          </button>
          <button
            type="button"
            onClick={() => shiftDate(1)}
            className="min-w-[44px] min-h-[44px] rounded-2xl app-surface flex items-center justify-center hover:opacity-80"
            aria-label="Próximo"
          >
            <ChevronRight className="w-5 h-5" />
          </button>
        </div>
      </div>

      {/* VIEW: DIA */}
      {mode === 'hoje' && (
        <div className="space-y-4">
          <div className="flex items-center justify-between gap-2">
            <button
              type="button"
              onClick={() => onModeChange('mes')}
              className="min-h-[40px] px-3.5 rounded-2xl app-surface hover:opacity-85 text-xs font-bold title-cyan inline-flex items-center gap-1.5"
            >
              <ChevronLeft className="w-4 h-4" />
              Voltar para o Mês
            </button>
            <span className="text-xs text-subtle font-semibold tabular">
              {formatDateBR(selectedDate)}
            </span>
          </div>
          {isAdmin && selectedDate === todayISO && (
            <BirthdayBoard clients={clients} ownerName={ownerName} compact />
          )}
          {isAdmin ? (
            dayAppointments.length === 0 ? (
              <div className="app-surface rounded-3xl p-8 text-center space-y-3">
                <CalendarDays className="w-10 h-10 title-cyan mx-auto opacity-80" />
                <p className="text-base font-bold text-body">Nenhum agendamento neste dia</p>
                <p className="text-sm text-subtle">
                  Todos os horários de {schedule.startTime} às {schedule.endTime} estão livres.
                </p>
              </div>
            ) : (
              <div className="space-y-3">
                {dayAppointments.map((apt, idx) => {
                  const prevActive = dayAppointments
                    .slice(0, idx)
                    .reverse()
                    .find((p) => p.status !== 'cancelado' && p.serviceAddress) || null;
                  const originAddress = (prevActive?.serviceAddress || companyAddress || '').trim();
                  const originLabel = prevActive?.serviceAddress
                    ? `Após ${prevActive.clientName} (${prevActive.endTime})`
                    : 'Saída da base da empresa';
                  const hasRoute = Boolean(apt.serviceAddress);
                  const isOvertime = apt.endTime > schedule.endTime;
                  return (
                  <div
                    key={apt.id}
                    className={`app-surface rounded-3xl p-4 sm:p-5 space-y-3 ${
                      apt.status === 'cancelado' ? 'opacity-60' : ''
                    }`}
                  >
                    <div className="flex flex-wrap items-start justify-between gap-3">
                      <div className="space-y-1.5 min-w-0">
                        <div className="flex flex-wrap items-center gap-2 text-xs font-bold tabular">
                          <span className="title-cyan text-sm">
                            {apt.startTime} – {apt.endTime}
                          </span>
                          <span className="text-quiet">·</span>
                          <span className="text-subtle">{formatDuration(apt.totalDurationMinutes)}</span>
                          <span className="text-quiet">·</span>
                          <span
                            className={
                              apt.status === 'cancelado'
                                ? 'text-red-400'
                                : apt.status === 'concluido'
                                ? 'subtitle-green'
                                : apt.status === 'aguardando_sinal'
                                ? 'text-amber-400'
                                : 'title-cyan'
                            }
                          >
                            {apt.status === 'cancelado'
                              ? 'Cancelado'
                              : apt.status === 'concluido'
                              ? 'Serviço concluído'
                              : apt.status === 'aguardando_sinal'
                              ? 'Aguardando sinal'
                              : 'Agendado'}
                          </span>
                          {apt.status !== 'cancelado' && (
                            <>
                              <span className="text-quiet">·</span>
                              <span
                                className={
                                  apt.paymentStatus === 'pago' ? 'subtitle-green' : 'text-amber-400'
                                }
                              >
                                {apt.paymentStatus === 'pago' ? 'Pago' : 'Pgto. pendente'}
                              </span>
                            </>
                          )}
                          {apt.depositAmount && apt.depositAmount > 0 ? (
                            <span
                              className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-lg border text-[11px] tabular ${
                                apt.depositPaid
                                  ? 'bg-[#22C55E]/15 border-[#22C55E]/35 subtitle-green'
                                  : 'bg-amber-500/15 border-amber-500/35 text-amber-300'
                              }`}
                            >
                              <QrCode className="w-3 h-3" />
                              Sinal {apt.depositPercent || 0}%: {formatCurrency(apt.depositAmount)}
                              {apt.depositPaid
                                ? ' (pago)'
                                : apt.status === 'agendado' || apt.status === 'concluido'
                                ? ' (em aberto)'
                                : ''}
                            </span>
                          ) : null}
                          {isOvertime && apt.status !== 'cancelado' && (
                            <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-lg bg-amber-500/15 border border-amber-500/35 text-amber-300 text-[11px]">
                              <AlertTriangle className="w-3 h-3" />
                              Fora do expediente
                            </span>
                          )}
                        </div>
                        <h3 className="text-lg font-bold text-body truncate">{apt.clientName}</h3>
                        <p className="text-sm text-subtle">
                          {apt.services.map((s) => s.name).join(' + ')}
                        </p>
                      </div>

                      <div className="text-right tabular shrink-0">
                        <div className="text-lg font-extrabold title-cyan">
                          {formatCurrency(apt.totalAmount)}
                        </div>
                        <div className="text-xs text-quiet">
                          {apt.paymentCategory === 'parcelado'
                            ? `${apt.paymentMethodName} · ${apt.installments}x ${formatCurrency(apt.installmentValue)}`
                            : apt.paymentMethodName}
                        </div>
                      </div>
                    </div>

                    {apt.serviceAddress && (
                      <div className="flex flex-wrap items-center justify-between gap-2 text-xs pt-2 border-t app-border">
                        <button
                          type="button"
                          onClick={() =>
                            setRouteChoice({
                              clientName: apt.clientName,
                              destination: apt.serviceAddress!,
                              origin: originAddress,
                              originLabel,
                            })
                          }
                          className="flex items-start gap-1.5 min-w-0 text-left title-cyan hover:underline font-semibold"
                        >
                          <MapPin className="w-3.5 h-3.5 shrink-0 mt-0.5" />
                          <span className="break-words">{apt.serviceAddress}</span>
                        </button>
                        {typeof apt.travelMinutesBefore === 'number' && (
                          <span className="subtitle-green font-bold tabular whitespace-nowrap">
                            ~{apt.travelMinutesBefore} min
                            {typeof apt.travelDistanceKm === 'number'
                              ? ` · ${apt.travelDistanceKm.toFixed(1).replace('.', ',')} km`
                              : ''}
                          </span>
                        )}
                      </div>
                    )}

                    {apt.notes && (
                      <p className="text-xs text-subtle pt-2 border-t app-border">
                        Obs.: {apt.notes}
                      </p>
                    )}

                    <div className="flex flex-wrap items-center gap-2 pt-2 border-t app-border">
                      <a
                        href={buildWhatsAppUrl(
                          apt.clientPhone,
                          `Olá ${apt.clientName}! Lembrando do seu agendamento dia ${formatDateBR(apt.date)} às ${apt.startTime}.`
                        )}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="min-h-[42px] px-3.5 rounded-2xl bg-[#22C55E]/15 hover:bg-[#22C55E]/25 subtitle-green text-xs font-bold flex items-center gap-1.5 transition-colors"
                      >
                        <MessageCircle className="w-4 h-4" />
                        WhatsApp
                      </a>

                      {hasRoute && (
                        <button
                          type="button"
                          onClick={() =>
                            setRouteChoice({
                              clientName: apt.clientName,
                              destination: apt.serviceAddress!,
                              origin: originAddress,
                              originLabel,
                            })
                          }
                          className="min-h-[42px] px-3.5 rounded-2xl bg-[#02AAFE]/15 hover:bg-[#02AAFE]/25 title-cyan text-xs font-bold flex items-center gap-1.5 transition-colors"
                        >
                          <Navigation className="w-4 h-4" />
                          Abrir rota
                        </button>
                      )}

                      {apt.status === 'aguardando_sinal' && (
                        <>
                          {onConfirmDeposit && (
                            <button
                              type="button"
                              onClick={() => onConfirmDeposit(apt.id)}
                              className="min-h-[42px] px-3.5 rounded-2xl bg-amber-500 hover:bg-amber-400 text-slate-950 text-xs font-bold flex items-center gap-1.5 transition-colors"
                            >
                              <CheckCircle2 className="w-4 h-4" />
                              Confirmar sinal pago
                            </button>
                          )}
                          <button
                            type="button"
                            onClick={() => onUpdateStatus(apt.id, 'agendado')}
                            className="min-h-[42px] px-3.5 rounded-2xl bg-[#02AAFE]/20 hover:bg-[#02AAFE]/30 title-cyan text-xs font-bold flex items-center gap-1.5 transition-colors"
                          >
                            <CheckCheck className="w-4 h-4" />
                            Aceitar sem sinal
                          </button>
                        </>
                      )}

                      {apt.status === 'agendado' && (
                        <button
                          type="button"
                          onClick={() => onUpdateStatus(apt.id, 'concluido')}
                          className="min-h-[42px] px-3.5 rounded-2xl bg-[#22C55E]/20 hover:bg-[#22C55E]/30 subtitle-green text-xs font-bold flex items-center gap-1.5 transition-colors"
                        >
                          <CheckCheck className="w-4 h-4" />
                          Concluir Serviço
                        </button>
                      )}

                      {apt.status === 'concluido' && (
                        <button
                          type="button"
                          onClick={() => onUpdateStatus(apt.id, 'agendado')}
                          className="min-h-[42px] px-3.5 rounded-2xl bg-slate-500/15 hover:bg-slate-500/25 text-subtle text-xs font-bold flex items-center gap-1.5 transition-colors"
                        >
                          <RotateCcw className="w-4 h-4" />
                          Reabrir
                        </button>
                      )}

                      {apt.status !== 'cancelado' && (
                        <button
                          type="button"
                          onClick={() => onTogglePaid(apt.id)}
                          className={`min-h-[42px] px-3.5 rounded-2xl text-xs font-bold flex items-center gap-1.5 transition-colors ${
                            apt.paymentStatus === 'pago'
                              ? 'bg-slate-500/15 text-subtle hover:bg-slate-500/25'
                              : 'bg-[#02AAFE] text-white hover:bg-[#0296e0]'
                          }`}
                        >
                          <CheckCircle2 className="w-4 h-4" />
                          {apt.paymentStatus === 'pago' ? 'Voltar para Pendente' : 'Marcar como Pago'}
                        </button>
                      )}

                      {onEditAppointment && (
                        <button
                          type="button"
                          onClick={() => onEditAppointment(apt)}
                          className="min-h-[42px] px-3.5 rounded-2xl bg-slate-500/15 hover:bg-slate-500/25 text-body text-xs font-bold flex items-center gap-1.5 transition-colors"
                        >
                          <Pencil className="w-3.5 h-3.5" />
                          Editar
                        </button>
                      )}

                      {apt.status !== 'cancelado' ? (
                        <button
                          type="button"
                          onClick={() => onUpdateStatus(apt.id, 'cancelado')}
                          className="min-h-[42px] px-3.5 rounded-2xl bg-red-500/10 hover:bg-red-500/20 text-red-400 text-xs font-bold flex items-center gap-1.5 transition-colors"
                        >
                          <XCircle className="w-4 h-4" />
                          Cancelar
                        </button>
                      ) : (
                        <button
                          type="button"
                          onClick={() => onUpdateStatus(apt.id, 'agendado')}
                          className="min-h-[42px] px-3.5 rounded-2xl bg-slate-500/15 hover:bg-slate-500/25 text-body text-xs font-bold flex items-center gap-1.5 transition-colors"
                        >
                          <RotateCcw className="w-4 h-4" />
                          Reativar
                        </button>
                      )}

                      {onDeleteAppointment && (
                        confirmDeleteId === apt.id ? (
                          <div className="flex flex-wrap items-center gap-2 w-full sm:w-auto sm:ml-auto pt-1 sm:pt-0">
                            <span className="text-xs text-red-300 font-semibold">
                              Confirmar exclusão?
                            </span>
                            <button
                              type="button"
                              onClick={() => {
                                onDeleteAppointment(apt.id);
                                setConfirmDeleteId(null);
                              }}
                              className="min-h-[38px] px-3 rounded-xl bg-red-500 hover:bg-red-600 text-white text-xs font-bold"
                            >
                              Sim, excluir
                            </button>
                            <button
                              type="button"
                              onClick={() => setConfirmDeleteId(null)}
                              className="min-h-[38px] px-3 rounded-xl bg-slate-500/20 text-body text-xs font-bold"
                            >
                              Cancelar
                            </button>
                          </div>
                        ) : (
                          <button
                            type="button"
                            onClick={() => setConfirmDeleteId(apt.id)}
                            className="min-h-[42px] px-3.5 rounded-2xl bg-red-500/10 hover:bg-red-500/20 text-red-400 text-xs font-bold flex items-center gap-1.5 transition-colors ml-auto"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                            Excluir
                          </button>
                        )
                      )}
                    </div>
                  </div>
                  );
                })}
              </div>
            )
          ) : (
            /* Public / Client read-only availability for selected day */
            <div className="app-surface rounded-3xl p-5 sm:p-6 space-y-4">
              <div className="flex items-center gap-2 text-sm font-bold text-body">
                <Clock className="w-4 h-4 title-cyan" />
                Horários livres em {formatDateBR(selectedDate)}
              </div>
              {!isWorkingDay(selectedDate, schedule) ? (
                <p className="text-sm text-subtle">Não há atendimento nesta data.</p>
              ) : freeSlotsForDay.length === 0 ? (
                <p className="text-sm text-subtle">Agenda cheia para esta data. Escolha outro dia.</p>
              ) : (
                <div className="grid grid-cols-3 sm:grid-cols-5 md:grid-cols-6 gap-2.5">
                  {freeSlotsForDay.map((slot) => (
                    <button
                      key={slot.startTime}
                      type="button"
                      onClick={() => onRequestBook(undefined, selectedDate)}
                      className="min-h-[48px] rounded-2xl border app-border hover:border-[#02AAFE] hover:bg-[#02AAFE]/10 text-sm font-bold text-body tabular transition-colors"
                    >
                      {slot.startTime}
                    </button>
                  ))}
                </div>
              )}
              <div className="pt-2 border-t app-border flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
                <p className="text-xs text-quiet">
                  Por privacidade, apenas horários disponíveis são exibidos publicamente.
                </p>
                {companyWhatsapp && (
                  <a
                    href={buildWhatsAppUrl(
                      companyWhatsapp,
                      `Olá${ownerName ? ` ${ownerName}` : ''}! Tenho uma dúvida sobre os horários disponíveis em ${formatDateBR(selectedDate)}.`
                    )}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="text-xs subtitle-green hover:underline inline-flex items-center gap-1.5 font-semibold"
                  >
                    <MessageCircle className="w-4 h-4 shrink-0" />
                    Qualquer dúvida, clique aqui para falar com o profissional
                  </a>
                )}
              </div>
            </div>
          )}
        </div>
      )}

      {/* VIEW: SEMANA */}
      {mode === 'semana' && (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-7 gap-3">
          {weekDays.map((iso) => {
            const d = parseISODate(iso);
            const open = isWorkingDay(iso, schedule);
            const list = (appointmentsByDate.get(iso) || []).sort((a, b) =>
              a.startTime.localeCompare(b.startTime)
            );
            const isToday = iso === getTodayISO();

            return (
              <div
                key={iso}
                className={`app-surface rounded-3xl p-4 flex flex-col gap-3 ${
                  isToday ? 'ring-2 ring-[#02AAFE]' : ''
                }`}
              >
                <button
                  type="button"
                  onClick={() => {
                    onSelectDate(iso);
                    onModeChange('hoje');
                  }}
                  className="text-left pb-2 border-b app-border"
                >
                  <div className="text-xs font-bold subtitle-green">
                    {formatWeekdayShort(d.getDay())}
                    {isToday ? ' · Hoje' : ''}
                  </div>
                  <div className="text-lg font-extrabold text-body tabular">
                    {String(d.getDate()).padStart(2, '0')}/{String(d.getMonth() + 1).padStart(2, '0')}
                  </div>
                </button>

                {!open ? (
                  <p className="text-xs text-quiet">Fechado</p>
                ) : isAdmin ? (
                  list.length === 0 ? (
                    <p className="text-xs text-quiet">Livre</p>
                  ) : (
                    <div className="space-y-2">
                      {list.map((apt) => (
                        <button
                          key={apt.id}
                          type="button"
                          onClick={() => {
                            onSelectDate(iso);
                            onModeChange('hoje');
                          }}
                          className="w-full text-left p-2.5 rounded-2xl bg-slate-500/10 hover:bg-slate-500/20 transition-colors"
                        >
                          <div className="text-xs font-bold title-cyan tabular">{apt.startTime}</div>
                          <div className="text-xs font-bold text-body truncate">{apt.clientName}</div>
                          <div className="text-[11px] text-quiet truncate">
                            {apt.status === 'concluido'
                              ? 'Concluído'
                              : apt.status === 'cancelado'
                              ? 'Cancelado'
                              : apt.status === 'aguardando_sinal'
                              ? 'Aguardando sinal'
                              : apt.paymentStatus === 'pago'
                              ? 'Agendado · Pago'
                              : 'Agendado · Pend.'}
                          </div>
                        </button>
                      ))}
                    </div>
                  )
                ) : (
                  <div className="space-y-2">
                    <p className="text-xs text-subtle tabular">
                      {list.length} horário(s) reservado(s)
                    </p>
                    <button
                      type="button"
                      onClick={() => onRequestBook(undefined, iso)}
                      className="text-xs font-bold title-cyan hover:underline"
                    >
                      Ver horários livres
                    </button>
                  </div>
                )}
              </div>
            );
          })}
        </div>
      )}

      {/* VIEW: MÊS */}
      {mode === 'mes' && (
        <div className="app-surface rounded-3xl px-1.5 py-3 sm:p-6 space-y-2.5">
          <div className="grid grid-cols-7 gap-0.5 sm:gap-1.5 text-center">
            {['Dom', 'Seg', 'Ter', 'Qua', 'Qui', 'Sex', 'Sáb'].map((dayLabel) => (
              <div key={dayLabel} className="text-[10px] sm:text-xs font-bold subtitle-green py-1">
                {dayLabel}
              </div>
            ))}
          </div>
          <div className="grid grid-cols-7 gap-0.5 sm:gap-1.5">
            {monthCells.map((iso, idx) => {
              if (!iso) return <div key={`empty_${idx}`} className="min-h-[56px] sm:min-h-[78px]" />;
              const d = parseISODate(iso);
              const todayStr = getTodayISO();
              const isPast = iso < todayStr;
              const open = !isPast && isWorkingDay(iso, schedule);
              const bookedCount = (appointmentsByDate.get(iso) || []).filter(
                (a) => a.status !== 'cancelado'
              ).length;
              const hasAvailable = open
                ? computeAvailableSlots(
                    iso,
                    defaultServiceDuration || 30,
                    schedule,
                    appointments
                  ).some((s) => s.available)
                : false;
              const isSelected = iso === selectedDate;
              const isToday = iso === todayStr;

              return (
                <button
                  key={iso}
                  type="button"
                  disabled={isPast && !isAdmin}
                  onClick={() => {
                    onSelectDate(iso);
                    onModeChange('hoje');
                  }}
                  title={
                    isPast
                      ? isAdmin
                        ? `Histórico (${bookedCount} agendamento(s))`
                        : 'Data já encerrada'
                      : open
                      ? `${hasAvailable ? 'Dia disponível' : 'Dia lotado'}${isAdmin ? ` · ${bookedCount} agendamento(s)` : ''}`
                      : 'Dia fechado'
                  }
                  className={`min-h-[56px] sm:min-h-[78px] px-0.5 py-1.5 sm:p-2 rounded-lg sm:rounded-2xl border flex flex-col items-center sm:items-start justify-between text-center sm:text-left transition-colors ${
                    isPast && !isAdmin
                      ? 'app-border opacity-30 cursor-not-allowed text-quiet'
                      : isSelected
                      ? 'bg-[#02AAFE] border-[#02AAFE] text-white'
                      : isToday
                      ? 'border-[#02AAFE] bg-[#02AAFE]/10 text-body'
                      : isPast
                      ? 'app-border opacity-60 hover:opacity-90 text-subtle'
                      : open
                      ? 'app-border hover:bg-slate-500/10 text-body'
                      : 'app-border opacity-40 text-quiet'
                  }`}
                >
                  <span className="text-xs sm:text-sm font-bold tabular leading-none">
                    {d.getDate()}
                  </span>
                  {isPast ? (
                    <span className="text-[7px] min-[400px]:text-[8px] sm:text-[10px] leading-none text-quiet tracking-tighter sm:tracking-normal whitespace-nowrap">
                      {isAdmin && bookedCount > 0 ? `${bookedCount} ag.` : 'Encerrado'}
                    </span>
                  ) : open ? (
                    <div className="space-y-0.5 leading-none w-full flex flex-col items-center sm:items-start">
                      <span
                        className={`block text-[7px] min-[400px]:text-[8px] sm:text-xs font-bold leading-none tracking-tighter sm:tracking-normal whitespace-nowrap ${
                          isSelected
                            ? 'text-white'
                            : hasAvailable
                            ? 'subtitle-green'
                            : 'text-amber-400'
                        }`}
                      >
                        {hasAvailable ? 'Disponível' : 'Lotado'}
                      </span>
                      {isAdmin && bookedCount > 0 && (
                        <span
                          className={`block text-[7px] sm:text-[10px] tabular whitespace-nowrap ${
                            isSelected ? 'text-white/85' : 'text-quiet'
                          }`}
                        >
                          {bookedCount} ag.
                        </span>
                      )}
                    </div>
                  ) : (
                    <span className="text-[7px] min-[400px]:text-[8px] sm:text-[10px] leading-none text-quiet tracking-tighter sm:tracking-normal whitespace-nowrap">
                      Fechado
                    </span>
                  )}
                </button>
              );
            })}
          </div>
          <p className="text-[11px] sm:text-xs text-quiet pt-1 px-1">
            Toque em qualquer dia disponível para escolher o serviço e ver os horários.
          </p>
        </div>
      )}

      {/* VIEW: ANO */}
      {mode === 'ano' && (
        <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 gap-3 sm:gap-4">
          {Array.from({ length: 12 }, (_, mIdx) => {
            const total = countForMonth(selectedYear, mIdx);
            const isCurrentMonth =
              selectedYear === parseISODate(getTodayISO()).getFullYear() &&
              mIdx === parseISODate(getTodayISO()).getMonth();
            return (
              <button
                key={mIdx}
                type="button"
                onClick={() => {
                  const target = toISODate(new Date(selectedYear, mIdx, 1));
                  onSelectDate(target);
                  onModeChange('mes');
                }}
                className={`app-surface rounded-3xl p-4 sm:p-5 text-left hover:border-[#02AAFE] transition-colors space-y-2 ${
                  isCurrentMonth ? 'ring-2 ring-[#02AAFE]' : ''
                }`}
              >
                <div className="text-base font-bold title-cyan">{formatMonthName(mIdx)}</div>
                <div className="text-2xl font-extrabold text-body tabular">{total}</div>
                <div className="text-xs text-subtle">
                  {total === 1 ? 'agendamento ativo' : 'agendamentos ativos'}
                </div>
              </button>
            );
          })}
        </div>
      )}
      {/* Modal de Escolha de Rota (Google Maps ou Waze) */}
      {routeChoice && (
        <div
          className="fixed inset-0 z-[70] flex items-end sm:items-center justify-center bg-black/75 backdrop-blur-sm p-0 sm:p-4"
          onClick={() => setRouteChoice(null)}
        >
          <div
            className="app-surface w-full sm:max-w-sm rounded-t-3xl sm:rounded-3xl p-5 sm:p-6 space-y-4 shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-start justify-between gap-3">
              <div className="min-w-0">
                <h3 className="text-lg font-extrabold title-cyan">Abrir rota</h3>
                <p className="text-xs text-subtle mt-0.5 truncate">{routeChoice.clientName}</p>
              </div>
              <button
                type="button"
                onClick={() => setRouteChoice(null)}
                className="w-9 h-9 rounded-xl bg-slate-500/10 hover:bg-slate-500/20 flex items-center justify-center shrink-0"
                aria-label="Fechar"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="p-3.5 rounded-2xl bg-slate-500/10 border app-border space-y-1">
              <p className="text-xs font-bold text-body flex items-start gap-1.5">
                <MapPin className="w-4 h-4 title-cyan shrink-0 mt-0.5" />
                <span>{routeChoice.destination}</span>
              </p>
              <p className="text-[11px] text-quiet pl-5">{routeChoice.originLabel}</p>
            </div>

            <div className="space-y-2.5">
              <a
                href={
                  routeChoice.origin
                    ? buildGoogleMapsDirectionsUrl(routeChoice.origin, routeChoice.destination)
                    : `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(routeChoice.destination)}`
                }
                target="_blank"
                rel="noopener noreferrer"
                onClick={() => setRouteChoice(null)}
                className="w-full min-h-[48px] px-4 rounded-2xl bg-[#02AAFE] hover:bg-[#0296e0] text-white text-sm font-bold flex items-center justify-center gap-2 transition-colors"
              >
                <Navigation className="w-4 h-4" />
                Abrir no Google Maps
              </a>
              <a
                href={buildWazeUrl(routeChoice.destination)}
                target="_blank"
                rel="noopener noreferrer"
                onClick={() => setRouteChoice(null)}
                className="w-full min-h-[48px] px-4 rounded-2xl bg-[#33CCFF] hover:bg-[#1abef5] text-slate-950 text-sm font-bold flex items-center justify-center gap-2 transition-colors"
              >
                <Navigation className="w-4 h-4" />
                Abrir no Waze
              </a>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
