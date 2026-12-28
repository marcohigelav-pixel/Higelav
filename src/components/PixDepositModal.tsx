import { useEffect, useMemo, useState } from 'react';
import {
  Check,
  CheckCircle2,
  Clock,
  Copy,
  Loader2,
  MessageCircle,
  QrCode,
  ShieldCheck,
  X,
} from 'lucide-react';
import { AppointmentRecord, CompanyProfile } from '../types';
import {
  buildWhatsAppUrl,
  formatCurrency,
  formatDateBR,
  formatPhoneDisplay,
} from '../utils/format';
import { buildPixBrCode, generatePixQrDataUrl } from '../utils/pix';

interface PixDepositModalProps {
  isOpen: boolean;
  appointment: AppointmentRecord | null;
  profile: CompanyProfile;
  onClose: () => void;
}

const PIX_KEY_LABELS: Record<string, string> = {
  telefone: 'Telefone / Celular',
  cpf: 'CPF',
  cnpj: 'CNPJ',
  email: 'E-mail',
  aleatoria: 'Chave aleatória',
};

export function PixDepositModal({
  isOpen,
  appointment,
  profile,
  onClose,
}: PixDepositModalProps) {
  const [qrDataUrl, setQrDataUrl] = useState('');
  const [qrLoading, setQrLoading] = useState(false);
  const [copiedCode, setCopiedCode] = useState(false);
  const [copiedKey, setCopiedKey] = useState(false);

  const needsDeposit = Boolean(
    appointment &&
      appointment.status === 'aguardando_sinal' &&
      !appointment.depositPaid &&
      (appointment.depositAmount || 0) > 0 &&
      profile.pixKey?.trim()
  );

  const depositAmount = appointment?.depositAmount || 0;
  const depositPercent = appointment?.depositPercent || profile.depositPercent || 0;

  const brCode = useMemo(() => {
    if (!needsDeposit || !appointment || !profile.pixKey?.trim()) return '';
    return buildPixBrCode({
      pixKey: profile.pixKey,
      pixKeyType: profile.pixKeyType || 'telefone',
      merchantName: profile.pixRecipientName || profile.companyName || 'Higelav',
      merchantCity: profile.pixCity || 'Sao Paulo',
      amount: depositAmount,
      txid: appointment.id.replace(/[^a-zA-Z0-9]/g, '').slice(0, 25),
    });
  }, [needsDeposit, appointment, profile, depositAmount]);

  useEffect(() => {
    let cancelled = false;
    if (!isOpen || !brCode) {
      setQrDataUrl('');
      setQrLoading(false);
      return;
    }
    setQrLoading(true);
    generatePixQrDataUrl(brCode)
      .then((url) => {
        if (!cancelled) setQrDataUrl(url);
      })
      .catch(() => {
        if (!cancelled) setQrDataUrl('');
      })
      .finally(() => {
        if (!cancelled) setQrLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [isOpen, brCode]);

  if (!isOpen || !appointment) return null;

  const servicesLabel = appointment.services.map((s) => s.name).join(' + ');
  const remainingAmount = Math.max(0, Number((appointment.totalAmount - depositAmount).toFixed(2)));

  const whatsappMessage = needsDeposit
    ? [
        `Olá ${profile.ownerName}! Acabei de solicitar um agendamento na ${profile.companyName} e estou enviando o comprovante do sinal via Pix:`,
        '',
        `*Cliente:* ${appointment.clientName}`,
        `*Telefone:* ${formatPhoneDisplay(appointment.clientPhone)}`,
        `*Serviço(s):* ${servicesLabel}`,
        `*Data:* ${formatDateBR(appointment.date)}`,
        `*Horário:* ${appointment.startTime} às ${appointment.endTime}`,
        appointment.serviceAddress ? `*Endereço:* ${appointment.serviceAddress}` : '',
        `*Valor total:* ${formatCurrency(appointment.totalAmount)}`,
        `*Sinal (${depositPercent}%):* ${formatCurrency(depositAmount)}`,
        `*Chave Pix:* ${profile.pixKey}`,
        `*Restante no atendimento:* ${formatCurrency(remainingAmount)}`,
        appointment.notes ? `*Obs.:* ${appointment.notes}` : '',
        '',
        'Segue o comprovante anexo para confirmar meu horário!',
      ]
        .filter(Boolean)
        .join('\n')
    : [
        `Olá ${profile.ownerName}! Acabei de confirmar um novo agendamento na ${profile.companyName}:`,
        '',
        `*Cliente:* ${appointment.clientName}`,
        `*Telefone:* ${formatPhoneDisplay(appointment.clientPhone)}`,
        `*Serviço(s):* ${servicesLabel}`,
        `*Data:* ${formatDateBR(appointment.date)}`,
        `*Horário:* ${appointment.startTime} às ${appointment.endTime}`,
        appointment.serviceAddress ? `*Endereço:* ${appointment.serviceAddress}` : '',
        `*Valor total:* ${formatCurrency(appointment.totalAmount)}`,
        `*Pagamento:* ${
          appointment.paymentCategory === 'parcelado'
            ? `${appointment.paymentMethodName} (${appointment.installments}x de ${formatCurrency(appointment.installmentValue)})`
            : appointment.paymentMethodName
        }`,
        appointment.notes ? `*Obs.:* ${appointment.notes}` : '',
      ]
        .filter(Boolean)
        .join('\n');

  const whatsappUrl = buildWhatsAppUrl(profile.whatsapp, whatsappMessage);

  const handleCopy = async (text: string, target: 'code' | 'key') => {
    try {
      await navigator.clipboard.writeText(text);
    } catch {
      const textarea = document.createElement('textarea');
      textarea.value = text;
      textarea.style.position = 'fixed';
      textarea.style.opacity = '0';
      document.body.appendChild(textarea);
      textarea.select();
      document.execCommand('copy');
      document.body.removeChild(textarea);
    }
    if (target === 'code') {
      setCopiedCode(true);
      window.setTimeout(() => setCopiedCode(false), 2500);
    } else {
      setCopiedKey(true);
      window.setTimeout(() => setCopiedKey(false), 2500);
    }
  };

  const negotiateMessage = [
    `Olá ${profile.ownerName}! Gostaria de conversar sobre o valor e a forma de pagamento do meu pré-agendamento na ${profile.companyName}:`,
    '',
    `*Cliente:* ${appointment.clientName}`,
    `*Telefone:* ${formatPhoneDisplay(appointment.clientPhone)}`,
    `*Serviço(s):* ${servicesLabel}`,
    `*Data:* ${formatDateBR(appointment.date)}`,
    `*Horário:* ${appointment.startTime} às ${appointment.endTime}`,
    appointment.serviceAddress ? `*Endereço:* ${appointment.serviceAddress}` : '',
    `*Valor total:* ${formatCurrency(appointment.totalAmount)}`,
    depositAmount > 0 ? `*Sinal (${depositPercent}%):* ${formatCurrency(depositAmount)}` : '',
    '',
    'Podemos negociar as condições de pagamento?',
  ]
    .filter(Boolean)
    .join('\n');

  const negotiateWhatsappUrl = buildWhatsAppUrl(profile.whatsapp, negotiateMessage);

  return (
    <div
      className="fixed inset-0 z-[70] flex items-end sm:items-center justify-center bg-black/80 backdrop-blur-sm p-0 sm:p-4"
      onClick={onClose}
    >
      <div
        className="app-surface w-full sm:max-w-md rounded-t-3xl sm:rounded-3xl max-h-[92vh] flex flex-col overflow-hidden shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="px-5 pt-3 pb-4 sm:p-6 border-b app-border shrink-0">
          <div className="w-10 h-1.5 rounded-full bg-slate-500/40 mx-auto mb-3 sm:hidden" />
          <div className="flex items-start justify-between gap-3">
            <div className="min-w-0">
              <div className="flex items-center gap-2">
                {needsDeposit ? (
                  <Clock className="w-5 h-5 text-amber-400 shrink-0" />
                ) : (
                  <CheckCircle2 className="w-5 h-5 subtitle-green shrink-0" />
                )}
                <h2 className="text-lg sm:text-xl font-extrabold title-cyan">
                  {needsDeposit ? 'Pague o sinal via Pix' : 'Agendamento registrado!'}
                </h2>
              </div>
              <p className="text-xs text-subtle mt-1">
                {needsDeposit
                  ? 'Seu horário já está pré-reservado. Pague o sinal e envie o comprovante ou converse conosco para negociar.'
                  : 'Avise a equipe pelo WhatsApp para agilizar seu atendimento.'}
              </p>
            </div>
            <button
              type="button"
              onClick={onClose}
              className="min-w-[40px] min-h-[40px] rounded-2xl flex items-center justify-center hover:bg-slate-500/15 text-subtle shrink-0"
              aria-label="Fechar"
            >
              <X className="w-5 h-5" />
            </button>
          </div>
        </div>

        {/* Scrollable Content */}
        <div className="flex-1 overflow-y-auto p-5 sm:p-6 space-y-4">
          {/* Summary */}
          <div className="p-4 rounded-2xl bg-slate-500/10 border app-border space-y-1.5 text-xs">
            <div className="flex justify-between gap-2">
              <span className="text-subtle">Data e horário</span>
              <span className="font-bold text-body tabular">
                {formatDateBR(appointment.date)} · {appointment.startTime}–{appointment.endTime}
              </span>
            </div>
            <div className="flex justify-between gap-2">
              <span className="text-subtle">Serviço(s)</span>
              <span className="font-bold text-body text-right">{servicesLabel}</span>
            </div>
            <div className="flex justify-between gap-2">
              <span className="text-subtle">Valor total</span>
              <span className="font-bold text-body tabular">{formatCurrency(appointment.totalAmount)}</span>
            </div>
            {needsDeposit && (
              <>
                <div className="flex justify-between gap-2 pt-2 mt-1 border-t app-border text-sm">
                  <span className="font-bold text-amber-400">
                    Sinal para confirmar ({depositPercent}%)
                  </span>
                  <span className="font-extrabold text-amber-400 tabular">
                    {formatCurrency(depositAmount)}
                  </span>
                </div>
                <div className="flex justify-between gap-2">
                  <span className="text-quiet">Restante no atendimento</span>
                  <span className="font-semibold text-subtle tabular">
                    {formatCurrency(remainingAmount)}
                  </span>
                </div>
              </>
            )}
          </div>

          {needsDeposit && (
            <>
              {/* QR Code */}
              <div className="flex flex-col items-center justify-center p-4 rounded-2xl bg-white text-black space-y-2 shadow-inner">
                {qrLoading ? (
                  <div className="w-[210px] h-[210px] flex items-center justify-center">
                    <Loader2 className="w-7 h-7 animate-spin text-[#02AAFE]" />
                  </div>
                ) : qrDataUrl ? (
                  <img
                    src={qrDataUrl}
                    alt="QR Code Pix do sinal"
                    className="w-[210px] h-[210px] object-contain"
                  />
                ) : (
                  <div className="w-[210px] h-[210px] flex flex-col items-center justify-center text-center text-xs text-slate-600 gap-2">
                    <QrCode className="w-10 h-10 text-slate-400" />
                    <span>Use o código Pix Copia e Cola ou a chave abaixo</span>
                  </div>
                )}
                <p className="text-[11px] font-bold text-slate-700 text-center">
                  Escaneie no app do seu banco · {formatCurrency(depositAmount)}
                </p>
              </div>

              {/* Copy Pix BR Code */}
              {brCode && (
                <button
                  type="button"
                  onClick={() => handleCopy(brCode, 'code')}
                  className={`w-full min-h-[48px] px-4 rounded-2xl font-bold text-sm flex items-center justify-center gap-2 transition-colors ${
                    copiedCode
                      ? 'bg-[#22C55E] text-white'
                      : 'bg-[#02AAFE] hover:bg-[#0296e0] text-white'
                  }`}
                >
                  {copiedCode ? <Check className="w-4 h-4" /> : <Copy className="w-4 h-4" />}
                  {copiedCode ? 'Código Pix copiado!' : 'Copiar Pix Copia e Cola'}
                </button>
              )}

              {/* Raw Key Fallback */}
              {profile.pixKey && (
                <div className="p-3.5 rounded-2xl bg-slate-500/10 border app-border flex items-center justify-between gap-2">
                  <div className="min-w-0">
                    <div className="text-[11px] text-quiet">
                      Chave Pix ({PIX_KEY_LABELS[profile.pixKeyType || 'telefone'] || 'Pix'})
                    </div>
                    <div className="text-xs font-bold text-body truncate">{profile.pixKey}</div>
                    {profile.pixRecipientName && (
                      <div className="text-[11px] text-subtle truncate">
                        Favorecido: {profile.pixRecipientName}
                      </div>
                    )}
                  </div>
                  <button
                    type="button"
                    onClick={() => handleCopy(profile.pixKey!, 'key')}
                    className="min-h-[38px] px-3 rounded-xl bg-slate-500/15 hover:bg-slate-500/25 text-xs font-bold text-body flex items-center gap-1.5 shrink-0"
                  >
                    {copiedKey ? (
                      <>
                        <Check className="w-3.5 h-3.5 subtitle-green" />
                        Copiado
                      </>
                    ) : (
                      <>
                        <Copy className="w-3.5 h-3.5" />
                        Copiar
                      </>
                    )}
                  </button>
                </div>
              )}

              <div className="flex items-start gap-2 text-[11px] text-subtle leading-relaxed">
                <ShieldCheck className="w-4 h-4 subtitle-green shrink-0 mt-0.5" />
                <span>
                  100% seguro e direto para a conta da {profile.companyName}, sem taxas de intermediários. Após conferir o Pix (ou combinar pelo WhatsApp), o administrador confirma seu agendamento.
                </span>
              </div>
            </>
          )}
        </div>

        {/* Footer Actions */}
        <div className="p-5 sm:p-6 pt-3 border-t app-border shrink-0 space-y-2.5 pb-safe">
          <a
            href={whatsappUrl}
            target="_blank"
            rel="noopener noreferrer"
            className="w-full min-h-[50px] px-4 rounded-2xl bg-[#22C55E] hover:bg-[#16A34A] text-white font-bold text-sm flex items-center justify-center gap-2 transition-colors shadow-lg"
          >
            <MessageCircle className="w-5 h-5" />
            {needsDeposit
              ? 'Enviar comprovante no WhatsApp'
              : `Avisar no WhatsApp da ${profile.companyName}`}
          </a>
          {needsDeposit && (
            <a
              href={negotiateWhatsappUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="w-full min-h-[46px] px-4 rounded-2xl bg-[#02AAFE]/15 hover:bg-[#02AAFE]/25 border border-[#02AAFE]/35 title-cyan font-bold text-sm flex items-center justify-center gap-2 transition-colors"
            >
              <MessageCircle className="w-4 h-4" />
              Converse conosco (negociar valor/pagamento)
            </a>
          )}
          <button
            type="button"
            onClick={onClose}
            className="w-full min-h-[44px] px-4 rounded-2xl bg-slate-500/15 hover:bg-slate-500/25 text-body font-bold text-sm transition-colors"
          >
            {needsDeposit ? 'Pagar depois (ver no Histórico)' : 'Fechar'}
          </button>
        </div>
      </div>
    </div>
  );
}
