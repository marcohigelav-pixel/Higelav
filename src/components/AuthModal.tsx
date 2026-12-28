import React, { useState } from 'react';
import { User } from 'firebase/auth';
import {
  X,
  ShieldCheck,
  LogIn,
  Mail,
  Lock,
  Calendar,
  Phone,
  AlertCircle,
  UserCheck,
  Eye,
  EyeOff,
  RefreshCw,
  CheckCircle2,
  LogOut,
  User as UserIcon,
} from 'lucide-react';
import {
  isAdminEmail,
  isListedAdminEmail,
  logoutFirebase,
  registerWithEmail,
  sendPasswordReset,
  sendVerificationEmail,
  signInWithEmail,
  signInWithGoogle,
} from '../firebase';
import { ClientRecord } from '../types';
import { normalizePhone } from '../utils/format';

export interface SignupProfileDraft {
  firstName: string;
  lastName: string;
  phone: string;
  birthDate: string;
}

interface AuthModalProps {
  isOpen: boolean;
  onClose: () => void;
  reasonMessage?: string;
  needsClientProfile?: {
    uid: string;
    email: string;
    displayName: string;
  } | null;
  unverifiedAdminUser?: User | null;
  onAdminVerified?: () => void;
  onPrepareSignupProfile?: (draft: SignupProfileDraft) => void;
  onCompleteClientProfile: (client: ClientRecord, uid: string, email: string) => Promise<void>;
  onAuthSuccess?: () => void;
}

function splitName(fullName: string): { first: string; last: string } {
  const parts = fullName.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return { first: '', last: '' };
  if (parts.length === 1) return { first: parts[0], last: '' };
  return { first: parts[0], last: parts.slice(1).join(' ') };
}

export function AuthModal({
  isOpen,
  onClose,
  reasonMessage,
  needsClientProfile,
  unverifiedAdminUser,
  onAdminVerified,
  onPrepareSignupProfile,
  onCompleteClientProfile,
  onAuthSuccess,
}: AuthModalProps) {
  const [emailAction, setEmailAction] = useState<'login' | 'signup'>('login');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);

  // Fields used in Email/Password signup (Cadastre-se)
  const [firstName, setFirstName] = useState('');
  const [lastName, setLastName] = useState('');
  const [signupPhone, setSignupPhone] = useState('');
  const [signupBirthDate, setSignupBirthDate] = useState('');

  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [info, setInfo] = useState('');

  // Complete client registration state (after 1st Google login)
  const initialGoogleNames = splitName(needsClientProfile?.displayName || '');
  const [cliFirstName, setCliFirstName] = useState(initialGoogleNames.first);
  const [cliLastName, setCliLastName] = useState(initialGoogleNames.last);
  const [cliBirthDate, setCliBirthDate] = useState('');
  const [cliPhone, setCliPhone] = useState('');

  if (!isOpen) return null;

  const translateAuthError = (err: unknown): string => {
    const msg = err instanceof Error ? err.message : String(err);
    if (msg.includes('popup-closed-by-user')) return 'Janela de login fechada antes de concluir.';
    if (msg.includes('operation-not-allowed')) {
      return 'O login por E-mail/Senha ainda não foi ativado no painel do Firebase. Use "Continuar com Google" ou ative E-mail/Senha no Console do Firebase.';
    }
    if (
      msg.includes('invalid-credential') ||
      msg.includes('wrong-password') ||
      msg.includes('user-not-found')
    ) {
      return 'E-mail ou senha incorretos.';
    }
    if (msg.includes('email-already-in-use')) {
      return 'Este e-mail já está cadastrado. Toque em "Entrar" logo abaixo.';
    }
    if (msg.includes('weak-password')) {
      return 'A senha precisa ter pelo menos 6 caracteres.';
    }
    if (msg.includes('invalid-email')) {
      return 'Informe um e-mail válido.';
    }
    if (msg.includes('too-many-requests')) {
      return 'Muitas tentativas seguidas. Aguarde alguns instantes e tente novamente.';
    }
    if (msg.includes('network-request-failed')) {
      return 'Sem conexão com a internet. Verifique sua rede e tente novamente.';
    }
    return 'Não foi possível concluir o acesso. Tente novamente.';
  };

  const handleGoogle = async () => {
    setError('');
    setInfo('');
    setBusy(true);
    try {
      const cred = await signInWithGoogle();
      setError('');
      if (isAdminEmail(cred.user.email, cred.user.emailVerified)) {
        onAuthSuccess?.();
        onClose();
      }
      // If regular client, parent listener checks /clients/{uid} and sets needsClientProfile if missing
    } catch (err) {
      setError(translateAuthError(err));
    } finally {
      setBusy(false);
    }
  };

  const handleEmailAuth = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setInfo('');

    const cleanEmail = email.trim();
    if (!cleanEmail || !cleanEmail.includes('@')) {
      setError('Informe um e-mail válido.');
      return;
    }
    if (password.length < 6) {
      setError('A senha precisa ter pelo menos 6 caracteres.');
      return;
    }

    if (emailAction === 'signup') {
      const cleanFirst = firstName.trim();
      const cleanLast = lastName.trim();
      const digits = normalizePhone(signupPhone);

      if (cleanFirst.length < 2) {
        setError('Informe seu nome.');
        return;
      }
      if (cleanLast.length < 2) {
        setError('Informe seu sobrenome.');
        return;
      }
      if (digits.length < 10 || digits.length > 15) {
        setError('Informe um telefone/WhatsApp válido com DDD (10 a 15 dígitos).');
        return;
      }
      if (!signupBirthDate) {
        setError('Informe sua data de nascimento.');
        return;
      }

      onPrepareSignupProfile?.({
        firstName: cleanFirst,
        lastName: cleanLast,
        phone: digits,
        birthDate: signupBirthDate,
      });
    }

    setBusy(true);
    try {
      if (emailAction === 'login') {
        const cred = await signInWithEmail(cleanEmail, password);
        setError('');
        if (isAdminEmail(cred.user.email, cred.user.emailVerified)) {
          onAuthSuccess?.();
          onClose();
        } else if (isListedAdminEmail(cred.user.email) && !cred.user.emailVerified) {
          setInfo('Falta apenas confirmar o e-mail administrativo para liberar o painel.');
        } else {
          onAuthSuccess?.();
          onClose();
        }
      } else {
        await registerWithEmail(cleanEmail, password);
        setError('');
        onAuthSuccess?.();
      }
    } catch (err) {
      if (emailAction === 'signup') {
        onPrepareSignupProfile?.({ firstName: '', lastName: '', phone: '', birthDate: '' });
      }
      setError(translateAuthError(err));
    } finally {
      setBusy(false);
    }
  };

  const handleResetPassword = async () => {
    setError('');
    setInfo('');
    const clean = email.trim();
    if (!clean || !clean.includes('@')) {
      setError('Digite seu e-mail no campo acima para receber o link de nova senha.');
      return;
    }
    setBusy(true);
    try {
      await sendPasswordReset(clean);
      setInfo(
        `Enviamos um link para redefinir a senha para ${clean}. Confira também a caixa de spam.`
      );
    } catch (err) {
      setError(translateAuthError(err));
    } finally {
      setBusy(false);
    }
  };

  const handleResendAdminVerification = async () => {
    if (!unverifiedAdminUser) return;
    setError('');
    setInfo('');
    setBusy(true);
    try {
      await sendVerificationEmail(unverifiedAdminUser);
      setInfo(
        `Link de confirmação enviado para ${unverifiedAdminUser.email}. Abra seu e-mail, clique no link e toque em "Já confirmei".`
      );
    } catch (err) {
      setError(translateAuthError(err));
    } finally {
      setBusy(false);
    }
  };

  const handleCheckAdminVerified = async () => {
    if (!unverifiedAdminUser) return;
    setError('');
    setInfo('');
    setBusy(true);
    try {
      await unverifiedAdminUser.reload();
      await unverifiedAdminUser.getIdToken(true);
      if (isAdminEmail(unverifiedAdminUser.email, unverifiedAdminUser.emailVerified)) {
        onAdminVerified?.();
        onClose();
      } else {
        setError(
          'Ainda não identificamos a confirmação. Clique no link enviado ao seu e-mail e tente novamente.'
        );
      }
    } catch (err) {
      setError(translateAuthError(err));
    } finally {
      setBusy(false);
    }
  };

  const handleCompleteProfile = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!needsClientProfile) return;
    setError('');

    const cleanFirst = cliFirstName.trim();
    const cleanLast = cliLastName.trim();
    const fullName = `${cleanFirst} ${cleanLast}`.trim();
    const digits = normalizePhone(cliPhone);

    if (cleanFirst.length < 2) {
      setError('Informe seu nome.');
      return;
    }
    if (cleanLast.length < 2) {
      setError('Informe seu sobrenome.');
      return;
    }
    if (!cliBirthDate) {
      setError('Informe sua data de nascimento.');
      return;
    }
    if (digits.length < 10 || digits.length > 15) {
      setError('Informe um telefone/WhatsApp válido com DDD (10 a 15 dígitos).');
      return;
    }

    setBusy(true);
    try {
      await onCompleteClientProfile(
        {
          id: needsClientProfile.uid,
          name: fullName,
          birthDate: cliBirthDate,
          phone: digits,
          address: '',
          savedAddresses: [],
          createdAt: new Date().toISOString(),
        },
        needsClientProfile.uid,
        needsClientProfile.email
      );
      onAuthSuccess?.();
      onClose();
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err);
      if (msg.toLowerCase().includes('permission') || msg.toLowerCase().includes('already')) {
        setError('Este número de telefone já está cadastrado em outra conta.');
      } else {
        setError('Erro ao salvar seu cadastro. Confira os dados e tente novamente.');
      }
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/75 backdrop-blur-sm p-0 sm:p-4">
      <div className="app-surface w-full sm:max-w-md rounded-t-3xl sm:rounded-3xl p-5 sm:p-7 max-h-[92vh] overflow-y-auto shadow-2xl space-y-5">
        <div className="w-10 h-1.5 rounded-full bg-slate-500/40 mx-auto sm:hidden" />

        <div className="flex items-start justify-between gap-4">
          <div>
            <h2 className="text-2xl font-extrabold title-cyan">
              {unverifiedAdminUser
                ? 'Confirme seu e-mail'
                : needsClientProfile
                ? 'Complete seu Cadastro'
                : emailAction === 'login'
                ? 'Entrar na sua conta'
                : 'Criar sua conta'}
            </h2>
            <p className="text-xs sm:text-sm text-subtle mt-1">
              {unverifiedAdminUser
                ? `Para liberar o painel administrativo em ${unverifiedAdminUser.email}, confirme este e-mail uma única vez.`
                : needsClientProfile
                ? 'Preencha seus dados uma única vez para agendar seus serviços.'
                : reasonMessage || 'Acesse a Higelav para agendar ou acompanhar seus serviços.'}
            </p>
          </div>
          {!needsClientProfile && !unverifiedAdminUser && (
            <button
              type="button"
              onClick={onClose}
              className="min-w-[44px] min-h-[44px] rounded-2xl flex items-center justify-center hover:bg-slate-500/15 text-subtle shrink-0"
              aria-label="Fechar"
            >
              <X className="w-5 h-5" />
            </button>
          )}
        </div>

        {error && (
          <div className="flex items-start gap-2 p-3 rounded-2xl bg-red-500/15 border border-red-500/30 text-xs sm:text-sm text-red-400">
            <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
            <span>{error}</span>
          </div>
        )}

        {info && (
          <div className="flex items-start gap-2 p-3 rounded-2xl bg-emerald-500/15 border border-emerald-500/30 text-xs sm:text-sm text-emerald-300">
            <CheckCircle2 className="w-4 h-4 shrink-0 mt-0.5" />
            <span>{info}</span>
          </div>
        )}

        {unverifiedAdminUser ? (
          <div className="space-y-3">
            <button
              type="button"
              disabled={busy}
              onClick={handleResendAdminVerification}
              className="w-full min-h-[48px] rounded-2xl bg-[#02AAFE] hover:bg-[#0296e0] text-white font-bold text-sm flex items-center justify-center gap-2 disabled:opacity-60"
            >
              <Mail className="w-4 h-4" />
              {busy ? 'Enviando...' : 'Enviar link de verificação'}
            </button>
            <button
              type="button"
              disabled={busy}
              onClick={handleCheckAdminVerified}
              className="w-full min-h-[48px] rounded-2xl bg-[#22C55E] hover:bg-[#16A34A] text-white font-bold text-sm flex items-center justify-center gap-2 disabled:opacity-60"
            >
              <RefreshCw className="w-4 h-4" />
              Já confirmei — entrar agora
            </button>
            <button
              type="button"
              disabled={busy}
              onClick={async () => {
                await logoutFirebase();
                onClose();
              }}
              className="w-full min-h-[44px] rounded-2xl app-surface text-body font-bold text-sm flex items-center justify-center gap-2 hover:opacity-80"
            >
              <LogOut className="w-4 h-4" />
              Sair
            </button>
          </div>
        ) : needsClientProfile ? (
          <form onSubmit={handleCompleteProfile} noValidate className="space-y-3.5">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-bold subtitle-green mb-1">Nome</label>
                <div className="relative">
                  <UserIcon className="w-4 h-4 text-quiet absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                  <input
                    type="text"
                    value={cliFirstName}
                    onChange={(e) => setCliFirstName(e.target.value)}
                    placeholder="Seu nome"
                    className="w-full min-h-[46px] pl-9 pr-3 rounded-2xl bg-slate-500/10 border app-border text-sm text-body focus:outline-none focus:ring-2 focus:ring-[#02AAFE]"
                  />
                </div>
              </div>
              <div>
                <label className="block text-xs font-bold subtitle-green mb-1">Sobrenome</label>
                <input
                  type="text"
                  value={cliLastName}
                  onChange={(e) => setCliLastName(e.target.value)}
                  placeholder="Seu sobrenome"
                  className="w-full min-h-[46px] px-4 rounded-2xl bg-slate-500/10 border app-border text-sm text-body focus:outline-none focus:ring-2 focus:ring-[#02AAFE]"
                />
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-bold subtitle-green mb-1">Telefone / WhatsApp</label>
                <div className="relative">
                  <Phone className="w-4 h-4 text-quiet absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                  <input
                    type="tel"
                    value={cliPhone}
                    onChange={(e) => setCliPhone(e.target.value)}
                    placeholder="11999999999"
                    className="w-full min-h-[46px] pl-9 pr-3 rounded-2xl bg-slate-500/10 border app-border text-sm text-body focus:outline-none focus:ring-2 focus:ring-[#02AAFE]"
                  />
                </div>
              </div>
              <div>
                <label className="block text-xs font-bold subtitle-green mb-1">Data de nascimento</label>
                <div className="relative">
                  <Calendar className="w-4 h-4 text-quiet absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                  <input
                    type="date"
                    value={cliBirthDate}
                    onChange={(e) => setCliBirthDate(e.target.value)}
                    className="w-full min-h-[46px] pl-9 pr-3 rounded-2xl bg-slate-500/10 border app-border text-sm text-body focus:outline-none focus:ring-2 focus:ring-[#02AAFE]"
                  />
                </div>
              </div>
            </div>

            <p className="text-[11px] text-quiet leading-relaxed">
              Seus endereços de atendimento poderão ser cadastrados e salvos direto na hora de agendar.
            </p>

            <button
              type="submit"
              disabled={busy}
              className="w-full min-h-[48px] rounded-2xl bg-[#02AAFE] hover:bg-[#0296e0] text-white font-bold text-sm flex items-center justify-center gap-2 disabled:opacity-60"
            >
              <UserCheck className="w-4 h-4" />
              {busy ? 'Salvando...' : 'Finalizar Cadastro'}
            </button>
          </form>
        ) : (
          <div className="space-y-4">
            <form onSubmit={handleEmailAuth} noValidate className="space-y-3.5">
              {emailAction === 'signup' && (
                <>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <div>
                      <label className="block text-xs font-bold subtitle-green mb-1">Nome</label>
                      <div className="relative">
                        <UserIcon className="w-4 h-4 text-quiet absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                        <input
                          type="text"
                          value={firstName}
                          onChange={(e) => setFirstName(e.target.value)}
                          placeholder="Seu nome"
                          className="w-full min-h-[46px] pl-9 pr-3 rounded-2xl bg-slate-500/10 border app-border text-sm text-body focus:outline-none focus:ring-2 focus:ring-[#02AAFE]"
                        />
                      </div>
                    </div>
                    <div>
                      <label className="block text-xs font-bold subtitle-green mb-1">Sobrenome</label>
                      <input
                        type="text"
                        value={lastName}
                        onChange={(e) => setLastName(e.target.value)}
                        placeholder="Seu sobrenome"
                        className="w-full min-h-[46px] px-4 rounded-2xl bg-slate-500/10 border app-border text-sm text-body focus:outline-none focus:ring-2 focus:ring-[#02AAFE]"
                      />
                    </div>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <div>
                      <label className="block text-xs font-bold subtitle-green mb-1">Telefone / WhatsApp</label>
                      <div className="relative">
                        <Phone className="w-4 h-4 text-quiet absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                        <input
                          type="tel"
                          value={signupPhone}
                          onChange={(e) => setSignupPhone(e.target.value)}
                          placeholder="11999999999"
                          className="w-full min-h-[46px] pl-9 pr-3 rounded-2xl bg-slate-500/10 border app-border text-sm text-body focus:outline-none focus:ring-2 focus:ring-[#02AAFE]"
                        />
                      </div>
                    </div>
                    <div>
                      <label className="block text-xs font-bold subtitle-green mb-1">Data de nascimento</label>
                      <div className="relative">
                        <Calendar className="w-4 h-4 text-quiet absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                        <input
                          type="date"
                          value={signupBirthDate}
                          onChange={(e) => setSignupBirthDate(e.target.value)}
                          className="w-full min-h-[46px] pl-9 pr-3 rounded-2xl bg-slate-500/10 border app-border text-sm text-body focus:outline-none focus:ring-2 focus:ring-[#02AAFE]"
                        />
                      </div>
                    </div>
                  </div>
                </>
              )}

              <div>
                <label className="block text-xs font-bold text-subtle mb-1">E-mail</label>
                <div className="relative">
                  <Mail className="w-4 h-4 text-quiet absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                  <input
                    type="email"
                    autoComplete="email"
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    placeholder="seuemail@exemplo.com"
                    className="w-full min-h-[48px] pl-10 pr-4 rounded-2xl bg-slate-500/10 border app-border text-sm text-body focus:outline-none focus:ring-2 focus:ring-[#02AAFE]"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-bold text-subtle mb-1">Senha</label>
                <div className="relative">
                  <Lock className="w-4 h-4 text-quiet absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                  <input
                    type={showPassword ? 'text' : 'password'}
                    autoComplete={emailAction === 'login' ? 'current-password' : 'new-password'}
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    placeholder={emailAction === 'login' ? 'Digite sua senha' : 'Mínimo 6 caracteres'}
                    className="w-full min-h-[48px] pl-10 pr-12 rounded-2xl bg-slate-500/10 border app-border text-sm text-body focus:outline-none focus:ring-2 focus:ring-[#02AAFE]"
                  />
                  <button
                    type="button"
                    onClick={() => setShowPassword((v) => !v)}
                    className="w-10 h-10 flex items-center justify-center text-quiet hover:text-body absolute right-1.5 top-1/2 -translate-y-1/2 rounded-xl"
                    aria-label={showPassword ? 'Ocultar senha' : 'Mostrar senha'}
                  >
                    {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                  </button>
                </div>
              </div>

              {emailAction === 'login' && (
                <div className="flex justify-end -mt-1">
                  <button
                    type="button"
                    disabled={busy}
                    onClick={handleResetPassword}
                    className="text-xs font-bold title-cyan hover:underline disabled:opacity-60"
                  >
                    Esqueci minha senha
                  </button>
                </div>
              )}

              <button
                type="submit"
                disabled={busy}
                className="w-full min-h-[50px] rounded-2xl bg-[#02AAFE] hover:bg-[#0296e0] text-white font-bold text-sm flex items-center justify-center gap-2 transition-colors disabled:opacity-60"
              >
                <LogIn className="w-4 h-4" />
                {busy ? 'Aguarde...' : emailAction === 'login' ? 'Entrar' : 'Criar conta'}
              </button>
            </form>

            <div className="flex items-center gap-3 text-xs text-quiet">
              <div className="flex-1 h-px bg-slate-500/25" />
              <span>ou</span>
              <div className="flex-1 h-px bg-slate-500/25" />
            </div>

            <button
              type="button"
              disabled={busy}
              onClick={handleGoogle}
              className="w-full min-h-[50px] px-5 rounded-2xl bg-white hover:bg-slate-100 text-slate-900 border border-slate-200 font-bold text-sm flex items-center justify-center gap-2.5 transition-colors disabled:opacity-60"
            >
              <svg className="w-5 h-5 shrink-0" viewBox="0 0 24 24" aria-hidden="true">
                <path
                  fill="#4285F4"
                  d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92c-.26 1.37-1.04 2.53-2.21 3.31v2.77h3.57c2.08-1.92 3.28-4.74 3.28-8.09z"
                />
                <path
                  fill="#34A853"
                  d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84C3.99 20.53 7.7 23 12 23z"
                />
                <path
                  fill="#FBBC05"
                  d="M5.84 14.09c-.22-.66-.35-1.36-.35-2.09s.13-1.43.35-2.09V7.07H2.18C1.43 8.55 1 10.22 1 12s.43 3.45 1.18 4.93l2.85-2.22.81-.62z"
                />
                <path
                  fill="#EA4335"
                  d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.07l3.66 2.84c.87-2.6 3.3-4.53 6.16-4.53z"
                />
              </svg>
              <span>{busy ? 'Conectando...' : 'Continuar com Google'}</span>
            </button>

            <div className="text-center text-xs sm:text-sm text-subtle">
              {emailAction === 'login' ? (
                <>
                  Não tem uma conta?{' '}
                  <button
                    type="button"
                    onClick={() => {
                      setEmailAction('signup');
                      setError('');
                      setInfo('');
                    }}
                    className="font-bold title-cyan hover:underline"
                  >
                    Cadastre-se
                  </button>
                </>
              ) : (
                <>
                  Já tem uma conta?{' '}
                  <button
                    type="button"
                    onClick={() => {
                      setEmailAction('login');
                      setError('');
                      setInfo('');
                    }}
                    className="font-bold title-cyan hover:underline"
                  >
                    Entrar
                  </button>
                </>
              )}
            </div>

            <div className="pt-3 border-t app-border text-[11px] text-quiet flex items-start gap-2 leading-relaxed">
              <ShieldCheck className="w-4 h-4 subtitle-green shrink-0 mt-0.5" />
              <span>
                Seus dados são privados. Contas de cliente veem apenas os próprios agendamentos; o painel administrativo é liberado exclusivamente para as contas autorizadas da <strong className="text-subtle">Hig&amp;lav</strong>.
              </span>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
