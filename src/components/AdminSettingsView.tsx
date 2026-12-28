import React, { useEffect, useRef, useState } from 'react';
import {
  Sun,
  Moon,
  Plus,
  Trash2,
  Pin,
  Save,
  Upload,
  Check,
  ChevronDown,
  ChevronUp,
  Palette,
  Building2,
  Megaphone,
  Clock,
  CreditCard,
  ShieldCheck,
  Loader2,
  AlertCircle,
  QrCode,
} from 'lucide-react';
import {
  AdminAccount,
  BulletinPost,
  CompanyProfile,
  PaymentCategory,
  PaymentMethod,
  PixKeyType,
  ThemeMode,
  WorkSchedule,
} from '../types';
import {
  formatCurrency,
  formatWeekdayShort,
  generateId,
  getTodayISO,
  normalizePhone,
} from '../utils/format';
import { calculateDepositAmount } from '../utils/pix';
import { ADMIN_EMAILS, formatUserFriendlyError } from '../firebase';
import { AvatarImg } from './AvatarImg';
import { AddressAutocompleteInput } from './AddressAutocompleteInput';

interface AdminSettingsViewProps {
  theme: ThemeMode;
  onChangeTheme: (mode: ThemeMode) => void | Promise<void>;
  profile: CompanyProfile;
  onSaveProfile: (profile: CompanyProfile) => void | Promise<void>;
  admin: AdminAccount | null;
  onSaveAdmin: (admin: AdminAccount) => void | Promise<void>;
  bulletins: BulletinPost[];
  onAddBulletin: (post: BulletinPost) => void | Promise<void>;
  onDeleteBulletin: (id: string) => void | Promise<void>;
  schedule: WorkSchedule;
  onSaveSchedule: (schedule: WorkSchedule) => void | Promise<void>;
  paymentMethods: PaymentMethod[];
  onAddPaymentMethod: (method: PaymentMethod) => void | Promise<void>;
  onDeletePaymentMethod: (id: string) => void | Promise<void>;
}

type SettingsTopic = 'tema' | 'perfil' | 'mural' | 'agenda' | 'pagamentos' | 'sinal' | 'admin';

export function AdminSettingsView({
  theme,
  onChangeTheme,
  profile,
  onSaveProfile,
  admin,
  onSaveAdmin,
  bulletins,
  onAddBulletin,
  onDeleteBulletin,
  schedule,
  onSaveSchedule,
  paymentMethods,
  onAddPaymentMethod,
  onDeletePaymentMethod,
}: AdminSettingsViewProps) {
  const [openTopic, setOpenTopic] = useState<SettingsTopic | null>('tema');
  const [feedback, setFeedback] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);
  const [busyKey, setBusyKey] = useState<string | null>(null);
  const [savedKey, setSavedKey] = useState<string | null>(null);

  // Local drafts synced with loaded Firestore props
  const [draftProfile, setDraftProfile] = useState<CompanyProfile>(profile);
  const [draftSchedule, setDraftSchedule] = useState<WorkSchedule>(schedule);

  const [newPostTitle, setNewPostTitle] = useState('');
  const [newPostMessage, setNewPostMessage] = useState('');
  const [newPostPinned, setNewPostPinned] = useState(false);

  const [newPmName, setNewPmName] = useState('');
  const [newPmCategory, setNewPmCategory] = useState<PaymentCategory>('avista');
  const [newPmMaxInst, setNewPmMaxInst] = useState('6');

  const [admName, setAdmName] = useState(admin?.fullName || '');
  const [admEmail, setAdmEmail] = useState(admin?.email || 'marcohigelav@gmail.com');
  const [admPhone, setAdmPhone] = useState(admin?.phone || '');
  const [admInsta, setAdmInsta] = useState(admin?.instagram || '');

  useEffect(() => {
    setDraftProfile(profile);
  }, [profile]);

  useEffect(() => {
    setDraftSchedule(schedule);
  }, [schedule]);

  useEffect(() => {
    if (!admin) return;
    setAdmName(admin.fullName || '');
    setAdmEmail(admin.email || 'marcohigelav@gmail.com');
    setAdmPhone(admin.phone || '');
    setAdmInsta(admin.instagram || '');
  }, [admin]);

  const toastTimerRef = useRef<number | null>(null);
  const savedTimerRef = useRef<number | null>(null);

  useEffect(() => {
    return () => {
      if (toastTimerRef.current) window.clearTimeout(toastTimerRef.current);
      if (savedTimerRef.current) window.clearTimeout(savedTimerRef.current);
    };
  }, []);

  const showToast = (text: string, type: 'ok' | 'err' = 'ok') => {
    setFeedback({ type, text });
    if (toastTimerRef.current) window.clearTimeout(toastTimerRef.current);
    toastTimerRef.current = window.setTimeout(() => {
      setFeedback((curr) => (curr?.text === text ? null : curr));
    }, type === 'err' ? 5000 : 3200);
  };

  const markSaved = (key: string) => {
    setSavedKey(key);
    if (savedTimerRef.current) window.clearTimeout(savedTimerRef.current);
    savedTimerRef.current = window.setTimeout(() => {
      setSavedKey((curr) => (curr === key ? null : curr));
    }, 2500);
  };

  const toggleTopic = (topic: SettingsTopic) => {
    setOpenTopic((prev) => (prev === topic ? null : topic));
    setFeedback(null);
  };

  const handleImageUpload = (
    e: React.ChangeEvent<HTMLInputElement>,
    field: 'logoUrl' | 'ownerPhotoUrl' | 'bannerUrl'
  ) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result !== 'string') return;
      const img = new Image();
      img.onload = () => {
        const maxLength =
          field === 'logoUrl' ? 65000 : field === 'ownerPhotoUrl' ? 85000 : 140000;
        let maxSide = field === 'bannerUrl' ? 900 : field === 'ownerPhotoUrl' ? 400 : 320;
        let quality = field === 'bannerUrl' ? 0.68 : 0.75;
        let compressed = '';

        for (let attempt = 0; attempt < 6; attempt++) {
          const scale = Math.min(1, maxSide / Math.max(img.width, img.height));
          const canvas = document.createElement('canvas');
          canvas.width = Math.max(1, Math.round(img.width * scale));
          canvas.height = Math.max(1, Math.round(img.height * scale));
          const ctx = canvas.getContext('2d');
          if (!ctx) return;
          ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
          compressed = canvas.toDataURL('image/jpeg', quality);
          if (compressed.length <= maxLength) break;
          quality = Math.max(0.35, quality - 0.12);
          maxSide = Math.round(maxSide * 0.78);
        }

        if (compressed.length > 290000) {
          showToast('A imagem ficou muito pesada. Escolha outra foto menor.', 'err');
          return;
        }
        setDraftProfile((prev) => ({ ...prev, [field]: compressed }));
        showToast('Imagem carregada! Clique em "Salvar Perfil" para confirmar.');
      };
      img.onerror = () => {
        showToast('Não foi possível ler essa imagem. Tente um arquivo JPG ou PNG.', 'err');
      };
      img.src = reader.result;
    };
    reader.readAsDataURL(file);
  };

  const toggleWorkDay = (dayIndex: number) => {
    setDraftSchedule((prev) => ({
      ...prev,
      workDays: prev.workDays.includes(dayIndex)
        ? prev.workDays.filter((d) => d !== dayIndex)
        : [...prev.workDays, dayIndex].sort(),
    }));
  };

  const handleThemeSelect = async (mode: ThemeMode) => {
    setBusyKey(`tema_${mode}`);
    try {
      await onChangeTheme(mode);
      showToast(mode === 'dark' ? 'Tema Padrão 1 (Preto) ativado e salvo!' : 'Tema Padrão 2 (Branco) ativado e salvo!');
    } catch (err) {
      showToast(formatUserFriendlyError(err, 'Erro ao salvar o tema.'), 'err');
    } finally {
      setBusyKey(null);
    }
  };

  const handleSaveProfileClick = async () => {
    if (!draftProfile.companyName.trim()) {
      showToast('Informe o nome da empresa.', 'err');
      return;
    }
    if (!draftProfile.ownerName.trim()) {
      showToast('Informe o nome do proprietário.', 'err');
      return;
    }
    if (draftProfile.whatsapp.trim().length < 8) {
      showToast('Informe um WhatsApp válido com pelo menos 8 dígitos.', 'err');
      return;
    }
    setBusyKey('perfil');
    try {
      await onSaveProfile({
        ...draftProfile,
        companyName: draftProfile.companyName.trim(),
        ownerName: draftProfile.ownerName.trim(),
        whatsapp: draftProfile.whatsapp.trim(),
        instagram: draftProfile.instagram.trim(),
        address: draftProfile.address.trim(),
        story: draftProfile.story.trim(),
      });
      markSaved('perfil');
      showToast('Perfil e imagens salvos com sucesso!');
    } catch (err) {
      showToast(formatUserFriendlyError(err, 'Erro ao salvar perfil.'), 'err');
    } finally {
      setBusyKey(null);
    }
  };

  const handleSaveScheduleClick = async () => {
    if (draftSchedule.endTime <= draftSchedule.startTime) {
      showToast('O fim do expediente precisa ser depois do início.', 'err');
      return;
    }
    if (draftSchedule.workDays.length === 0) {
      showToast('Selecione pelo menos 1 dia de trabalho.', 'err');
      return;
    }
    setBusyKey('agenda');
    try {
      await onSaveSchedule(draftSchedule);
      markSaved('agenda');
      showToast('Expediente salvo! Os horários disponíveis já foram atualizados.');
    } catch (err) {
      showToast(formatUserFriendlyError(err, 'Erro ao salvar expediente.'), 'err');
    } finally {
      setBusyKey(null);
    }
  };

  const handleAddBulletin = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newPostTitle.trim() || !newPostMessage.trim()) {
      showToast('Preencha o título e a mensagem do aviso.', 'err');
      return;
    }
    const post: BulletinPost = {
      id: generateId('bul'),
      title: newPostTitle.trim(),
      message: newPostMessage.trim(),
      date: getTodayISO(),
      pinned: newPostPinned,
    };
    setBusyKey('mural');
    try {
      await onAddBulletin(post);
      setNewPostTitle('');
      setNewPostMessage('');
      setNewPostPinned(false);
      markSaved('mural');
      showToast('Aviso publicado no mural!');
    } catch (err) {
      showToast(formatUserFriendlyError(err, 'Erro ao publicar aviso.'), 'err');
    } finally {
      setBusyKey(null);
    }
  };

  const handleRemoveBulletin = async (id: string) => {
    setBusyKey(`del_bul_${id}`);
    try {
      await onDeleteBulletin(id);
      showToast('Aviso removido.');
    } catch (err) {
      showToast(formatUserFriendlyError(err, 'Erro ao remover aviso.'), 'err');
    } finally {
      setBusyKey(null);
    }
  };

  const handleAddPaymentMethod = async (e: React.FormEvent) => {
    e.preventDefault();
    const cleanName = newPmName.trim();
    if (cleanName.length < 2) {
      showToast('Informe o nome da forma de pagamento (mínimo 2 caracteres).', 'err');
      return;
    }
    const maxInst = Math.max(2, Math.min(24, Math.round(Number(newPmMaxInst) || 6)));
    const method: PaymentMethod = {
      id: generateId('pm'),
      name: cleanName,
      category: newPmCategory,
      maxInstallments: newPmCategory === 'parcelado' ? maxInst : undefined,
    };
    setBusyKey('pagamentos');
    try {
      await onAddPaymentMethod(method);
      setNewPmName('');
      markSaved('pagamentos');
      showToast('Forma de pagamento adicionada!');
    } catch (err) {
      showToast(formatUserFriendlyError(err, 'Erro ao adicionar forma de pagamento.'), 'err');
    } finally {
      setBusyKey(null);
    }
  };

  const handleRemovePaymentMethod = async (pm: PaymentMethod, cat: PaymentCategory) => {
    if (paymentMethods.filter((x) => x.category === cat).length <= 1) {
      showToast('Mantenha pelo menos 1 forma de pagamento nesta categoria.', 'err');
      return;
    }
    setBusyKey(`del_pm_${pm.id}`);
    try {
      await onDeletePaymentMethod(pm.id);
      showToast('Forma de pagamento removida.');
    } catch (err) {
      showToast(formatUserFriendlyError(err, 'Erro ao remover forma de pagamento.'), 'err');
    } finally {
      setBusyKey(null);
    }
  };

  const handleSaveAdminForm = async (e: React.FormEvent) => {
    e.preventDefault();
    const cleanName = admName.trim();
    const digits = normalizePhone(admPhone);
    if (cleanName.length < 2) {
      showToast('Informe o nome completo (mínimo 2 caracteres).', 'err');
      return;
    }
    if (digits.length < 8 || digits.length > 20) {
      showToast('Informe um telefone/WhatsApp válido com DDD (8 a 15 dígitos).', 'err');
      return;
    }
    setBusyKey('admin');
    try {
      await onSaveAdmin({
        id: admin?.id || 'admin_1',
        fullName: cleanName,
        email: admEmail,
        password: '',
        phone: digits,
        instagram: admInsta.trim(),
        createdAt: admin?.createdAt || new Date().toISOString(),
      });
      markSaved('admin');
      showToast('Dados do administrador atualizados!');
    } catch (err) {
      showToast(formatUserFriendlyError(err, 'Erro ao salvar dados do administrador.'), 'err');
    } finally {
      setBusyKey(null);
    }
  };

  const topics: {
    id: SettingsTopic;
    title: string;
    subtitle: string;
    icon: React.ComponentType<{ className?: string }>;
  }[] = [
    {
      id: 'tema',
      title: '1. Cores e Tema',
      subtitle: theme === 'dark' ? 'Atual: Padrão 1 (Preto)' : 'Atual: Padrão 2 (Branco)',
      icon: Palette,
    },
    {
      id: 'perfil',
      title: '2. Empresa, Logo e Capa da Tela Inicial',
      subtitle: 'Nome, história, foto do proprietário, logo e imagem de fundo',
      icon: Building2,
    },
    {
      id: 'mural',
      title: '3. Mural de Informações',
      subtitle: `${bulletins.length} aviso(s) publicado(s)`,
      icon: Megaphone,
    },
    {
      id: 'agenda',
      title: '4. Dias de Trabalho e Expediente',
      subtitle: `${draftSchedule.startTime} às ${draftSchedule.endTime}`,
      icon: Clock,
    },
    {
      id: 'pagamentos',
      title: '5. Formas de Pagamento',
      subtitle: `${paymentMethods.length} opção(ões) configurada(s)`,
      icon: CreditCard,
    },
    {
      id: 'sinal',
      title: '6. Sinal Antecipado (Pix)',
      subtitle: draftProfile.depositEnabled
        ? `Ativo: ${draftProfile.depositPercent ?? 10}% via Pix (${draftProfile.pixKey ? 'Chave definida' : 'Configure a chave'})`
        : 'Desativado — agendamentos confirmam direto',
      icon: QrCode,
    },
    {
      id: 'admin',
      title: '7. Contas de Administrador Autorizadas',
      subtitle: `${ADMIN_EMAILS.length} e-mails com acesso admin`,
      icon: ShieldCheck,
    },
  ];

  return (
    <div className="space-y-5 pb-8 max-w-3xl">
      <div>
        <h1 className="text-2xl font-bold title-cyan">Ajustes do Sistema</h1>
        <p className="text-sm subtitle-green mt-0.5">
          Toque em um tópico abaixo para abrir e editar
        </p>
      </div>

      {feedback && (
        <div
          className={`px-4 py-3 rounded-2xl border text-sm font-bold flex items-center gap-2 ${
            feedback.type === 'err'
              ? 'bg-red-500/15 border-red-500/40 text-red-400'
              : 'bg-[#22C55E]/20 border-[#22C55E]/30 subtitle-green'
          }`}
        >
          {feedback.type === 'err' ? (
            <AlertCircle className="w-4 h-4 shrink-0" />
          ) : (
            <Check className="w-4 h-4 shrink-0" />
          )}
          <span>{feedback.text}</span>
        </div>
      )}

      {/* Vertical top-to-bottom topics (no horizontal scroll!) */}
      <div className="space-y-3">
        {topics.map((topic) => {
          const Icon = topic.icon;
          const isOpen = openTopic === topic.id;

          return (
            <div key={topic.id} className="app-surface rounded-3xl overflow-hidden">
              <button
                type="button"
                onClick={() => toggleTopic(topic.id)}
                className="w-full p-4 sm:p-5 flex items-center justify-between gap-3 text-left hover:bg-slate-500/10 transition-colors"
              >
                <div className="flex items-center gap-3.5 min-w-0">
                  <div
                    className={`w-11 h-11 rounded-2xl flex items-center justify-center shrink-0 transition-colors ${
                      isOpen ? 'bg-[#02AAFE] text-white' : 'bg-slate-500/15 text-body'
                    }`}
                  >
                    <Icon className="w-5 h-5" />
                  </div>
                  <div className="min-w-0">
                    <h2 className="text-base font-bold title-cyan leading-snug">{topic.title}</h2>
                    <p className="text-xs text-subtle truncate mt-0.5">{topic.subtitle}</p>
                  </div>
                </div>
                {isOpen ? (
                  <ChevronUp className="w-5 h-5 text-body shrink-0" />
                ) : (
                  <ChevronDown className="w-5 h-5 text-body shrink-0" />
                )}
              </button>

              {isOpen && (
                <div className="px-4 pb-5 pt-3 sm:px-5 border-t app-border space-y-5">
                  {/* TOPIC 1: TEMA */}
                  {topic.id === 'tema' && (
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                      <button
                        type="button"
                        disabled={busyKey !== null}
                        onClick={() => handleThemeSelect('dark')}
                        className={`rounded-3xl p-5 text-left border-2 transition-all bg-black text-white space-y-2.5 disabled:opacity-60 ${
                          theme === 'dark' ? 'border-[#02AAFE] shadow-lg' : 'border-white/15'
                        }`}
                      >
                        <div className="flex items-center justify-between">
                          <span className="flex items-center gap-2 font-bold text-[#02AAFE] text-base">
                            <Moon className="w-5 h-5 text-white" />
                            Padrão 1 (Escuro)
                          </span>
                          {busyKey === 'tema_dark' ? (
                            <Loader2 className="w-5 h-5 animate-spin text-[#02AAFE]" />
                          ) : theme === 'dark' ? (
                            <Check className="w-5 h-5 text-[#7CE89E]" />
                          ) : null}
                        </div>
                        <p className="text-xs font-semibold text-[#7CE89E]">Subtítulos em verde claro</p>
                        <p className="text-xs text-white">
                          Fundo preto, títulos em #02AAFE e textos/ícones em branco.
                        </p>
                      </button>

                      <button
                        type="button"
                        disabled={busyKey !== null}
                        onClick={() => handleThemeSelect('light')}
                        className={`rounded-3xl p-5 text-left border-2 transition-all bg-white text-black space-y-2.5 disabled:opacity-60 ${
                          theme === 'light' ? 'border-[#02AAFE] shadow-lg' : 'border-slate-200'
                        }`}
                      >
                        <div className="flex items-center justify-between">
                          <span className="flex items-center gap-2 font-bold text-[#02AAFE] text-base">
                            <Sun className="w-5 h-5 text-[#02AAFE]" />
                            Padrão 2 (Claro)
                          </span>
                          {busyKey === 'tema_light' ? (
                            <Loader2 className="w-5 h-5 animate-spin text-[#02AAFE]" />
                          ) : theme === 'light' ? (
                            <Check className="w-5 h-5 text-[#16A34A]" />
                          ) : null}
                        </div>
                        <p className="text-xs font-semibold text-[#16A34A]">Subtítulos em verde claro</p>
                        <p className="text-xs text-black">
                          Fundo branco, títulos em #02AAFE e textos em preto.
                        </p>
                      </button>
                    </div>
                  )}

                  {/* TOPIC 2: EMPRESA, LOGO, PROPRIETÁRIO E CAPA DE FUNDO */}
                  {topic.id === 'perfil' && (
                    <div className="space-y-5">
                      {/* Imagem de fundo atrás da logo na tela inicial */}
                      <div className="space-y-2.5">
                        <label className="block text-xs font-bold subtitle-green">
                          Imagem de fundo da tela inicial (atrás da logo)
                        </label>
                        <div className="relative h-36 sm:h-44 rounded-2xl overflow-hidden border app-border">
                          <AvatarImg
                            src={draftProfile.bannerUrl}
                            alt="Capa da tela inicial"
                            fallbackType="banner"
                            className="w-full h-full object-cover"
                          />
                          <div className="absolute inset-0 bg-black/35 flex items-end justify-end p-3">
                            <label className="min-h-[42px] px-4 rounded-2xl bg-[#02AAFE] hover:bg-[#0296e0] text-white text-xs font-bold flex items-center gap-2 cursor-pointer shadow-md">
                              <Upload className="w-4 h-4 text-white" />
                              Trocar imagem de fundo
                              <input
                                type="file"
                                accept="image/*"
                                className="hidden"
                                onChange={(e) => handleImageUpload(e, 'bannerUrl')}
                              />
                            </label>
                          </div>
                        </div>
                      </div>

                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                        <div className="flex items-center gap-3.5">
                          <div className="w-16 h-16 rounded-full overflow-hidden bg-white border app-border shrink-0">
                            <AvatarImg src={draftProfile.logoUrl} alt="Logo" className="w-full h-full object-cover scale-[1.03]" />
                          </div>
                          <label className="min-h-[44px] px-4 rounded-2xl bg-slate-500/15 hover:bg-slate-500/25 text-xs font-bold text-body flex items-center gap-2 cursor-pointer">
                            <Upload className="w-4 h-4 title-cyan" />
                            Trocar Logo (PDF)
                            <input type="file" accept="image/*" className="hidden" onChange={(e) => handleImageUpload(e, 'logoUrl')} />
                          </label>
                        </div>

                        <div className="flex items-center gap-3.5">
                          <div className="w-16 h-16 rounded-2xl overflow-hidden border app-border shrink-0">
                            <AvatarImg src={draftProfile.ownerPhotoUrl} alt="Proprietário" fallbackType="person" className="w-full h-full object-cover" />
                          </div>
                          <label className="min-h-[44px] px-4 rounded-2xl bg-slate-500/15 hover:bg-slate-500/25 text-xs font-bold text-body flex items-center gap-2 cursor-pointer">
                            <Upload className="w-4 h-4 title-cyan" />
                            Foto do Proprietário
                            <input type="file" accept="image/*" className="hidden" onChange={(e) => handleImageUpload(e, 'ownerPhotoUrl')} />
                          </label>
                        </div>
                      </div>

                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                        <div>
                          <label className="block text-xs font-bold subtitle-green mb-1">Nome da Empresa</label>
                          <input
                            type="text"
                            value={draftProfile.companyName}
                            onChange={(e) => setDraftProfile({ ...draftProfile, companyName: e.target.value })}
                            className="w-full min-h-[46px] px-4 rounded-2xl bg-slate-500/10 border app-border text-sm text-body"
                          />
                        </div>
                        <div>
                          <label className="block text-xs font-bold subtitle-green mb-1">Nome do Proprietário</label>
                          <input
                            type="text"
                            value={draftProfile.ownerName}
                            onChange={(e) => setDraftProfile({ ...draftProfile, ownerName: e.target.value })}
                            className="w-full min-h-[46px] px-4 rounded-2xl bg-slate-500/10 border app-border text-sm text-body"
                          />
                        </div>
                        <div>
                          <label className="block text-xs font-bold subtitle-green mb-1">WhatsApp da Empresa</label>
                          <input
                            type="tel"
                            value={draftProfile.whatsapp}
                            onChange={(e) => setDraftProfile({ ...draftProfile, whatsapp: e.target.value })}
                            className="w-full min-h-[46px] px-4 rounded-2xl bg-slate-500/10 border app-border text-sm text-body"
                          />
                        </div>
                        <div>
                          <label className="block text-xs font-bold subtitle-green mb-1">Instagram</label>
                          <input
                            type="text"
                            value={draftProfile.instagram}
                            onChange={(e) => setDraftProfile({ ...draftProfile, instagram: e.target.value })}
                            className="w-full min-h-[46px] px-4 rounded-2xl bg-slate-500/10 border app-border text-sm text-body"
                          />
                        </div>
                      </div>

                      <div>
                        <label className="block text-xs font-bold subtitle-green mb-1">
                          Endereço base da empresa (origem das rotas)
                        </label>
                        <AddressAutocompleteInput
                          value={draftProfile.address}
                          onChange={(val) =>
                            setDraftProfile({ ...draftProfile, address: val, placeId: undefined })
                          }
                          onPlacePicked={(data) =>
                            setDraftProfile({
                              ...draftProfile,
                              address: data.formattedAddress,
                              placeId: data.placeId,
                            })
                          }
                          placeholder="Rua, número, bairro, cidade"
                        />
                      </div>

                      <div>
                        <label className="block text-xs font-bold subtitle-green mb-1">História da Empresa / Profissional</label>
                        <textarea
                          rows={4}
                          value={draftProfile.story}
                          onChange={(e) => setDraftProfile({ ...draftProfile, story: e.target.value })}
                          className="w-full p-4 rounded-2xl bg-slate-500/10 border app-border text-sm text-body"
                        />
                      </div>

                      <div className="flex flex-wrap items-center gap-3">
                        <button
                          type="button"
                          disabled={busyKey === 'perfil'}
                          onClick={handleSaveProfileClick}
                          className={`min-h-[48px] px-6 rounded-2xl text-white font-bold text-sm flex items-center gap-2 transition-colors disabled:opacity-60 ${
                            savedKey === 'perfil'
                              ? 'bg-[#22C55E] hover:bg-[#16A34A]'
                              : 'bg-[#02AAFE] hover:bg-[#0296e0]'
                          }`}
                        >
                          {busyKey === 'perfil' ? (
                            <>
                              <Loader2 className="w-4 h-4 animate-spin text-white" />
                              Salvando...
                            </>
                          ) : savedKey === 'perfil' ? (
                            <>
                              <Check className="w-4 h-4 text-white" />
                              Perfil Salvo!
                            </>
                          ) : (
                            <>
                              <Save className="w-4 h-4 text-white" />
                              Salvar Perfil
                            </>
                          )}
                        </button>
                        {feedback && openTopic === 'perfil' && (
                          <span
                            className={`text-xs font-bold ${
                              feedback.type === 'err' ? 'text-red-400' : 'subtitle-green'
                            }`}
                          >
                            {feedback.text}
                          </span>
                        )}
                      </div>
                    </div>
                  )}

                  {/* TOPIC 3: MURAL */}
                  {topic.id === 'mural' && (
                    <div className="space-y-4">
                      <form onSubmit={handleAddBulletin} noValidate className="space-y-3">
                        <input
                          type="text"
                          required
                          placeholder="Título do aviso"
                          value={newPostTitle}
                          onChange={(e) => setNewPostTitle(e.target.value)}
                          className="w-full min-h-[46px] px-4 rounded-2xl bg-slate-500/10 border app-border text-sm text-body"
                        />
                        <textarea
                          rows={3}
                          required
                          placeholder="Escreva a informação para clientes e visitantes..."
                          value={newPostMessage}
                          onChange={(e) => setNewPostMessage(e.target.value)}
                          className="w-full p-4 rounded-2xl bg-slate-500/10 border app-border text-sm text-body"
                        />
                        <div className="flex flex-wrap items-center justify-between gap-3">
                          <label className="flex items-center gap-2 text-sm text-subtle cursor-pointer min-h-[40px]">
                            <input
                              type="checkbox"
                              checked={newPostPinned}
                              onChange={(e) => setNewPostPinned(e.target.checked)}
                              className="w-4 h-4 accent-[#02AAFE]"
                            />
                            Fixar no topo
                          </label>
                          <button
                            type="submit"
                            disabled={busyKey === 'mural'}
                            className="min-h-[46px] px-5 rounded-2xl bg-[#02AAFE] hover:bg-[#0296e0] text-white font-bold text-sm flex items-center gap-2 disabled:opacity-60"
                          >
                            {busyKey === 'mural' ? (
                              <>
                                <Loader2 className="w-4 h-4 animate-spin text-white" />
                                Publicando...
                              </>
                            ) : (
                              <>
                                <Plus className="w-4 h-4 text-white" />
                                Publicar
                              </>
                            )}
                          </button>
                        </div>
                      </form>

                      <div className="space-y-2.5 pt-2 border-t app-border">
                        {bulletins.map((post) => (
                          <div key={post.id} className="p-3.5 rounded-2xl bg-slate-500/10 flex items-start justify-between gap-3">
                            <div className="space-y-1">
                              <h3 className="text-sm font-bold text-body flex items-center gap-1.5">
                                {post.pinned && <Pin className="w-4 h-4 title-cyan" />}
                                {post.title}
                              </h3>
                              <p className="text-xs text-subtle">{post.message}</p>
                            </div>
                            <button
                              type="button"
                              disabled={busyKey === `del_bul_${post.id}`}
                              onClick={() => handleRemoveBulletin(post.id)}
                              className="min-w-[40px] min-h-[40px] rounded-xl bg-red-500/15 hover:bg-red-500/25 text-red-400 flex items-center justify-center shrink-0 disabled:opacity-60"
                              aria-label="Excluir aviso"
                            >
                              {busyKey === `del_bul_${post.id}` ? (
                                <Loader2 className="w-4 h-4 animate-spin" />
                              ) : (
                                <Trash2 className="w-4 h-4" />
                              )}
                            </button>
                          </div>
                        ))}
                      </div>
                    </div>
                  )}

                  {/* TOPIC 4: EXPEDIENTE */}
                  {topic.id === 'agenda' && (
                    <div className="space-y-5">
                      <div className="space-y-2">
                        <label className="block text-sm font-bold subtitle-green">Dias de trabalho</label>
                        <div className="flex flex-wrap gap-2">
                          {[0, 1, 2, 3, 4, 5, 6].map((idx) => {
                            const active = draftSchedule.workDays.includes(idx);
                            return (
                              <button
                                key={idx}
                                type="button"
                                onClick={() => toggleWorkDay(idx)}
                                className={`min-h-[44px] px-4 rounded-2xl border text-sm font-bold transition-colors ${
                                  active
                                    ? 'bg-[#02AAFE] border-[#02AAFE] text-white'
                                    : 'app-border text-subtle hover:text-body'
                                }`}
                              >
                                {formatWeekdayShort(idx)}
                              </button>
                            );
                          })}
                        </div>
                      </div>

                      <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                        <div>
                          <label className="block text-xs font-bold subtitle-green mb-1">Início expediente</label>
                          <input
                            type="time"
                            value={draftSchedule.startTime}
                            onChange={(e) => setDraftSchedule({ ...draftSchedule, startTime: e.target.value })}
                            className="w-full min-h-[46px] px-3 rounded-2xl bg-slate-500/10 border app-border text-sm text-body tabular"
                          />
                        </div>
                        <div>
                          <label className="block text-xs font-bold subtitle-green mb-1">Fim expediente</label>
                          <input
                            type="time"
                            value={draftSchedule.endTime}
                            onChange={(e) => setDraftSchedule({ ...draftSchedule, endTime: e.target.value })}
                            className="w-full min-h-[46px] px-3 rounded-2xl bg-slate-500/10 border app-border text-sm text-body tabular"
                          />
                        </div>
                        <div>
                          <label className="block text-xs font-bold text-subtle mb-1">Início intervalo</label>
                          <input
                            type="time"
                            value={draftSchedule.lunchStart}
                            onChange={(e) => setDraftSchedule({ ...draftSchedule, lunchStart: e.target.value })}
                            className="w-full min-h-[46px] px-3 rounded-2xl bg-slate-500/10 border app-border text-sm text-body tabular"
                          />
                        </div>
                        <div>
                          <label className="block text-xs font-bold text-subtle mb-1">Fim intervalo</label>
                          <input
                            type="time"
                            value={draftSchedule.lunchEnd}
                            onChange={(e) => setDraftSchedule({ ...draftSchedule, lunchEnd: e.target.value })}
                            className="w-full min-h-[46px] px-3 rounded-2xl bg-slate-500/10 border app-border text-sm text-body tabular"
                          />
                        </div>
                      </div>

                      <div className="space-y-1.5">
                        <label className="block text-xs font-bold subtitle-green">
                          Tempo padrão de deslocamento entre atendimentos (minutos)
                        </label>
                        <select
                          value={draftSchedule.defaultTravelBufferMinutes ?? 0}
                          onChange={(e) =>
                            setDraftSchedule({
                              ...draftSchedule,
                              defaultTravelBufferMinutes: Number(e.target.value),
                            })
                          }
                          className="w-full sm:max-w-xs min-h-[46px] px-4 rounded-2xl bg-slate-500/10 border app-border text-sm text-body tabular"
                        >
                          <option value={0}>Sem margem fixa (0 min)</option>
                          <option value={15}>15 minutos</option>
                          <option value={20}>20 minutos</option>
                          <option value={30}>30 minutos</option>
                          <option value={45}>45 minutos</option>
                          <option value={60}>60 minutos</option>
                        </select>
                        <p className="text-[11px] text-quiet">
                          100% gratuito e sem risco de cobrança ou bloqueio: protege automaticamente a agenda deixando esse tempo livre entre dois atendimentos.
                        </p>
                      </div>

                      <div className="flex flex-wrap items-center gap-3">
                        <button
                          type="button"
                          disabled={busyKey === 'agenda'}
                          onClick={handleSaveScheduleClick}
                          className={`min-h-[48px] px-6 rounded-2xl text-white font-bold text-sm flex items-center gap-2 transition-colors disabled:opacity-60 ${
                            savedKey === 'agenda'
                              ? 'bg-[#22C55E] hover:bg-[#16A34A]'
                              : 'bg-[#02AAFE] hover:bg-[#0296e0]'
                          }`}
                        >
                          {busyKey === 'agenda' ? (
                            <>
                              <Loader2 className="w-4 h-4 animate-spin text-white" />
                              Salvando...
                            </>
                          ) : savedKey === 'agenda' ? (
                            <>
                              <Check className="w-4 h-4 text-white" />
                              Expediente Salvo!
                            </>
                          ) : (
                            <>
                              <Save className="w-4 h-4 text-white" />
                              Salvar Expediente
                            </>
                          )}
                        </button>
                        {feedback && openTopic === 'agenda' && (
                          <span
                            className={`text-xs font-bold ${
                              feedback.type === 'err' ? 'text-red-400' : 'subtitle-green'
                            }`}
                          >
                            {feedback.text}
                          </span>
                        )}
                      </div>
                    </div>
                  )}

                  {/* TOPIC 5: PAGAMENTOS */}
                  {topic.id === 'pagamentos' && (
                    <div className="space-y-4">
                      <form onSubmit={handleAddPaymentMethod} noValidate className="space-y-3">
                        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                          <input
                            type="text"
                            required
                            placeholder="Ex.: Transferência, Link..."
                            value={newPmName}
                            onChange={(e) => setNewPmName(e.target.value)}
                            className="min-h-[46px] px-4 rounded-2xl bg-slate-500/10 border app-border text-sm text-body"
                          />
                          <select
                            value={newPmCategory}
                            onChange={(e) => setNewPmCategory(e.target.value as PaymentCategory)}
                            className="min-h-[46px] px-4 rounded-2xl bg-slate-500/10 border app-border text-sm text-body"
                          >
                            <option value="avista">À vista</option>
                            <option value="parcelado">Parcelado</option>
                          </select>
                          {newPmCategory === 'parcelado' ? (
                            <input
                              type="number"
                              min="2"
                              max="24"
                              value={newPmMaxInst}
                              onChange={(e) => setNewPmMaxInst(e.target.value)}
                              placeholder="Máx. parcelas"
                              className="min-h-[46px] px-4 rounded-2xl bg-slate-500/10 border app-border text-sm text-body tabular"
                            />
                          ) : (
                            <button
                              type="submit"
                              disabled={busyKey === 'pagamentos'}
                              className="min-h-[46px] px-5 rounded-2xl bg-[#02AAFE] hover:bg-[#0296e0] text-white font-bold text-sm flex items-center justify-center gap-2 disabled:opacity-60"
                            >
                              {busyKey === 'pagamentos' ? (
                                <Loader2 className="w-4 h-4 animate-spin text-white" />
                              ) : (
                                <Plus className="w-4 h-4 text-white" />
                              )}
                              {busyKey === 'pagamentos' ? 'Salvando...' : 'Adicionar'}
                            </button>
                          )}
                        </div>
                        {newPmCategory === 'parcelado' && (
                          <button
                            type="submit"
                            disabled={busyKey === 'pagamentos'}
                            className="min-h-[46px] px-5 rounded-2xl bg-[#02AAFE] hover:bg-[#0296e0] text-white font-bold text-sm flex items-center gap-2 disabled:opacity-60"
                          >
                            {busyKey === 'pagamentos' ? (
                              <Loader2 className="w-4 h-4 animate-spin text-white" />
                            ) : (
                              <Plus className="w-4 h-4 text-white" />
                            )}
                            {busyKey === 'pagamentos' ? 'Salvando...' : 'Adicionar Parcelado'}
                          </button>
                        )}
                      </form>

                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 pt-2 border-t app-border">
                        {(['avista', 'parcelado'] as PaymentCategory[]).map((cat) => (
                          <div key={cat} className="space-y-2">
                            <h3 className="text-sm font-bold subtitle-green">
                              {cat === 'avista' ? 'Opções à vista' : 'Opções parceladas'}
                            </h3>
                            {paymentMethods
                              .filter((p) => p.category === cat)
                              .map((pm) => (
                                <div key={pm.id} className="flex items-center justify-between gap-2 py-2 border-b app-border last:border-b-0">
                                  <div>
                                    <div className="text-sm font-bold text-body">{pm.name}</div>
                                    {pm.maxInstallments && (
                                      <div className="text-xs text-quiet tabular">Até {pm.maxInstallments}x</div>
                                    )}
                                  </div>
                                  <button
                                    type="button"
                                    disabled={busyKey === `del_pm_${pm.id}`}
                                    onClick={() => handleRemovePaymentMethod(pm, cat)}
                                    className="min-w-[40px] min-h-[40px] rounded-xl bg-red-500/15 hover:bg-red-500/25 text-red-400 flex items-center justify-center disabled:opacity-60"
                                    aria-label={`Remover ${pm.name}`}
                                  >
                                    {busyKey === `del_pm_${pm.id}` ? (
                                      <Loader2 className="w-4 h-4 animate-spin" />
                                    ) : (
                                      <Trash2 className="w-4 h-4" />
                                    )}
                                  </button>
                                </div>
                              ))}
                          </div>
                        ))}
                      </div>
                    </div>
                  )}

                  {/* TOPIC 6: SINAL ANTECIPADO (PIX) */}
                  {topic.id === 'sinal' && (
                    <div className="space-y-4">
                      <label className="flex items-start justify-between gap-3 p-4 rounded-2xl bg-slate-500/10 border app-border cursor-pointer">
                        <div className="space-y-0.5">
                          <span className="block text-sm font-bold text-body">
                            Exigir sinal antecipado via Pix para confirmar
                          </span>
                          <span className="block text-xs text-subtle">
                            100% gratuito e direto na sua conta. O horário fica pré-reservado até você aprovar o comprovante.
                          </span>
                        </div>
                        <input
                          type="checkbox"
                          checked={Boolean(draftProfile.depositEnabled)}
                          onChange={(e) =>
                            setDraftProfile({
                              ...draftProfile,
                              depositEnabled: e.target.checked,
                            })
                          }
                          className="w-5 h-5 mt-0.5 accent-[#02AAFE] shrink-0"
                        />
                      </label>

                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                        <div>
                          <label className="block text-xs font-bold subtitle-green mb-1">
                            Porcentagem do sinal (%)
                          </label>
                          <input
                            type="number"
                            min="0"
                            max="100"
                            step="1"
                            value={draftProfile.depositPercent ?? 10}
                            onChange={(e) => {
                              const raw = Number(e.target.value);
                              const safe = Number.isFinite(raw) ? Math.max(0, Math.min(100, raw)) : 0;
                              setDraftProfile({
                                ...draftProfile,
                                depositPercent: safe,
                              });
                            }}
                            className="w-full min-h-[46px] px-4 rounded-2xl bg-slate-500/10 border app-border text-sm text-body tabular"
                          />
                        </div>

                        <div>
                          <label className="block text-xs font-bold subtitle-green mb-1">
                            Tipo da chave Pix
                          </label>
                          <select
                            value={draftProfile.pixKeyType || 'telefone'}
                            onChange={(e) =>
                              setDraftProfile({
                                ...draftProfile,
                                pixKeyType: e.target.value as PixKeyType,
                              })
                            }
                            className="w-full min-h-[46px] px-4 rounded-2xl bg-slate-500/10 border app-border text-sm text-body"
                          >
                            <option value="telefone">Telefone / Celular</option>
                            <option value="cpf">CPF</option>
                            <option value="cnpj">CNPJ</option>
                            <option value="email">E-mail</option>
                            <option value="aleatoria">Chave aleatória</option>
                          </select>
                        </div>

                        <div className="sm:col-span-2">
                          <label className="block text-xs font-bold subtitle-green mb-1">
                            Chave Pix para receber o sinal
                          </label>
                          <input
                            type="text"
                            maxLength={120}
                            placeholder={
                              draftProfile.pixKeyType === 'email'
                                ? 'Ex.: contato@higlavoficial.com'
                                : draftProfile.pixKeyType === 'cpf'
                                ? 'Ex.: 000.000.000-00'
                                : draftProfile.pixKeyType === 'cnpj'
                                ? 'Ex.: 00.000.000/0001-00'
                                : draftProfile.pixKeyType === 'aleatoria'
                                ? 'Cole sua chave aleatória do banco'
                                : 'Ex.: 11998765432'
                            }
                            value={draftProfile.pixKey || ''}
                            onChange={(e) =>
                              setDraftProfile({
                                ...draftProfile,
                                pixKey: e.target.value,
                              })
                            }
                            className="w-full min-h-[46px] px-4 rounded-2xl bg-slate-500/10 border app-border text-sm text-body"
                          />
                        </div>

                        <div>
                          <label className="block text-xs font-bold text-subtle mb-1">
                            Nome do favorecido (aparece no Pix)
                          </label>
                          <input
                            type="text"
                            maxLength={60}
                            placeholder="Ex.: Higelav"
                            value={draftProfile.pixRecipientName || ''}
                            onChange={(e) =>
                              setDraftProfile({
                                ...draftProfile,
                                pixRecipientName: e.target.value,
                              })
                            }
                            className="w-full min-h-[46px] px-4 rounded-2xl bg-slate-500/10 border app-border text-sm text-body"
                          />
                        </div>

                        <div>
                          <label className="block text-xs font-bold text-subtle mb-1">
                            Cidade da conta Pix
                          </label>
                          <input
                            type="text"
                            maxLength={40}
                            placeholder="Ex.: Sao Paulo"
                            value={draftProfile.pixCity || ''}
                            onChange={(e) =>
                              setDraftProfile({
                                ...draftProfile,
                                pixCity: e.target.value,
                              })
                            }
                            className="w-full min-h-[46px] px-4 rounded-2xl bg-slate-500/10 border app-border text-sm text-body"
                          />
                        </div>
                      </div>

                      <div className="p-3.5 rounded-2xl bg-[#02AAFE]/10 border border-[#02AAFE]/30 text-xs text-body space-y-1">
                        <div className="font-bold title-cyan">Simulação rápida (exemplo: R$ 200,00)</div>
                        {draftProfile.depositEnabled && (draftProfile.depositPercent ?? 10) > 0 ? (
                          <p className="text-subtle">
                            O cliente verá QR Code e Pix Copia e Cola no valor exato de{' '}
                            <strong className="text-body tabular">
                              {formatCurrency(calculateDepositAmount(200, draftProfile.depositPercent ?? 10))}
                            </strong>{' '}
                            ({draftProfile.depositPercent ?? 10}%), e enviará o comprovante pelo WhatsApp.
                          </p>
                        ) : (
                          <p className="text-subtle">
                            Com o sinal desativado ou em 0%, os agendamentos entram direto como confirmados com opção de avisar no WhatsApp.
                          </p>
                        )}
                      </div>

                      <div className="flex flex-wrap items-center gap-3">
                        <button
                          type="button"
                          disabled={busyKey === 'sinal'}
                          onClick={async () => {
                            if (draftProfile.depositEnabled && !draftProfile.pixKey?.trim()) {
                              showToast('Informe sua chave Pix antes de ativar o sinal.', 'err');
                              return;
                            }
                            setBusyKey('sinal');
                            try {
                              await onSaveProfile({
                                ...draftProfile,
                                depositEnabled: Boolean(draftProfile.depositEnabled),
                                depositPercent: Math.max(0, Math.min(100, Number(draftProfile.depositPercent ?? 10))),
                                pixKey: (draftProfile.pixKey || '').trim(),
                                pixKeyType: draftProfile.pixKeyType || 'telefone',
                                pixRecipientName: (draftProfile.pixRecipientName || draftProfile.companyName).trim(),
                                pixCity: (draftProfile.pixCity || 'Sao Paulo').trim(),
                              });
                              markSaved('sinal');
                              showToast('Configurações de sinal Pix salvas!');
                            } catch (err) {
                              showToast(formatUserFriendlyError(err, 'Erro ao salvar configuração de sinal.'), 'err');
                            } finally {
                              setBusyKey(null);
                            }
                          }}
                          className={`min-h-[48px] px-6 rounded-2xl text-white font-bold text-sm flex items-center gap-2 transition-colors disabled:opacity-60 ${
                            savedKey === 'sinal'
                              ? 'bg-[#22C55E] hover:bg-[#16A34A]'
                              : 'bg-[#02AAFE] hover:bg-[#0296e0]'
                          }`}
                        >
                          {busyKey === 'sinal' ? (
                            <>
                              <Loader2 className="w-4 h-4 animate-spin text-white" />
                              Salvando...
                            </>
                          ) : savedKey === 'sinal' ? (
                            <>
                              <Check className="w-4 h-4 text-white" />
                              Sinal Salvo!
                            </>
                          ) : (
                            <>
                              <Save className="w-4 h-4 text-white" />
                              Salvar Sinal Pix
                            </>
                          )}
                        </button>
                      </div>
                    </div>
                  )}

                  {/* TOPIC 7: ADMIN */}
                  {topic.id === 'admin' && (
                    <form onSubmit={handleSaveAdminForm} noValidate className="space-y-4">
                      <div className="p-4 rounded-2xl bg-slate-500/10 border app-border space-y-2.5">
                        <div className="flex items-center gap-2 text-xs font-bold subtitle-green">
                          <ShieldCheck className="w-4 h-4 shrink-0" />
                          <span>E-mails com autorização de Administrador ({ADMIN_EMAILS.length})</span>
                        </div>
                        <ul className="space-y-2">
                          {ADMIN_EMAILS.map((authorizedEmail) => {
                            const isCurrent =
                              admEmail.trim().toLowerCase() === authorizedEmail.toLowerCase();
                            return (
                              <li
                                key={authorizedEmail}
                                className="flex flex-wrap items-center justify-between gap-2 px-3 py-2 rounded-xl bg-slate-500/10 border app-border text-xs"
                              >
                                <span className="font-semibold text-body break-all">
                                  {authorizedEmail}
                                </span>
                                <span
                                  className={`px-2 py-0.5 rounded-lg font-bold text-[10px] whitespace-nowrap ${
                                    isCurrent
                                      ? 'bg-[#22C55E]/20 subtitle-green border border-[#22C55E]/35'
                                      : 'bg-[#02AAFE]/15 title-cyan border border-[#02AAFE]/30'
                                  }`}
                                >
                                  {isCurrent ? 'Sessão atual' : 'Autorizado'}
                                </span>
                              </li>
                            );
                          })}
                        </ul>
                        <p className="text-[11px] text-quiet leading-relaxed">
                          Ambos os e-mails possuem acesso completo ao painel (autenticação segura pelo Firebase Auth).
                        </p>
                      </div>
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                        <div>
                          <label className="block text-xs font-bold subtitle-green mb-1">Nome completo</label>
                          <input
                            type="text"
                            required
                            value={admName}
                            onChange={(e) => setAdmName(e.target.value)}
                            className="w-full min-h-[46px] px-4 rounded-2xl bg-slate-500/10 border app-border text-sm text-body"
                          />
                        </div>
                        <div>
                          <label className="block text-xs font-bold subtitle-green mb-1">E-mail autorizado (Admin)</label>
                          <input
                            type="email"
                            disabled
                            value={admEmail}
                            className="w-full min-h-[46px] px-4 rounded-2xl bg-slate-500/10 border app-border text-sm text-quiet opacity-80"
                          />
                        </div>
                        <div>
                          <label className="block text-xs font-bold subtitle-green mb-1">Telefone / WhatsApp</label>
                          <input
                            type="tel"
                            required
                            value={admPhone}
                            onChange={(e) => setAdmPhone(e.target.value)}
                            className="w-full min-h-[46px] px-4 rounded-2xl bg-slate-500/10 border app-border text-sm text-body"
                          />
                        </div>
                        <div>
                          <label className="block text-xs font-bold subtitle-green mb-1">Instagram</label>
                          <input
                            type="text"
                            value={admInsta}
                            onChange={(e) => setAdmInsta(e.target.value)}
                            className="w-full min-h-[46px] px-4 rounded-2xl bg-slate-500/10 border app-border text-sm text-body"
                          />
                        </div>
                      </div>

                      <div className="flex flex-wrap items-center gap-3">
                        <button
                          type="submit"
                          disabled={busyKey === 'admin'}
                          className={`min-h-[48px] px-6 rounded-2xl text-white font-bold text-sm flex items-center gap-2 transition-colors disabled:opacity-60 ${
                            savedKey === 'admin'
                              ? 'bg-[#22C55E] hover:bg-[#16A34A]'
                              : 'bg-[#02AAFE] hover:bg-[#0296e0]'
                          }`}
                        >
                          {busyKey === 'admin' ? (
                            <>
                              <Loader2 className="w-4 h-4 animate-spin text-white" />
                              Salvando...
                            </>
                          ) : savedKey === 'admin' ? (
                            <>
                              <Check className="w-4 h-4 text-white" />
                              Dados Salvos!
                            </>
                          ) : (
                            <>
                              <Save className="w-4 h-4 text-white" />
                              Salvar Dados do Admin
                            </>
                          )}
                        </button>
                        {feedback && openTopic === 'admin' && (
                          <span
                            className={`text-xs font-bold ${
                              feedback.type === 'err' ? 'text-red-400' : 'subtitle-green'
                            }`}
                          >
                            {feedback.text}
                          </span>
                        )}
                      </div>
                    </form>
                  )}
                </div>
              )}
            </div>
          );
        })}
      </div>
    </div>
  );
}
