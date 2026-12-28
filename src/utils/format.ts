import { AppointmentRecord, WorkSchedule } from '../types';

export function formatCurrency(value: number): string {
  return new Intl.NumberFormat('pt-BR', {
    style: 'currency',
    currency: 'BRL',
  }).format(Number.isFinite(value) ? value : 0);
}

export function normalizeText(value: string): string {
  return value
    .trim()
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '');
}

export function normalizePhone(value: string): string {
  return value.replace(/\D/g, '');
}

export function formatPhoneDisplay(value: string): string {
  const digits = normalizePhone(value);
  if (digits.length === 11) {
    return `(${digits.slice(0, 2)}) ${digits.slice(2, 7)}-${digits.slice(7)}`;
  }
  if (digits.length === 10) {
    return `(${digits.slice(0, 2)}) ${digits.slice(2, 6)}-${digits.slice(6)}`;
  }
  return value;
}

export function formatDuration(minutes: number): string {
  if (minutes < 60) return `${minutes} min`;
  const h = Math.floor(minutes / 60);
  const m = minutes % 60;
  return m === 0 ? `${h}h` : `${h}h ${m}min`;
}

export function buildWhatsAppUrl(phone: string, message?: string): string {
  let digits = normalizePhone(phone);
  if (digits.length >= 10 && digits.length <= 11) {
    digits = `55${digits}`;
  }
  const encoded = message ? `?text=${encodeURIComponent(message)}` : '';
  return `https://wa.me/${digits}${encoded}`;
}

export function buildInstagramUrl(handle: string): string {
  const cleaned = handle.trim().replace(/^@/, '').replace(/^https?:\/\/(www\.)?instagram\.com\//, '').replace(/\/$/, '');
  return `https://instagram.com/${cleaned}`;
}

export function buildGoogleMapsDirectionsUrl(origin: string, destination: string): string {
  const params = new URLSearchParams({
    api: '1',
    origin,
    destination,
    travelmode: 'driving',
  });
  return `https://www.google.com/maps/dir/?${params.toString()}`;
}

export function buildWazeUrl(destination: string): string {
  const params = new URLSearchParams({
    q: destination,
    navigate: 'yes',
  });
  return `https://www.waze.com/ul?${params.toString()}`;
}

export function getTodayISO(): string {
  const now = new Date();
  return toISODate(now);
}

export function toISODate(date: Date): string {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, '0');
  const d = String(date.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export function parseISODate(iso: string): Date {
  const [y, m, d] = iso.split('-').map(Number);
  return new Date(y, (m || 1) - 1, d || 1);
}

export function formatDateBR(iso: string): string {
  if (!iso) return '—';
  const parts = iso.split('-');
  if (parts.length !== 3) return iso;
  return `${parts[2]}/${parts[1]}/${parts[0]}`;
}

export function formatDateLongBR(iso: string): string {
  const d = parseISODate(iso);
  return d.toLocaleDateString('pt-BR', {
    weekday: 'long',
    day: '2-digit',
    month: 'long',
    year: 'numeric',
  });
}

export function formatWeekdayShort(dayIndex: number): string {
  const labels = ['Dom', 'Seg', 'Ter', 'Qua', 'Qui', 'Sex', 'Sáb'];
  return labels[dayIndex] || '';
}

export function formatMonthName(monthIndex: number): string {
  const labels = [
    'Janeiro', 'Fevereiro', 'Março', 'Abril', 'Maio', 'Junho',
    'Julho', 'Agosto', 'Setembro', 'Outubro', 'Novembro', 'Dezembro',
  ];
  return labels[monthIndex] || '';
}

export function timeToMinutes(hhmm: string): number {
  const [h, m] = hhmm.split(':').map(Number);
  return (h || 0) * 60 + (m || 0);
}

export function minutesToTime(totalMinutes: number): string {
  const h = Math.floor(totalMinutes / 60);
  const m = totalMinutes % 60;
  return `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}`;
}

export function addDays(iso: string, days: number): string {
  const d = parseISODate(iso);
  d.setDate(d.getDate() + days);
  return toISODate(d);
}

export function getStartOfWeekISO(iso: string): string {
  const d = parseISODate(iso);
  const day = d.getDay(); // 0 = Sun
  const diff = day === 0 ? -6 : 1 - day; // Week starts Monday
  d.setDate(d.getDate() + diff);
  return toISODate(d);
}

export function getWeekDaysISO(iso: string): string[] {
  const start = getStartOfWeekISO(iso);
  return Array.from({ length: 7 }, (_, i) => addDays(start, i));
}

export function getMonthBoundsISO(year: number, monthIndex: number): { start: string; end: string } {
  const start = new Date(year, monthIndex, 1);
  const end = new Date(year, monthIndex + 1, 0);
  return { start: toISODate(start), end: toISODate(end) };
}

export function isWorkingDay(iso: string, schedule: WorkSchedule): boolean {
  const day = parseISODate(iso).getDay();
  return schedule.workDays.includes(day);
}

export interface AvailableSlot {
  startTime: string;
  endTime: string;
  available: boolean;
  overtime?: boolean;
  reason?: 'ocupado' | 'intervalo' | 'fora_expediente' | 'passado';
}

/**
 * Computes valid non-overlapping time slots strictly enforcing:
 * - Hipótese 1: start + duration + buffer <= next booking start
 * - Hipótese 2: start >= previous booking end + buffer
 * - Hipótese 3: slots starting before workEnd that exceed workEnd are allowed with `overtime: true`
 */
export function computeAvailableSlots(
  dateISO: string,
  requiredDurationMinutes: number,
  schedule: WorkSchedule,
  appointments: AppointmentRecord[],
  excludeAppointmentId?: string,
  travelBufferOverride?: number
): AvailableSlot[] {
  if (dateISO < getTodayISO() || !isWorkingDay(dateISO, schedule) || requiredDurationMinutes <= 0) {
    return [];
  }

  const workStart = timeToMinutes(schedule.startTime);
  const workEnd = timeToMinutes(schedule.endTime);
  if (workEnd <= workStart) return [];

  const hasLunch = Boolean(schedule.lunchStart && schedule.lunchEnd);
  const lunchStart = hasLunch ? timeToMinutes(schedule.lunchStart) : -1;
  const lunchEnd = hasLunch ? timeToMinutes(schedule.lunchEnd) : -1;

  const step = Math.max(15, Math.min(60, schedule.slotStepMinutes || 15));
  const rawBuffer =
    typeof travelBufferOverride === 'number'
      ? travelBufferOverride
      : schedule.defaultTravelBufferMinutes || 0;
  const buffer = Math.max(0, Math.min(180, rawBuffer));

  const dayBookings = appointments
    .filter(
      (a) =>
        a.date === dateISO &&
        a.status !== 'cancelado' &&
        a.id !== excludeAppointmentId
    )
    .map((a) => ({
      start: timeToMinutes(a.startTime),
      end: timeToMinutes(a.endTime),
    }));

  const now = new Date();
  const isToday = dateISO === toISODate(now);
  const currentMinutes = now.getHours() * 60 + now.getMinutes();

  const slots: AvailableSlot[] = [];

  for (let start = workStart; start < workEnd; start += step) {
    const end = start + requiredDurationMinutes;
    const overtime = end > workEnd;
    let available = true;
    let reason: AvailableSlot['reason'];

    if (isToday && start < currentMinutes + 15) {
      available = false;
      reason = 'passado';
    } else if (hasLunch && lunchEnd > lunchStart && start < lunchEnd && end > lunchStart) {
      available = false;
      reason = 'intervalo';
    } else if (dayBookings.some((b) => start < b.end + buffer && end + buffer > b.start)) {
      available = false;
      reason = 'ocupado';
    }

    slots.push({
      startTime: minutesToTime(start),
      endTime: minutesToTime(end),
      available,
      overtime,
      reason,
    });
  }

  return slots;
}

/**
 * Checks if a specific time interval overlaps any existing active appointment or breaks schedule rules.
 */
export function hasTimeConflict(
  dateISO: string,
  startTime: string,
  endTime: string,
  schedule: WorkSchedule,
  appointments: AppointmentRecord[],
  excludeAppointmentId?: string,
  travelBufferOverride?: number
): string | null {
  if (dateISO < getTodayISO()) {
    return 'Não é possível agendar em datas retroativas.';
  }
  if (!isWorkingDay(dateISO, schedule)) {
    return 'Este dia não faz parte do expediente configurado.';
  }
  const start = timeToMinutes(startTime);
  const end = timeToMinutes(endTime);
  const workStart = timeToMinutes(schedule.startTime);
  const workEnd = timeToMinutes(schedule.endTime);

  // Hipótese 3: permite iniciar até o fim do expediente (exceder o término apenas gera alerta visual)
  if (start < workStart || start >= workEnd) {
    return `O início do serviço precisa estar dentro do expediente (${schedule.startTime} às ${schedule.endTime}).`;
  }

  if (schedule.lunchStart && schedule.lunchEnd) {
    const lunchStart = timeToMinutes(schedule.lunchStart);
    const lunchEnd = timeToMinutes(schedule.lunchEnd);
    if (lunchEnd > lunchStart && start < lunchEnd && end > lunchStart) {
      return `O horário escolhido coincide com o intervalo (${schedule.lunchStart} às ${schedule.lunchEnd}).`;
    }
  }

  const rawBuffer =
    typeof travelBufferOverride === 'number'
      ? travelBufferOverride
      : schedule.defaultTravelBufferMinutes || 0;
  const buffer = Math.max(0, Math.min(180, rawBuffer));

  const conflict = appointments.find((a) => {
    if (a.date !== dateISO || a.status === 'cancelado' || a.id === excludeAppointmentId) {
      return false;
    }
    const bStart = timeToMinutes(a.startTime);
    const bEnd = timeToMinutes(a.endTime);
    return start < bEnd + buffer && end + buffer > bStart;
  });

  if (conflict) {
    if (buffer > 0) {
      return `Conflito com outro agendamento (${conflict.startTime} às ${conflict.endTime}) considerando ${buffer} min de deslocamento.`;
    }
    return `Conflito de horário com outro agendamento (${conflict.startTime} às ${conflict.endTime}). Escolha outro horário.`;
  }

  return null;
}

export function generateId(prefix = 'id'): string {
  return `${prefix}_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 7)}`;
}
