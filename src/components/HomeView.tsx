import { useEffect, useMemo, useState } from 'react';
import {
  MessageCircle,
  Instagram,
  MapPin,
  Clock,
  CalendarDays,
  Megaphone,
  ArrowRight,
  Pin,
  ChevronLeft,
  ChevronRight,
} from 'lucide-react';
import {
  AppointmentRecord,
  BulletinPost,
  ClientRecord,
  CompanyProfile,
  ServiceItem,
  UserRole,
  WorkSchedule,
} from '../types';
import {
  buildInstagramUrl,
  buildWhatsAppUrl,
  computeAvailableSlots,
  formatBrazilCurrentLabel,
  formatCurrency,
  formatDateBR,
  formatDuration,
  formatMonthName,
  formatWeekdayShort,
  getBrazilGreeting,
  getBrazilNowParts,
  isWorkingDay,
  parseISODate,
  toISODate,
} from '../utils/format';
import { AvatarImg } from './AvatarImg';
import { PWAInstallButton } from './PWAInstallButton';
import { BirthdayBoard } from './BirthdayBoard';

interface HomeViewProps {
  profile: CompanyProfile;
  bulletins: BulletinPost[];
  services: ServiceItem[];
  schedule: WorkSchedule;
  appointments: AppointmentRecord[];
  clients?: ClientRecord[];
  role: UserRole;
  onRequestBook: (serviceId?: string, date?: string) => void;
  onOpenAgenda: (date?: string) => void;
}

export function HomeView({
  profile,
  bulletins,
  services,
  schedule,
  appointments,
  clients = [],
  role,
  onRequestBook,
  onOpenAgenda,
}: HomeViewProps) {
  const activeServices = useMemo(() => services.filter((s) => s.active), [services]);
  const [now, setNow] = useState<Date>(() => new Date());

  useEffect(() => {
    const timer = window.setInterval(() => setNow(new Date()), 15000);
    return () => window.clearInterval(timer);
  }, []);

  const todayISO = getBrazilNowParts(now).isoDate;
  const greetingText = getBrazilGreeting(now);
  const currentBrazilLabel = formatBrazilCurrentLabel(now);
  const [selectedPreviewDate, setSelectedPreviewDate] = useState(todayISO);
  const [calendarMonthDate, setCalendarMonthDate] = useState(() => parseISODate(todayISO));

  const sortedBulletins = useMemo(
    () =>
      [...bulletins].sort((a, b) => {
        if (Boolean(a.pinned) !== Boolean(b.pinned)) return a.pinned ? -1 : 1;
        return b.date.localeCompare(a.date);
      }),
    [bulletins]
  );

  const monthCells = useMemo(() => {
    const year = calendarMonthDate.getFullYear();
    const month = calendarMonthDate.getMonth();
    const first = new Date(year, month, 1);
    const startPad = first.getDay();
    const daysInMonth = new Date(year, month + 1, 0).getDate();
    const cells: (string | null)[] = Array.from({ length: startPad }, () => null);
    for (let day = 1; day <= daysInMonth; day++) {
      cells.push(toISODate(new Date(year, month, day)));
    }
    return cells;
  }, [calendarMonthDate]);

  const shiftCalendarMonth = (delta: number) => {
    setCalendarMonthDate((prev) => new Date(prev.getFullYear(), prev.getMonth() + delta, 1));
  };

  const previewDuration = activeServices[0]?.durationMinutes || 30;
  const previewSlots = useMemo(
    () =>
      computeAvailableSlots(selectedPreviewDate, previewDuration, schedule, appointments).filter(
        (s) => s.available
      ),
    [selectedPreviewDate, previewDuration, schedule, appointments]
  );

  const workDaysText = schedule.workDays.map(formatWeekdayShort).join(', ');
  const waMessage = `Olá ${profile.ownerName}, gostaria de tirar uma dúvida sobre os serviços e horários disponíveis.`;

  return (
    <div className="space-y-8 sm:space-y-10 pb-8">
      <div className="space-y-3">
        {/* Discreet Brazil date & time greeting */}
        <div className="relative z-10 flex flex-wrap items-center justify-between gap-2 px-1 text-xs sm:text-sm text-subtle">
          <p className="inline-flex items-center gap-2">
            <Clock className="w-3.5 h-3.5 title-cyan shrink-0" />
            <span>
              <strong className="font-semibold text-body">{greetingText}</strong>
              <span className="mx-1.5 text-quiet">·</span>
              <span className="tabular">{currentBrazilLabel}</span>
            </span>
          </p>
        </div>

        {/* Hero Split: Banner + Company & Owner Profile */}
        <section className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-stretch">
        <div className="lg:col-span-7 relative rounded-3xl overflow-hidden app-surface min-h-[280px] sm:min-h-[360px]">
          <AvatarImg
            src={profile.bannerUrl}
            alt={profile.companyName}
            fallbackType="banner"
            className="w-full h-full object-cover object-center absolute inset-0 brightness-[0.38] contrast-110"
          />
          <div className="absolute inset-0 bg-gradient-to-t from-black/92 via-black/62 to-black/42" />
          <div className="relative z-10 h-full flex flex-col justify-end p-5 sm:p-8">
            <div className="flex items-center gap-3.5 mb-3">
              <div className="w-14 h-14 sm:w-16 sm:h-16 rounded-full overflow-hidden bg-white shrink-0 shadow-lg ring-2 ring-white/30">
                <AvatarImg
                  src={profile.logoUrl}
                  alt={`Logo ${profile.companyName}`}
                  fallbackType="logo"
                  className="w-full h-full object-cover rounded-full scale-[1.03]"
                />
              </div>
              <div className="min-w-0">
                <h1 className="text-2xl sm:text-3xl font-extrabold text-[#02AAFE] leading-tight drop-shadow-[0_2px_6px_rgba(0,0,0,0.7)]">
                  {profile.companyName}
                </h1>
                <p className="text-xs sm:text-sm font-semibold text-[#7CE89E] leading-snug drop-shadow-[0_1px_4px_rgba(0,0,0,0.7)] mt-0.5">
                  {profile.tagline}
                </p>
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-2.5 mt-2">
              <button
                type="button"
                onClick={() => onRequestBook()}
                className="min-h-[40px] px-4 rounded-xl bg-[#02AAFE] hover:bg-[#0296e0] text-white font-bold text-xs sm:text-sm flex items-center gap-1.5 transition-colors whitespace-nowrap shadow-md"
              >
                <CalendarDays className="w-3.5 h-3.5 sm:w-4 sm:h-4" />
                {role === 'visitor' ? 'Entrar e Agendar' : 'Fazer Agendamento'}
              </button>
              <a
                href={buildWhatsAppUrl(profile.whatsapp, waMessage)}
                target="_blank"
                rel="noopener noreferrer"
                className="min-h-[40px] px-4 rounded-xl bg-[#22C55E] hover:bg-[#16A34A] text-white font-bold text-xs sm:text-sm flex items-center gap-1.5 transition-colors whitespace-nowrap shadow-md"
              >
                <MessageCircle className="w-3.5 h-3.5 sm:w-4 sm:h-4" />
                Falar no WhatsApp
              </a>
              <PWAInstallButton />
            </div>
          </div>
        </div>

        {/* Owner Story & Contact Card */}
        <div className="lg:col-span-5 app-surface rounded-3xl p-5 sm:p-6 flex flex-col justify-between gap-5">
          <div className="space-y-4">
            <div className="flex items-center gap-4">
              <div className="w-16 h-16 sm:w-20 sm:h-20 rounded-full overflow-hidden shrink-0 border-2 border-[#02AAFE]/40 bg-[#f2f1ec] shadow-md">
                <AvatarImg
                  src={profile.ownerPhotoUrl}
                  alt={profile.ownerName}
                  fallbackType="person"
                  className="w-full h-full object-cover object-top"
                />
              </div>
              <div className="min-w-0">
                <p className="text-xs font-bold subtitle-green">Proprietário e Especialista</p>
                <h2 className="text-xl font-bold title-cyan truncate">{profile.ownerName}</h2>
                <p className="text-xs text-quiet mt-0.5 tabular">
                  {schedule.startTime} às {schedule.endTime} · {workDaysText}
                </p>
              </div>
            </div>

            <p className="text-sm text-subtle leading-relaxed">{profile.story}</p>
          </div>

          <div className="pt-4 border-t app-border space-y-2.5 text-sm">
            {profile.address && (
              <div className="flex items-start gap-2.5 text-subtle">
                <MapPin className="w-4 h-4 title-cyan shrink-0 mt-0.5" />
                <span className="leading-snug">{profile.address}</span>
              </div>
            )}
            <div className="flex flex-wrap items-center gap-2.5 pt-1">
              {profile.instagram && (
                <a
                  href={buildInstagramUrl(profile.instagram)}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="min-h-[36px] px-3 rounded-xl bg-slate-500/10 hover:bg-slate-500/20 text-body text-xs font-bold flex items-center gap-1.5 transition-colors"
                >
                  <Instagram className="w-3.5 h-3.5 title-cyan" />
                  {profile.instagram}
                </a>
              )}
              <a
                href={buildWhatsAppUrl(profile.whatsapp, waMessage)}
                target="_blank"
                rel="noopener noreferrer"
                className="min-h-[36px] px-3 rounded-xl bg-slate-500/10 hover:bg-slate-500/20 text-body text-xs font-bold flex items-center gap-1.5 transition-colors"
              >
                <MessageCircle className="w-3.5 h-3.5 subtitle-green" />
                Mensagem direta
              </a>
            </div>
          </div>
        </div>
        </section>
      </div>

      {/* Mural de Aniversariantes (EXCLUSIVO PARA ADMIN) */}
      {role === 'admin' && (
        <BirthdayBoard
          clients={clients}
          ownerName={profile.ownerName}
          companyName={profile.companyName}
        />
      )}

      {/* Mural de Informação */}
      {sortedBulletins.length > 0 && (
        <section className="space-y-4">
          <div>
            <h2 className="text-xl sm:text-2xl font-bold title-cyan flex items-center gap-2">
              <Megaphone className="w-5 h-5" />
              Mural de Informações
            </h2>
            <p className="text-sm subtitle-green mt-0.5">Avisos, novidades e comunicados do estúdio</p>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {sortedBulletins.map((post) => (
              <article
                key={post.id}
                className="app-surface rounded-3xl p-5 space-y-2"
              >
                <div className="flex items-start justify-between gap-3">
                  <h3 className="text-base font-bold text-body flex items-center gap-2">
                    {post.pinned && <Pin className="w-4 h-4 title-cyan shrink-0" />}
                    <span>{post.title}</span>
                  </h3>
                  <span className="text-xs text-quiet tabular whitespace-nowrap">
                    {formatDateBR(post.date)}
                  </span>
                </div>
                <p className="text-sm text-subtle leading-relaxed">{post.message}</p>
              </article>
            ))}
          </div>
        </section>
      )}

      {/* Serviços e Valores */}
      <section className="space-y-4" id="servicos">
        <div className="flex flex-wrap items-end justify-between gap-3">
          <div>
            <h2 className="text-xl sm:text-2xl font-bold title-cyan">Serviços e Valores</h2>
            <p className="text-sm subtitle-green mt-0.5">
              Você pode combinar mais de um serviço no mesmo agendamento
            </p>
          </div>
        </div>

        {activeServices.length === 0 ? (
          <div className="app-surface rounded-3xl p-8 text-center space-y-2">
            <p className="text-base font-bold text-body">Nenhum serviço cadastrado ainda</p>
            <p className="text-sm text-subtle">
              Assim que os serviços forem adicionados no painel, eles aparecerão aqui automaticamente.
            </p>
          </div>
        ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {activeServices.map((srv) => (
            <div
              key={srv.id}
              className="app-surface rounded-3xl p-5 flex flex-col justify-between gap-4"
            >
              <div className="space-y-2">
                <div className="flex flex-wrap items-baseline justify-between gap-2">
                  <h3 className="text-lg font-bold text-body">{srv.name}</h3>
                  <span className="text-xs text-quiet flex items-center gap-1 tabular whitespace-nowrap">
                    <Clock className="w-3.5 h-3.5" />
                    {formatDuration(srv.durationMinutes)}
                  </span>
                </div>
                <p className="text-sm text-subtle leading-relaxed">{srv.description}</p>
              </div>

              <div className="pt-3 border-t app-border flex flex-wrap items-center justify-between gap-3">
                <div className="space-y-0.5 tabular">
                  <div className="text-lg font-extrabold title-cyan">
                    {formatCurrency(srv.cashPrice)}
                    <span className="text-xs font-semibold text-quiet ml-1.5">à vista</span>
                  </div>
                  <div className="text-xs subtitle-green font-semibold">
                    Parcelado: {formatCurrency(srv.installmentPrice)}
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => onRequestBook(srv.id)}
                  className="min-h-[38px] px-3.5 rounded-xl bg-[#02AAFE] hover:bg-[#0296e0] text-white font-bold text-xs sm:text-sm flex items-center gap-1.5 transition-colors whitespace-nowrap"
                >
                  Agendar
                  <ArrowRight className="w-3.5 h-3.5 sm:w-4 sm:h-4" />
                </button>
              </div>
            </div>
          ))}
        </div>
        )}
      </section>

      {/* Calendário Mensal de Disponibilidade na Tela Inicial */}
      <section className="space-y-4">
        <div className="flex flex-wrap items-end justify-between gap-3">
          <div>
            <h2 className="text-xl sm:text-2xl font-bold title-cyan">Calendário de Horários</h2>
            <p className="text-sm subtitle-green mt-0.5 capitalize">
              {formatMonthName(calendarMonthDate.getMonth())} de {calendarMonthDate.getFullYear()} · toque em um dia disponível para agendar
            </p>
          </div>
          <div className="flex items-center gap-1.5">
            <button
              type="button"
              onClick={() => shiftCalendarMonth(-1)}
              className="min-w-[36px] min-h-[36px] rounded-xl app-surface flex items-center justify-center hover:opacity-80"
              aria-label="Mês anterior"
            >
              <ChevronLeft className="w-4 h-4" />
            </button>
            <button
              type="button"
              onClick={() => {
                setCalendarMonthDate(parseISODate(todayISO));
                setSelectedPreviewDate(todayISO);
              }}
              className="min-h-[36px] px-3 rounded-xl app-surface text-xs font-bold text-body hover:opacity-80 whitespace-nowrap"
            >
              Mês atual
            </button>
            <button
              type="button"
              onClick={() => shiftCalendarMonth(1)}
              className="min-w-[36px] min-h-[36px] rounded-xl app-surface flex items-center justify-center hover:opacity-80"
              aria-label="Próximo mês"
            >
              <ChevronRight className="w-4 h-4" />
            </button>
          </div>
        </div>

        <div className="app-surface rounded-3xl px-1.5 py-3 sm:p-6 space-y-4">
          <div className="space-y-1.5">
            <div className="grid grid-cols-7 gap-0.5 sm:gap-1.5 text-center">
              {['Dom', 'Seg', 'Ter', 'Qua', 'Qui', 'Sex', 'Sáb'].map((dayLabel) => (
                <div key={dayLabel} className="text-[10px] sm:text-xs font-bold subtitle-green py-1">
                  {dayLabel}
                </div>
              ))}
            </div>

            <div className="grid grid-cols-7 gap-0.5 sm:gap-1.5">
              {monthCells.map((iso, idx) => {
                if (!iso) return <div key={`home_empty_${idx}`} className="min-h-[54px] sm:min-h-[74px]" />;
                const d = parseISODate(iso);
                const isPast = iso < todayISO;
                const open = !isPast && isWorkingDay(iso, schedule);
                const hasAvailable = open
                  ? computeAvailableSlots(iso, previewDuration, schedule, appointments).some(
                      (s) => s.available
                    )
                  : false;
                const isSelected = iso === selectedPreviewDate && !isPast;
                const isToday = iso === todayISO;

                return (
                  <button
                    key={iso}
                    type="button"
                    disabled={isPast}
                    onClick={() => setSelectedPreviewDate(iso)}
                    title={
                      isPast
                        ? 'Data já encerrada'
                        : open
                        ? hasAvailable
                          ? 'Dia disponível'
                          : 'Dia lotado'
                        : 'Dia fechado'
                    }
                    className={`min-h-[54px] sm:min-h-[74px] px-0.5 py-1.5 sm:p-2 rounded-lg sm:rounded-2xl border flex flex-col items-center sm:items-start justify-between text-center sm:text-left transition-colors ${
                      isPast
                        ? 'app-border opacity-30 cursor-not-allowed text-quiet'
                        : isSelected
                        ? 'bg-[#02AAFE] border-[#02AAFE] text-white'
                        : isToday
                        ? 'border-[#02AAFE] bg-[#02AAFE]/10 text-body'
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
                        Encerrado
                      </span>
                    ) : open ? (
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
                    ) : (
                      <span className="text-[7px] min-[400px]:text-[8px] sm:text-[10px] leading-none text-quiet tracking-tighter sm:tracking-normal whitespace-nowrap">
                        Fechado
                      </span>
                    )}
                  </button>
                );
              })}
            </div>
          </div>

          <div className="pt-3 border-t app-border space-y-3 px-1">
            {selectedPreviewDate < todayISO ? (
              <p className="text-sm text-subtle">
                Datas retroativas não permitem agendamento. Selecione hoje ou uma data futura.
              </p>
            ) : !isWorkingDay(selectedPreviewDate, schedule) ? (
              <p className="text-sm text-subtle">
                Fechado em {formatDateBR(selectedPreviewDate)}. Selecione outro dia no calendário acima.
              </p>
            ) : previewSlots.length === 0 ? (
              <p className="text-sm text-subtle">
                Todos os horários livres de {formatDateBR(selectedPreviewDate)} já foram preenchidos.
              </p>
            ) : (
              <>
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <p className="text-xs sm:text-sm text-subtle">
                    Dia <strong className="subtitle-green">disponível</strong> em{' '}
                    <strong className="text-body tabular">{formatDateBR(selectedPreviewDate)}</strong>
                  </p>
                  <button
                    type="button"
                    onClick={() => onOpenAgenda(selectedPreviewDate)}
                    className="text-xs font-bold title-cyan hover:underline flex items-center gap-1 whitespace-nowrap"
                  >
                    Expandir agenda
                    <ArrowRight className="w-3.5 h-3.5" />
                  </button>
                </div>
                <div className="flex flex-wrap gap-1.5">
                  {previewSlots.slice(0, 14).map((slot) => (
                    <button
                      key={slot.startTime}
                      type="button"
                      onClick={() => onRequestBook(undefined, selectedPreviewDate)}
                      className="min-h-[36px] px-3 rounded-xl bg-slate-500/10 hover:bg-[#02AAFE]/20 border app-border text-xs sm:text-sm font-bold text-body tabular transition-colors"
                    >
                      {slot.startTime}
                    </button>
                  ))}
                  {previewSlots.length > 14 && (
                    <button
                      type="button"
                      onClick={() => onOpenAgenda(selectedPreviewDate)}
                      className="min-h-[36px] px-3 rounded-xl text-xs font-bold title-cyan"
                    >
                      +{previewSlots.length - 14} horários
                    </button>
                  )}
                </div>
              </>
            )}
          </div>
        </div>
      </section>
    </div>
  );
}
