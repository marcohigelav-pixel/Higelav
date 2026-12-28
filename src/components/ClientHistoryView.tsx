import { useMemo } from 'react';
import { CalendarDays, ExternalLink, MessageCircle, Plus, QrCode } from 'lucide-react';
import { AppointmentRecord, ClientRecord, CompanyProfile } from '../types';
import {
  buildGoogleMapsDirectionsUrl,
  buildWhatsAppUrl,
  formatCurrency,
  formatDateBR,
  formatDuration,
} from '../utils/format';

interface ClientHistoryViewProps {
  client: ClientRecord;
  appointments: AppointmentRecord[];
  profile: CompanyProfile;
  onRequestBook: () => void;
  onOpenPixDeposit?: (appointment: AppointmentRecord) => void;
}

export function ClientHistoryView({
  client,
  appointments,
  profile,
  onRequestBook,
  onOpenPixDeposit,
}: ClientHistoryViewProps) {
  const myAppointments = useMemo(
    () =>
      appointments
        .filter((a) => a.clientId === client.id)
        .sort((a, b) => `${b.date} ${b.startTime}`.localeCompare(`${a.date} ${a.startTime}`)),
    [appointments, client.id]
  );

  const totalSpent = myAppointments
    .filter((a) => a.status !== 'cancelado' && a.paymentStatus === 'pago')
    .reduce((sum, a) => sum + a.totalAmount, 0);

  const totalPending = myAppointments
    .filter((a) => a.status !== 'cancelado' && a.paymentStatus === 'pendente')
    .reduce((sum, a) => sum + a.totalAmount, 0);

  return (
    <div className="space-y-6 pb-8">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold title-cyan">Meu Histórico de Serviços</h1>
          <p className="text-sm subtitle-green mt-0.5">Olá, {client.name}</p>
        </div>
        <button
          type="button"
          onClick={onRequestBook}
          className="min-h-[46px] px-5 rounded-2xl bg-[#02AAFE] hover:bg-[#0296e0] text-white font-bold text-sm flex items-center justify-center gap-2 whitespace-nowrap"
        >
          <Plus className="w-4 h-4" />
          Novo Agendamento
        </button>
      </div>

      {/* Summary row */}
      <div className="grid grid-cols-2 sm:grid-cols-3 gap-3 sm:gap-4">
        <div className="app-surface rounded-3xl p-4 sm:p-5">
          <div className="text-xs text-subtle">Total de visitas</div>
          <div className="text-2xl font-extrabold text-body tabular mt-1">
            {myAppointments.filter((a) => a.status !== 'cancelado').length}
          </div>
        </div>
        <div className="app-surface rounded-3xl p-4 sm:p-5">
          <div className="text-xs text-subtle">Total pago</div>
          <div className="text-2xl font-extrabold subtitle-green tabular mt-1">
            {formatCurrency(totalSpent)}
          </div>
        </div>
        <div className="app-surface rounded-3xl p-4 sm:p-5 col-span-2 sm:col-span-1">
          <div className="text-xs text-subtle">A pagar</div>
          <div className="text-2xl font-extrabold title-cyan tabular mt-1">
            {formatCurrency(totalPending)}
          </div>
        </div>
      </div>

      {/* Appointments list */}
      {myAppointments.length === 0 ? (
        <div className="app-surface rounded-3xl p-8 text-center space-y-3">
          <CalendarDays className="w-10 h-10 title-cyan mx-auto opacity-80" />
          <p className="text-base font-bold text-body">Você ainda não tem agendamentos</p>
          <p className="text-sm text-subtle">
            Escolha seus serviços e garanta o melhor horário direto pelo aplicativo.
          </p>
        </div>
      ) : (
        <div className="space-y-3">
          {myAppointments.map((apt) => {
            const hasRoute = Boolean(apt.serviceAddress?.trim() && profile.address?.trim());
            return (
            <div key={apt.id} className="app-surface rounded-3xl p-4 sm:p-5 space-y-3">
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div className="space-y-1.5 min-w-0">
                  <div className="flex flex-wrap items-center gap-2 text-xs font-bold tabular text-subtle">
                    <span className="title-cyan">{formatDateBR(apt.date)}</span>
                    <span className="text-quiet">·</span>
                    <span>{apt.startTime}–{apt.endTime}</span>
                    <span className="text-quiet">·</span>
                    <span>{formatDuration(apt.totalDurationMinutes)}</span>
                  </div>
                  <h3 className="text-base font-bold text-body">
                    {apt.services.map((s) => s.name).join(' + ')}
                  </h3>
                  <div className="flex flex-wrap items-center gap-2 text-xs">
                    <span
                      className={`px-2.5 py-0.5 rounded-lg font-bold border ${
                        apt.status === 'cancelado'
                          ? 'bg-red-500/10 border-red-500/30 text-red-400'
                          : apt.status === 'concluido'
                          ? 'bg-[#22C55E]/15 border-[#22C55E]/35 subtitle-green'
                          : apt.status === 'aguardando_sinal'
                          ? 'bg-amber-500/15 border-amber-500/35 text-amber-400'
                          : 'bg-[#02AAFE]/15 border-[#02AAFE]/35 title-cyan'
                      }`}
                    >
                      {apt.status === 'cancelado'
                        ? 'Cancelado'
                        : apt.status === 'concluido'
                        ? 'Serviço concluído'
                        : apt.status === 'aguardando_sinal'
                        ? 'Aguardando sinal'
                        : 'Agendado'}
                    </span>
                    <span className="text-quiet">
                      {apt.paymentCategory === 'parcelado'
                        ? `${apt.paymentMethodName} (${apt.installments}x de ${formatCurrency(apt.installmentValue)})`
                        : apt.paymentMethodName}
                    </span>
                    {apt.status !== 'cancelado' && (
                      <span
                        className={
                          apt.paymentStatus === 'pago'
                            ? 'subtitle-green font-semibold'
                            : 'text-amber-400 font-semibold'
                        }
                      >
                        · {apt.paymentStatus === 'pago' ? 'Pago' : 'A pagar'}
                      </span>
                    )}
                    {apt.depositAmount && apt.depositAmount > 0 ? (
                      <span
                        className={
                          apt.depositPaid
                            ? 'subtitle-green font-semibold tabular'
                            : 'text-amber-400 font-semibold tabular'
                        }
                      >
                        · Sinal ({apt.depositPercent || 0}%): {formatCurrency(apt.depositAmount)}
                        {apt.depositPaid
                          ? ' (pago)'
                          : apt.status === 'agendado' || apt.status === 'concluido'
                          ? ' (em aberto)'
                          : ''}
                      </span>
                    ) : null}
                  </div>
                </div>
                <div className="text-lg font-extrabold title-cyan tabular">
                  {formatCurrency(apt.totalAmount)}
                </div>
              </div>

              <div className="pt-2 border-t app-border flex flex-wrap items-center justify-end gap-2">
                {apt.status === 'aguardando_sinal' && !apt.depositPaid && onOpenPixDeposit && (
                  <button
                    type="button"
                    onClick={() => onOpenPixDeposit(apt)}
                    className="min-h-[40px] px-3.5 rounded-2xl bg-amber-500 hover:bg-amber-400 text-slate-950 text-xs font-bold flex items-center gap-1.5 transition-colors"
                  >
                    <QrCode className="w-4 h-4" />
                    Pagar sinal (Pix)
                  </button>
                )}
                {hasRoute && (
                  <a
                    href={buildGoogleMapsDirectionsUrl(profile.address, apt.serviceAddress!)}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="min-h-[40px] px-3.5 rounded-2xl bg-[#02AAFE]/15 hover:bg-[#02AAFE]/25 title-cyan text-xs font-bold flex items-center gap-1.5"
                  >
                    <ExternalLink className="w-4 h-4" />
                    Ver trajeto no Google Maps
                  </a>
                )}
                <a
                  href={buildWhatsAppUrl(
                    profile.whatsapp,
                    `Olá ${profile.ownerName}, gostaria de falar sobre meu agendamento de ${formatDateBR(apt.date)} às ${apt.startTime}.`
                  )}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="min-h-[40px] px-3.5 rounded-2xl bg-[#22C55E]/15 hover:bg-[#22C55E]/25 subtitle-green text-xs font-bold flex items-center gap-1.5"
                >
                  <MessageCircle className="w-4 h-4" />
                  Falar com {profile.ownerName}
                </a>
              </div>
            </div>
            );
          })}
        </div>
      )}

      <div className="app-surface rounded-3xl p-4 sm:p-5 text-center">
        <a
          href={buildWhatsAppUrl(
            profile.whatsapp,
            `Olá ${profile.ownerName}! Tenho uma dúvida sobre meus agendamentos na ${profile.companyName}.`
          )}
          target="_blank"
          rel="noopener noreferrer"
          className="text-sm subtitle-green hover:underline inline-flex items-center justify-center gap-2 font-bold"
        >
          <MessageCircle className="w-4 h-4 shrink-0" />
          Qualquer dúvida, clique aqui para falar com o profissional
        </a>
      </div>
    </div>
  );
}
