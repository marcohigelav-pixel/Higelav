import React, { useMemo, useState } from 'react';
import {
  Search,
  Plus,
  MessageCircle,
  Trophy,
  ChevronDown,
  ChevronUp,
  Pencil,
  X,
  AlertCircle,
  MapPin,
  Cake,
  CalendarPlus,
  Loader2,
} from 'lucide-react';
import { AppointmentRecord, ClientRecord, RankingPeriod } from '../types';
import {
  buildWhatsAppUrl,
  formatCurrency,
  formatDateBR,
  formatPhoneDisplay,
  generateId,
  getTodayISO,
  normalizePhone,
  normalizeText,
  parseISODate,
} from '../utils/format';
import { formatUserFriendlyError } from '../firebase';
import { AddressAutocompleteInput } from './AddressAutocompleteInput';

interface AdminClientsViewProps {
  clients: ClientRecord[];
  appointments: AppointmentRecord[];
  onSaveClient: (client: ClientRecord) => void | Promise<void>;
  onScheduleClient?: (clientId: string) => void;
}

export function AdminClientsView({
  clients,
  appointments,
  onSaveClient,
  onScheduleClient,
}: AdminClientsViewProps) {
  const [view, setView] = useState<'lista' | 'ranking'>('lista');
  const [search, setSearch] = useState('');
  const [rankingPeriod, setRankingPeriod] = useState<RankingPeriod>('mensal');
  const [expandedClientId, setExpandedClientId] = useState<string | null>(null);

  const [modalOpen, setModalOpen] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [name, setName] = useState('');
  const [birthDate, setBirthDate] = useState('');
  const [phone, setPhone] = useState('');
  const [address, setAddress] = useState('');
  const [placeId, setPlaceId] = useState<string | undefined>(undefined);
  const [error, setError] = useState('');
  const [saving, setSaving] = useState(false);

  const filteredClients = useMemo(() => {
    const q = normalizeText(search);
    return clients
      .filter(
        (c) =>
          !q ||
          normalizeText(c.name).includes(q) ||
          normalizePhone(c.phone).includes(normalizePhone(q))
      )
      .sort((a, b) => a.name.localeCompare(b.name, 'pt-BR'));
  }, [clients, search]);

  const rankingRows = useMemo(() => {
    const today = parseISODate(getTodayISO());
    const curYear = today.getFullYear();
    const curMonth = today.getMonth();

    const filteredApts = appointments.filter((a) => {
      if (a.status === 'cancelado') return false;
      const d = parseISODate(a.date);
      if (rankingPeriod === 'mensal') {
        return d.getFullYear() === curYear && d.getMonth() === curMonth;
      }
      if (rankingPeriod === 'anual') {
        return d.getFullYear() === curYear;
      }
      return true;
    });

    const map = new Map<
      string,
      { clientId: string; name: string; phone: string; visits: number; total: number; paid: number }
    >();

    for (const apt of filteredApts) {
      const existing = map.get(apt.clientId) || {
        clientId: apt.clientId,
        name: apt.clientName,
        phone: apt.clientPhone,
        visits: 0,
        total: 0,
        paid: 0,
      };
      existing.visits += 1;
      existing.total += apt.totalAmount;
      if (apt.paymentStatus === 'pago') existing.paid += apt.totalAmount;
      map.set(apt.clientId, existing);
    }

    return Array.from(map.values()).sort((a, b) => b.total - a.total);
  }, [appointments, rankingPeriod]);

  const openNew = () => {
    setEditingId(null);
    setName('');
    setBirthDate('');
    setPhone('');
    setAddress('');
    setPlaceId(undefined);
    setError('');
    setModalOpen(true);
  };

  const openEdit = (c: ClientRecord) => {
    setEditingId(c.id);
    setName(c.name);
    setBirthDate(c.birthDate);
    setPhone(formatPhoneDisplay(c.phone));
    setAddress(c.address);
    setPlaceId(c.placeId);
    setError('');
    setModalOpen(true);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    const digits = normalizePhone(phone);

    if (name.trim().length < 2) {
      setError('Informe o nome completo do cliente.');
      return;
    }
    if (digits.length < 10 || digits.length > 15) {
      setError('Informe um telefone/WhatsApp válido com DDD (10 a 15 dígitos).');
      return;
    }

    // Evitar duplicidade de cliente pelo telefone
    const duplicate = clients.some(
      (c) => c.id !== editingId && normalizePhone(c.phone) === digits
    );
    if (duplicate) {
      setError('Este telefone já está cadastrado para outro cliente.');
      return;
    }

    const existing = clients.find((c) => c.id === editingId);
    setSaving(true);
    try {
      await onSaveClient({
        id: editingId || generateId('cli'),
        name: name.trim(),
        birthDate: birthDate || '',
        phone: digits,
        address: address.trim(),
        placeId,
        createdAt: existing?.createdAt || new Date().toISOString(),
      });
      setModalOpen(false);
    } catch (err) {
      setError(formatUserFriendlyError(err, 'Erro ao salvar cliente. Tente novamente.'));
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="space-y-6 pb-8">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold title-cyan">Clientes e Ranking</h1>
          <p className="text-sm subtitle-green mt-0.5">
            {clients.length} cliente(s) cadastrado(s) · histórico e contato direto
          </p>
        </div>

        <button
          type="button"
          onClick={openNew}
          className="min-h-[46px] px-5 rounded-2xl bg-[#02AAFE] hover:bg-[#0296e0] text-white font-bold text-sm flex items-center justify-center gap-2 whitespace-nowrap"
        >
          <Plus className="w-4 h-4" />
          Novo Cliente
        </button>
      </div>

      {/* Mode toggle: Lista / Ranking */}
      <div className="grid grid-cols-2 gap-1 p-1 rounded-2xl bg-slate-500/10 sm:max-w-xs">
        <button
          type="button"
          onClick={() => setView('lista')}
          className={`min-h-[42px] rounded-xl text-sm font-bold transition-colors ${
            view === 'lista' ? 'bg-[#02AAFE] text-white' : 'text-subtle hover:text-body'
          }`}
        >
          Clientes
        </button>
        <button
          type="button"
          onClick={() => setView('ranking')}
          className={`min-h-[42px] rounded-xl text-sm font-bold flex items-center justify-center gap-1.5 transition-colors ${
            view === 'ranking' ? 'bg-[#02AAFE] text-white' : 'text-subtle hover:text-body'
          }`}
        >
          <Trophy className="w-4 h-4" />
          Ranking
        </button>
      </div>

      {view === 'lista' ? (
        <div className="space-y-4">
          <div className="relative">
            <Search className="w-4 h-4 text-quiet absolute left-4 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Filtrar cliente pelo nome ou telefone..."
              className="w-full min-h-[48px] pl-11 pr-4 rounded-2xl app-surface text-sm text-body placeholder:text-slate-500 focus:outline-none focus:ring-2 focus:ring-[#02AAFE]"
            />
          </div>

          {filteredClients.length === 0 ? (
            <div className="app-surface rounded-3xl p-8 text-center text-subtle">
              Nenhum cliente encontrado para o filtro informado.
            </div>
          ) : (
            <div className="space-y-3">
              {filteredClients.map((client) => {
                const history = appointments
                  .filter((a) => a.clientId === client.id)
                  .sort((a, b) => `${b.date} ${b.startTime}`.localeCompare(`${a.date} ${a.startTime}`));
                const totalGenerated = history
                  .filter((a) => a.status !== 'cancelado')
                  .reduce((sum, a) => sum + a.totalAmount, 0);
                const expanded = expandedClientId === client.id;

                return (
                  <div key={client.id} className="app-surface rounded-3xl p-4 sm:p-5 space-y-3">
                    <div className="flex flex-wrap items-start justify-between gap-3">
                      <div className="space-y-1 min-w-0 flex-1">
                        <h2 className="text-lg font-bold text-body truncate">{client.name}</h2>
                        <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-subtle tabular">
                          <span>{formatPhoneDisplay(client.phone)}</span>
                          {client.birthDate && (
                            <span className="flex items-center gap-1">
                              <Cake className="w-3.5 h-3.5" />
                              {formatDateBR(client.birthDate)}
                            </span>
                          )}
                        </div>
                        {client.address && (
                          <p className="text-xs text-quiet flex items-start gap-1">
                            <MapPin className="w-3.5 h-3.5 shrink-0 mt-0.5" />
                            <span>{client.address}</span>
                          </p>
                        )}
                      </div>

                      <div className="text-right tabular shrink-0">
                        <div className="text-base font-extrabold title-cyan">
                          {formatCurrency(totalGenerated)}
                        </div>
                        <div className="text-xs text-quiet">
                          {history.filter((a) => a.status !== 'cancelado').length} serviço(s)
                        </div>
                      </div>
                    </div>

                    <div className="flex flex-wrap items-center gap-2 pt-2 border-t app-border">
                      {onScheduleClient && (
                        <button
                          type="button"
                          onClick={() => onScheduleClient(client.id)}
                          className="min-h-[42px] px-3.5 rounded-2xl bg-[#02AAFE] hover:bg-[#0296e0] text-white text-xs font-bold flex items-center gap-1.5"
                        >
                          <CalendarPlus className="w-4 h-4" />
                          Agendar
                        </button>
                      )}
                      <a
                        href={buildWhatsAppUrl(
                          client.phone,
                          `Olá ${client.name}, tudo bem? Passando para falar com você sobre seus atendimentos.`
                        )}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="min-h-[42px] px-3.5 rounded-2xl bg-[#22C55E]/15 hover:bg-[#22C55E]/25 subtitle-green text-xs font-bold flex items-center gap-1.5"
                      >
                        <MessageCircle className="w-4 h-4" />
                        WhatsApp
                      </a>
                      <button
                        type="button"
                        onClick={() => openEdit(client)}
                        className="min-h-[42px] px-3.5 rounded-2xl bg-slate-500/10 hover:bg-slate-500/20 text-body text-xs font-bold flex items-center gap-1.5"
                      >
                        <Pencil className="w-3.5 h-3.5" />
                        Editar
                      </button>
                      <button
                        type="button"
                        onClick={() => setExpandedClientId(expanded ? null : client.id)}
                        className="min-h-[42px] px-3.5 rounded-2xl bg-slate-500/10 hover:bg-slate-500/20 title-cyan text-xs font-bold flex items-center gap-1 ml-auto"
                      >
                        Histórico
                        {expanded ? <ChevronUp className="w-4 h-4" /> : <ChevronDown className="w-4 h-4" />}
                      </button>
                    </div>

                    {expanded && (
                      <div className="pt-3 border-t app-border space-y-2">
                        {history.length === 0 ? (
                          <p className="text-xs text-quiet">Nenhum serviço registrado ainda.</p>
                        ) : (
                          history.map((apt) => (
                            <div
                              key={apt.id}
                              className="p-3 rounded-2xl bg-slate-500/10 flex flex-wrap items-center justify-between gap-2 text-xs"
                            >
                              <div className="min-w-0">
                                <div className="font-bold text-body tabular">
                                  {formatDateBR(apt.date)} · {apt.startTime}–{apt.endTime}
                                </div>
                                <div className="text-subtle">
                                  {apt.services.map((s) => s.name).join(' + ')}
                                </div>
                              </div>
                              <div className="text-right tabular shrink-0">
                                <div className="font-bold title-cyan">{formatCurrency(apt.totalAmount)}</div>
                                <div
                                  className={
                                    apt.status === 'cancelado'
                                      ? 'text-red-400'
                                      : apt.paymentStatus === 'pago'
                                      ? 'subtitle-green'
                                      : 'text-amber-400'
                                  }
                                >
                                  {apt.status === 'cancelado'
                                    ? 'Cancelado'
                                    : apt.paymentStatus === 'pago'
                                    ? 'Pago'
                                    : apt.status === 'aguardando_sinal'
                                    ? 'Aguardando sinal'
                                    : 'A receber'}
                                </div>
                              </div>
                            </div>
                          ))
                        )}
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          )}
        </div>
      ) : (
        /* RANKING */
        <div className="space-y-4">
          <div className="grid grid-cols-3 gap-1 p-1 rounded-2xl bg-slate-500/10 sm:max-w-md">
            {([
              ['mensal', 'Mensal'],
              ['anual', 'Anual'],
              ['geral', 'Geral'],
            ] as [RankingPeriod, string][]).map(([val, label]) => (
              <button
                key={val}
                type="button"
                onClick={() => setRankingPeriod(val)}
                className={`min-h-[42px] rounded-xl text-sm font-bold transition-colors ${
                  rankingPeriod === val ? 'bg-[#02AAFE] text-white' : 'text-subtle hover:text-body'
                }`}
              >
                {label}
              </button>
            ))}
          </div>

          {rankingRows.length === 0 ? (
            <div className="app-surface rounded-3xl p-8 text-center text-subtle">
              Nenhum atendimento registrado neste período para compor o ranking.
            </div>
          ) : (
            <div className="space-y-3">
              {rankingRows.map((row, index) => (
                <div
                  key={row.clientId}
                  className="app-surface rounded-3xl p-4 sm:p-5 flex items-center justify-between gap-4"
                >
                  <div className="flex items-center gap-4 min-w-0">
                    <div
                      className={`w-11 h-11 rounded-2xl flex items-center justify-center font-extrabold text-base shrink-0 tabular ${
                        index === 0
                          ? 'bg-[#02AAFE] text-white'
                          : index === 1
                          ? 'bg-[#7CE89E]/25 subtitle-green'
                          : 'bg-slate-500/15 text-body'
                      }`}
                    >
                      {index + 1}º
                    </div>
                    <div className="min-w-0">
                      <h3 className="text-base font-bold text-body truncate">{row.name}</h3>
                      <p className="text-xs text-subtle tabular">
                        {row.visits} atendimento(s) · Pago: {formatCurrency(row.paid)}
                      </p>
                    </div>
                  </div>

                  <div className="text-right shrink-0 tabular">
                    <div className="text-lg font-extrabold title-cyan">
                      {formatCurrency(row.total)}
                    </div>
                    <a
                      href={buildWhatsAppUrl(row.phone, `Olá ${row.name}!`)}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="text-xs font-bold subtitle-green hover:underline"
                    >
                      WhatsApp
                    </a>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {/* Add / Edit Client Modal */}
      {modalOpen && (
        <div className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/75 backdrop-blur-sm p-0 sm:p-4">
          <form
            onSubmit={handleSubmit}
            noValidate
            className="app-surface w-full sm:max-w-lg rounded-t-3xl sm:rounded-3xl p-5 sm:p-6 space-y-4 max-h-[92vh] overflow-y-auto shadow-2xl"
          >
            <div className="flex items-start justify-between gap-4">
              <h2 className="text-xl font-bold title-cyan">
                {editingId ? 'Editar Cliente' : 'Cadastrar Cliente'}
              </h2>
              <button
                type="button"
                onClick={() => setModalOpen(false)}
                className="min-w-[44px] min-h-[44px] rounded-2xl flex items-center justify-center hover:bg-slate-500/15 text-subtle"
                aria-label="Fechar"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {error && (
              <div className="flex items-start gap-2 p-3 rounded-2xl bg-red-500/15 border border-red-500/30 text-sm text-red-400">
                <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
                <span>{error}</span>
              </div>
            )}

            <div>
              <label className="block text-xs font-bold subtitle-green mb-1">Nome completo</label>
              <input
                type="text"
                required
                value={name}
                onChange={(e) => setName(e.target.value)}
                className="w-full min-h-[46px] px-4 rounded-2xl bg-slate-500/10 border app-border text-sm text-body focus:outline-none focus:ring-2 focus:ring-[#02AAFE]"
              />
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-bold subtitle-green mb-1">
                  Data de nascimento
                </label>
                <input
                  type="date"
                  value={birthDate}
                  onChange={(e) => setBirthDate(e.target.value)}
                  className="w-full min-h-[46px] px-4 rounded-2xl bg-slate-500/10 border app-border text-sm text-body focus:outline-none focus:ring-2 focus:ring-[#02AAFE]"
                />
              </div>
              <div>
                <label className="block text-xs font-bold subtitle-green mb-1">
                  Telefone / WhatsApp
                </label>
                <input
                  type="tel"
                  required
                  value={phone}
                  onChange={(e) => setPhone(e.target.value)}
                  placeholder="11999999999"
                  className="w-full min-h-[46px] px-4 rounded-2xl bg-slate-500/10 border app-border text-sm text-body focus:outline-none focus:ring-2 focus:ring-[#02AAFE]"
                />
              </div>
            </div>

            <div>
              <label className="block text-xs font-bold subtitle-green mb-1">Endereço</label>
              <AddressAutocompleteInput
                value={address}
                onChange={(val) => {
                  setAddress(val);
                  setPlaceId(undefined);
                }}
                onPlacePicked={(data) => {
                  setAddress(data.formattedAddress);
                  setPlaceId(data.placeId);
                }}
                placeholder="Rua, número, bairro, cidade"
              />
            </div>

            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setModalOpen(false)}
                className="min-h-[46px] px-5 rounded-2xl bg-slate-500/10 text-body font-bold text-sm"
              >
                Cancelar
              </button>
              <button
                type="submit"
                disabled={saving}
                className="min-h-[46px] px-6 rounded-2xl bg-[#02AAFE] hover:bg-[#0296e0] text-white font-bold text-sm flex items-center gap-2 disabled:opacity-60"
              >
                {saving && <Loader2 className="w-4 h-4 animate-spin" />}
                {saving ? 'Salvando...' : 'Salvar Cliente'}
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}
