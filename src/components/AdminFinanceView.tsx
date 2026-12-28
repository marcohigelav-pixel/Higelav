import { useMemo, useState } from 'react';
import { FileDown, CheckCircle2, Clock, AlertCircle } from 'lucide-react';
import {
  AppointmentRecord,
  ClientRecord,
  CompanyProfile,
  FinancePeriod,
} from '../types';
import {
  addDays,
  formatCurrency,
  formatDateBR,
  getMonthBoundsISO,
  getStartOfWeekISO,
  getTodayISO,
  parseISODate,
} from '../utils/format';
import { generateFinancialPdf } from '../utils/pdfReport';

interface AdminFinanceViewProps {
  appointments: AppointmentRecord[];
  clients: ClientRecord[];
  profile: CompanyProfile;
  onTogglePaid: (appointmentId: string) => void;
}

export function AdminFinanceView({
  appointments,
  clients,
  profile,
  onTogglePaid,
}: AdminFinanceViewProps) {
  const todayISO = getTodayISO();
  const todayDate = parseISODate(todayISO);

  const [period, setPeriod] = useState<FinancePeriod>('mes');
  const [customStart, setCustomStart] = useState(() => getMonthBoundsISO(todayDate.getFullYear(), todayDate.getMonth()).start);
  const [customEnd, setCustomEnd] = useState(() => getMonthBoundsISO(todayDate.getFullYear(), todayDate.getMonth()).end);
  const [clientFilter, setClientFilter] = useState<string>('todos');
  const [generating, setGenerating] = useState(false);
  const [pdfError, setPdfError] = useState('');

  const { startDate, endDate } = useMemo(() => {
    const baseDate = parseISODate(todayISO);
    if (period === 'semana') {
      const start = getStartOfWeekISO(todayISO);
      return { startDate: start, endDate: addDays(start, 6) };
    }
    if (period === 'mes') {
      const bounds = getMonthBoundsISO(baseDate.getFullYear(), baseDate.getMonth());
      return { startDate: bounds.start, endDate: bounds.end };
    }
    if (period === 'ano') {
      const y = baseDate.getFullYear();
      return { startDate: `${y}-01-01`, endDate: `${y}-12-31` };
    }
    return { startDate: customStart, endDate: customEnd };
  }, [period, todayISO, customStart, customEnd]);

  const filteredAppointments = useMemo(() => {
    return appointments
      .filter((a) => {
        if (a.status === 'cancelado') return false;
        if (a.date < startDate || a.date > endDate) return false;
        if (clientFilter !== 'todos' && a.clientId !== clientFilter) return false;
        return true;
      })
      .sort((a, b) => `${b.date} ${b.startTime}`.localeCompare(`${a.date} ${a.startTime}`));
  }, [appointments, startDate, endDate, clientFilter]);

  const metrics = useMemo(() => {
    const received = filteredAppointments
      .filter((a) => a.paymentStatus === 'pago')
      .reduce((sum, a) => sum + a.totalAmount, 0);
    const pending = filteredAppointments
      .filter((a) => a.paymentStatus === 'pendente')
      .reduce((sum, a) => sum + a.totalAmount, 0);
    const total = received + pending;
    return { received, pending, total, count: filteredAppointments.length };
  }, [filteredAppointments]);

  const selectedClientName = useMemo(() => {
    if (clientFilter === 'todos') return 'Todos os clientes';
    return clients.find((c) => c.id === clientFilter)?.name || 'Cliente';
  }, [clientFilter, clients]);

  const handleDownloadPdf = async () => {
    setPdfError('');
    setGenerating(true);
    try {
      await generateFinancialPdf({
        profile,
        appointments: filteredAppointments,
        startDate,
        endDate,
        clientLabel: selectedClientName,
      });
    } catch (err) {
      console.error('PDF error:', err);
      setPdfError('Não foi possível gerar o PDF agora. Tente novamente.');
    } finally {
      setGenerating(false);
    }
  };

  const ratioReceived = metrics.total > 0 ? Math.round((metrics.received / metrics.total) * 100) : 0;

  return (
    <div className="space-y-6 pb-8">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold title-cyan">Controle Financeiro</h1>
          <p className="text-sm subtitle-green mt-0.5 tabular">
            Período: {formatDateBR(startDate)} até {formatDateBR(endDate)}
          </p>
        </div>

        <button
          type="button"
          disabled={generating}
          onClick={handleDownloadPdf}
          className="min-h-[48px] px-5 rounded-2xl bg-[#02AAFE] hover:bg-[#0296e0] text-white font-bold text-sm flex items-center justify-center gap-2 transition-colors whitespace-nowrap disabled:opacity-60"
        >
          <FileDown className="w-4 h-4" />
          {generating ? 'Gerando PDF...' : 'Gerar Relatório PDF'}
        </button>
      </div>

      {pdfError && (
        <div className="flex items-center gap-2 p-3.5 rounded-2xl bg-red-500/15 border border-red-500/30 text-sm text-red-400">
          <AlertCircle className="w-4 h-4 shrink-0" />
          <span>{pdfError}</span>
        </div>
      )}

      {/* Filters */}
      <div className="app-surface rounded-3xl p-4 sm:p-5 space-y-4">
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-1.5 p-1 rounded-2xl bg-slate-500/10">
          {([
            ['semana', 'Semana'],
            ['mes', 'Mês'],
            ['ano', 'Ano'],
            ['personalizado', 'Período'],
          ] as [FinancePeriod, string][]).map(([val, label]) => (
            <button
              key={val}
              type="button"
              onClick={() => setPeriod(val)}
              className={`min-h-[40px] rounded-xl text-xs sm:text-sm font-bold transition-colors ${
                period === val ? 'bg-[#02AAFE] text-white' : 'text-subtle hover:text-body'
              }`}
            >
              {label}
            </button>
          ))}
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
          {period === 'personalizado' && (
            <>
              <div>
                <label className="block text-xs font-bold text-subtle mb-1">Data de início</label>
                <input
                  type="date"
                  value={customStart}
                  onChange={(e) => setCustomStart(e.target.value)}
                  className="w-full min-h-[46px] px-3.5 rounded-2xl bg-slate-500/10 border app-border text-sm text-body focus:outline-none focus:ring-2 focus:ring-[#02AAFE]"
                />
              </div>
              <div>
                <label className="block text-xs font-bold text-subtle mb-1">Data final</label>
                <input
                  type="date"
                  value={customEnd}
                  onChange={(e) => setCustomEnd(e.target.value)}
                  className="w-full min-h-[46px] px-3.5 rounded-2xl bg-slate-500/10 border app-border text-sm text-body focus:outline-none focus:ring-2 focus:ring-[#02AAFE]"
                />
              </div>
            </>
          )}
          <div className={period === 'personalizado' ? '' : 'sm:col-span-3'}>
            <label className="block text-xs font-bold text-subtle mb-1">
              Filtrar por cliente (também aplicado ao PDF)
            </label>
            <select
              value={clientFilter}
              onChange={(e) => setClientFilter(e.target.value)}
              className="w-full min-h-[46px] px-4 rounded-2xl bg-slate-500/10 border app-border text-sm text-body focus:outline-none focus:ring-2 focus:ring-[#02AAFE]"
            >
              <option value="todos">
                Todos os clientes
              </option>
              {clients.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.name}
                </option>
              ))}
            </select>
          </div>
        </div>
      </div>

      {/* KPI Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        <div className="app-surface rounded-3xl p-5 space-y-1">
          <div className="text-xs font-bold text-subtle flex items-center gap-1.5">
            <CheckCircle2 className="w-4 h-4 subtitle-green" />
            Recebidos
          </div>
          <div className="text-2xl sm:text-3xl font-extrabold subtitle-green tabular">
            {formatCurrency(metrics.received)}
          </div>
          <div className="text-xs text-quiet tabular">{ratioReceived}% do total</div>
        </div>

        <div className="app-surface rounded-3xl p-5 space-y-1">
          <div className="text-xs font-bold text-subtle flex items-center gap-1.5">
            <Clock className="w-4 h-4 title-cyan" />
            A Receber
          </div>
          <div className="text-2xl sm:text-3xl font-extrabold title-cyan tabular">
            {formatCurrency(metrics.pending)}
          </div>
          <div className="text-xs text-quiet tabular">{100 - ratioReceived}% pendente</div>
        </div>

        <div className="app-surface rounded-3xl p-5 space-y-1">
          <div className="text-xs font-bold text-subtle">Total do Período</div>
          <div className="text-2xl sm:text-3xl font-extrabold text-body tabular">
            {formatCurrency(metrics.total)}
          </div>
          <div className="text-xs text-quiet tabular">{metrics.count} atendimento(s)</div>
        </div>
      </div>

      {/* Simple visual progress bar */}
      {metrics.total > 0 && (
        <div className="app-surface rounded-3xl p-4 sm:p-5 space-y-2">
          <div className="flex justify-between text-xs font-bold tabular">
            <span className="subtitle-green">Recebido: {ratioReceived}%</span>
            <span className="title-cyan">A receber: {100 - ratioReceived}%</span>
          </div>
          <div className="w-full h-3 rounded-full bg-slate-500/20 overflow-hidden flex">
            <div
              className="h-full bg-[#22C55E] transition-all duration-300"
              style={{ width: `${ratioReceived}%` }}
            />
            <div
              className="h-full bg-[#02AAFE] transition-all duration-300"
              style={{ width: `${100 - ratioReceived}%` }}
            />
          </div>
        </div>
      )}

      {/* Records List */}
      <div className="space-y-3">
        <h2 className="text-lg font-bold title-cyan">Lançamentos ({filteredAppointments.length})</h2>
        {filteredAppointments.length === 0 ? (
          <div className="app-surface rounded-3xl p-8 text-center text-subtle">
            Nenhum lançamento financeiro para o período e filtro selecionados.
          </div>
        ) : (
          <div className="space-y-2.5">
            {filteredAppointments.map((apt) => (
              <div
                key={apt.id}
                className="app-surface rounded-3xl p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
              >
                <div className="space-y-0.5 min-w-0">
                  <div className="text-xs text-quiet tabular">
                    {formatDateBR(apt.date)} · {apt.startTime}–{apt.endTime} ·{' '}
                    {apt.paymentCategory === 'parcelado'
                      ? `${apt.paymentMethodName} (${apt.installments}x)`
                      : apt.paymentMethodName}
                  </div>
                  <div className="text-base font-bold text-body truncate">{apt.clientName}</div>
                  <div className="text-xs text-subtle truncate">
                    {apt.services.map((s) => s.name).join(' + ')}
                  </div>
                </div>

                <div className="flex items-center justify-between sm:justify-end gap-3 shrink-0">
                  <div className="text-right tabular">
                    <div className="text-base font-extrabold title-cyan">
                      {formatCurrency(apt.totalAmount)}
                    </div>
                    <div
                      className={`text-xs font-bold ${
                        apt.paymentStatus === 'pago' ? 'subtitle-green' : 'text-amber-400'
                      }`}
                    >
                      {apt.paymentStatus === 'pago'
                        ? 'Pago'
                        : apt.status === 'aguardando_sinal'
                        ? 'Aguardando sinal'
                        : apt.depositPaid && apt.depositAmount
                        ? `A receber (sinal ${formatCurrency(apt.depositAmount)} pago)`
                        : 'A receber'}
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => onTogglePaid(apt.id)}
                    className={`min-h-[42px] px-3.5 rounded-2xl text-xs font-bold whitespace-nowrap transition-colors ${
                      apt.paymentStatus === 'pago'
                        ? 'bg-slate-500/15 text-subtle hover:bg-slate-500/25'
                        : 'bg-[#02AAFE] text-white hover:bg-[#0296e0]'
                    }`}
                  >
                    {apt.paymentStatus === 'pago' ? 'Reabrir' : 'Marcar Pago'}
                  </button>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
