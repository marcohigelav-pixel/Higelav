import React, { useState } from 'react';
import { Plus, Pencil, Trash2, Clock, X, AlertCircle, Loader2 } from 'lucide-react';
import { ServiceItem } from '../types';
import { formatCurrency, formatDuration, generateId, normalizeText } from '../utils/format';
import { formatUserFriendlyError } from '../firebase';

interface AdminServicesViewProps {
  services: ServiceItem[];
  onSaveService: (service: ServiceItem) => void | Promise<void>;
  onDeleteService: (id: string) => void | Promise<void>;
  onClearAllServices?: () => void | Promise<void>;
}

export function AdminServicesView({
  services,
  onSaveService,
  onDeleteService,
  onClearAllServices,
}: AdminServicesViewProps) {
  const [modalOpen, setModalOpen] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);

  const [name, setName] = useState('');
  const [cashPrice, setCashPrice] = useState('');
  const [installmentPrice, setInstallmentPrice] = useState('');
  const [durationMinutes, setDurationMinutes] = useState('45');
  const [description, setDescription] = useState('');
  const [error, setError] = useState('');
  const [saving, setSaving] = useState(false);
  const [deletingId, setDeletingId] = useState<string | null>(null);
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);
  const [confirmClearAll, setConfirmClearAll] = useState(false);
  const [clearingAll, setClearingAll] = useState(false);

  const openNew = () => {
    setEditingId(null);
    setName('');
    setCashPrice('');
    setInstallmentPrice('');
    setDurationMinutes('45');
    setDescription('');
    setError('');
    setModalOpen(true);
  };

  const openEdit = (srv: ServiceItem) => {
    setEditingId(srv.id);
    setName(srv.name);
    setCashPrice(String(srv.cashPrice));
    setInstallmentPrice(String(srv.installmentPrice));
    setDurationMinutes(String(srv.durationMinutes));
    setDescription(srv.description);
    setError('');
    setModalOpen(true);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    const cleanName = name.trim();
    const cash = Number(String(cashPrice).replace(',', '.'));
    const inst = Number(String(installmentPrice).replace(',', '.'));
    const duration = Math.round(Number(durationMinutes));

    if (cleanName.length < 2) {
      setError('Informe o nome do serviço (mínimo 2 caracteres).');
      return;
    }

    // Evitar duplicidade do serviço (mesmo nome)
    const duplicate = services.some(
      (s) => s.id !== editingId && normalizeText(s.name) === normalizeText(cleanName)
    );
    if (duplicate) {
      setError('Já existe um serviço cadastrado com este nome. Escolha outro nome.');
      return;
    }

    if (!Number.isFinite(cash) || cash <= 0 || cash > 100000) {
      setError('Informe um valor à vista válido (maior que zero e até R$ 100.000).');
      return;
    }
    if (!Number.isFinite(inst) || inst <= 0 || inst > 100000) {
      setError('Informe um valor parcelado válido (maior que zero e até R$ 100.000).');
      return;
    }
    if (!Number.isFinite(duration) || duration < 10 || duration > 600) {
      setError('Informe um tempo de serviço válido (entre 10 e 600 minutos).');
      return;
    }
    if (description.trim().length > 600) {
      setError('A descrição pode ter no máximo 600 caracteres.');
      return;
    }

    setSaving(true);
    try {
      await onSaveService({
        id: editingId || generateId('srv'),
        name: cleanName,
        cashPrice: cash,
        installmentPrice: inst,
        durationMinutes: duration,
        description: description.trim() || 'Atendimento personalizado.',
        active: true,
      });
      setModalOpen(false);
    } catch (err) {
      setError(formatUserFriendlyError(err, 'Erro ao salvar serviço. Tente novamente.'));
    } finally {
      setSaving(false);
    }
  };

  const handleConfirmDelete = async (id: string) => {
    setDeletingId(id);
    try {
      await onDeleteService(id);
      setConfirmDeleteId(null);
    } finally {
      setDeletingId(null);
    }
  };

  return (
    <div className="space-y-6 pb-8">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold title-cyan">Serviços</h1>
          <p className="text-sm subtitle-green mt-0.5">
            Adicione, edite ou exclua serviços (sem nomes duplicados)
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2.5">
          {onClearAllServices && services.length > 0 && (
            confirmClearAll ? (
              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  disabled={clearingAll}
                  onClick={async () => {
                    setClearingAll(true);
                    try {
                      await onClearAllServices();
                      setConfirmClearAll(false);
                    } finally {
                      setClearingAll(false);
                    }
                  }}
                  className="min-h-[46px] px-4 rounded-2xl bg-red-500 hover:bg-red-600 text-white font-bold text-xs flex items-center gap-1.5 disabled:opacity-60"
                >
                  {clearingAll && <Loader2 className="w-4 h-4 animate-spin" />}
                  Confirmar limpeza ({services.length})
                </button>
                <button
                  type="button"
                  disabled={clearingAll}
                  onClick={() => setConfirmClearAll(false)}
                  className="min-h-[46px] px-4 rounded-2xl bg-slate-500/15 text-body font-bold text-xs"
                >
                  Cancelar
                </button>
              </div>
            ) : (
              <button
                type="button"
                onClick={() => setConfirmClearAll(true)}
                className="min-h-[46px] px-4 rounded-2xl bg-red-500/10 hover:bg-red-500/20 text-red-400 font-bold text-sm flex items-center justify-center gap-2 whitespace-nowrap"
              >
                <Trash2 className="w-4 h-4" />
                Limpar todos
              </button>
            )
          )}
          <button
            type="button"
            onClick={openNew}
            className="min-h-[46px] px-5 rounded-2xl bg-[#02AAFE] hover:bg-[#0296e0] text-white font-bold text-sm flex items-center justify-center gap-2 whitespace-nowrap"
          >
            <Plus className="w-4 h-4" />
            Novo Serviço
          </button>
        </div>
      </div>

      {services.length === 0 ? (
        <div className="app-surface rounded-3xl p-8 text-center text-subtle">
          Nenhum serviço cadastrado ainda. Clique em "Novo Serviço" para começar.
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {services.map((srv) => (
            <div key={srv.id} className="app-surface rounded-3xl p-5 flex flex-col justify-between gap-4">
              <div className="space-y-2">
                <div className="flex items-start justify-between gap-3">
                  <h2 className="text-lg font-bold text-body">{srv.name}</h2>
                  <span className="text-xs text-quiet flex items-center gap-1 tabular whitespace-nowrap shrink-0">
                    <Clock className="w-3.5 h-3.5" />
                    {formatDuration(srv.durationMinutes)}
                  </span>
                </div>
                <p className="text-sm text-subtle leading-relaxed">{srv.description}</p>
              </div>

              <div className="pt-3 border-t app-border flex flex-wrap items-center justify-between gap-3">
                <div className="tabular space-y-0.5">
                  <div className="text-base font-extrabold title-cyan">
                    {formatCurrency(srv.cashPrice)} <span className="text-xs text-quiet font-semibold">à vista</span>
                  </div>
                  <div className="text-xs subtitle-green font-semibold">
                    Parcelado: {formatCurrency(srv.installmentPrice)}
                  </div>
                </div>

                <div className="flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    onClick={() => openEdit(srv)}
                    className="min-h-[42px] px-3.5 rounded-2xl bg-slate-500/10 hover:bg-slate-500/20 text-body text-xs font-bold flex items-center gap-1.5"
                  >
                    <Pencil className="w-3.5 h-3.5" />
                    Editar
                  </button>
                  {confirmDeleteId === srv.id ? (
                    <>
                      <button
                        type="button"
                        disabled={deletingId === srv.id}
                        onClick={() => handleConfirmDelete(srv.id)}
                        className="min-h-[42px] px-3.5 rounded-2xl bg-red-500 hover:bg-red-600 text-white text-xs font-bold flex items-center gap-1.5 disabled:opacity-60"
                      >
                        {deletingId === srv.id && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                        Confirmar
                      </button>
                      <button
                        type="button"
                        onClick={() => setConfirmDeleteId(null)}
                        className="min-h-[42px] px-3 rounded-2xl bg-slate-500/15 text-body text-xs font-bold"
                      >
                        Não
                      </button>
                    </>
                  ) : (
                    <button
                      type="button"
                      onClick={() => setConfirmDeleteId(srv.id)}
                      className="min-h-[42px] px-3.5 rounded-2xl bg-red-500/10 hover:bg-red-500/20 text-red-400 text-xs font-bold flex items-center gap-1.5"
                      aria-label={`Excluir ${srv.name}`}
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                      Excluir
                    </button>
                  )}
                </div>
              </div>
            </div>
          ))}
        </div>
      )}

      {/* Modal Add / Edit Service */}
      {modalOpen && (
        <div className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/75 backdrop-blur-sm p-0 sm:p-4">
          <form
            onSubmit={handleSubmit}
            noValidate
            className="app-surface w-full sm:max-w-lg rounded-t-3xl sm:rounded-3xl p-5 sm:p-6 space-y-4 max-h-[92vh] overflow-y-auto shadow-2xl"
          >
            <div className="flex items-start justify-between gap-4">
              <h2 className="text-xl font-bold title-cyan">
                {editingId ? 'Editar Serviço' : 'Novo Serviço'}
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
              <label className="block text-xs font-bold subtitle-green mb-1">Nome do serviço</label>
              <input
                type="text"
                required
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="Ex.: Atendimento Completo"
                className="w-full min-h-[46px] px-4 rounded-2xl bg-slate-500/10 border app-border text-sm text-body focus:outline-none focus:ring-2 focus:ring-[#02AAFE]"
              />
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <div>
                <label className="block text-xs font-bold subtitle-green mb-1">Valor à vista (R$)</label>
                <input
                  type="number"
                  step="0.01"
                  min="1"
                  required
                  value={cashPrice}
                  onChange={(e) => setCashPrice(e.target.value)}
                  placeholder="120.00"
                  className="w-full min-h-[46px] px-3.5 rounded-2xl bg-slate-500/10 border app-border text-sm text-body tabular focus:outline-none focus:ring-2 focus:ring-[#02AAFE]"
                />
              </div>
              <div>
                <label className="block text-xs font-bold subtitle-green mb-1">Valor parcelado (R$)</label>
                <input
                  type="number"
                  step="0.01"
                  min="1"
                  required
                  value={installmentPrice}
                  onChange={(e) => setInstallmentPrice(e.target.value)}
                  placeholder="135.00"
                  className="w-full min-h-[46px] px-3.5 rounded-2xl bg-slate-500/10 border app-border text-sm text-body tabular focus:outline-none focus:ring-2 focus:ring-[#02AAFE]"
                />
              </div>
              <div>
                <label className="block text-xs font-bold subtitle-green mb-1">Tempo (min)</label>
                <input
                  type="number"
                  min="10"
                  max="600"
                  step="1"
                  required
                  value={durationMinutes}
                  onChange={(e) => setDurationMinutes(e.target.value)}
                  placeholder="45"
                  className="w-full min-h-[46px] px-3.5 rounded-2xl bg-slate-500/10 border app-border text-sm text-body tabular focus:outline-none focus:ring-2 focus:ring-[#02AAFE]"
                />
              </div>
            </div>

            <div>
              <label className="block text-xs font-bold subtitle-green mb-1">
                Breve explicação sobre o serviço
              </label>
              <textarea
                rows={3}
                value={description}
                onChange={(e) => setDescription(e.target.value)}
                placeholder="Descreva o que está incluso neste serviço."
                className="w-full p-3.5 rounded-2xl bg-slate-500/10 border app-border text-sm text-body focus:outline-none focus:ring-2 focus:ring-[#02AAFE]"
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
                {saving ? 'Salvando...' : 'Salvar Serviço'}
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}
