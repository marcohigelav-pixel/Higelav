import QRCode from 'qrcode';
import { PixKeyType } from '../types';

function formatTLV(id: string, value: string): string {
  const len = String(value.length).padStart(2, '0');
  return `${id}${len}${value}`;
}

function sanitizeAscii(text: string, maxLen: number): string {
  return text
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-zA-Z0-9 .\-&]/g, '')
    .trim()
    .toUpperCase()
    .slice(0, maxLen);
}

function computeCrc16Ccitt(payload: string): string {
  let crc = 0xffff;
  for (let i = 0; i < payload.length; i++) {
    crc ^= payload.charCodeAt(i) << 8;
    for (let j = 0; j < 8; j++) {
      if ((crc & 0x8000) !== 0) {
        crc = ((crc << 1) ^ 0x1021) & 0xffff;
      } else {
        crc = (crc << 1) & 0xffff;
      }
    }
  }
  return crc.toString(16).toUpperCase().padStart(4, '0');
}

export function normalizePixKey(key: string, type: PixKeyType = 'telefone'): string {
  const raw = key.trim();
  if (!raw) return '';
  if (type === 'telefone') {
    const digits = raw.replace(/\D/g, '');
    if (digits.length === 10 || digits.length === 11) return `+55${digits}`;
    if ((digits.length === 12 || digits.length === 13) && digits.startsWith('55')) return `+${digits}`;
    return raw.startsWith('+') ? raw : `+${digits}`;
  }
  if (type === 'cpf' || type === 'cnpj') {
    return raw.replace(/\D/g, '');
  }
  if (type === 'email') {
    return raw.toLowerCase();
  }
  return raw;
}

export function buildPixBrCode(params: {
  pixKey: string;
  pixKeyType?: PixKeyType;
  merchantName?: string;
  merchantCity?: string;
  amount: number;
  txid?: string;
}): string {
  const key = normalizePixKey(params.pixKey, params.pixKeyType);
  if (!key) return '';

  const name = sanitizeAscii(params.merchantName || 'HIGELAV', 25) || 'HIGELAV';
  const city = sanitizeAscii(params.merchantCity || 'SAO PAULO', 15) || 'SAO PAULO';
  const safeTxid = (params.txid || '***').replace(/[^a-zA-Z0-9]/g, '').slice(0, 25) || '***';
  const amountNum = Number.isFinite(params.amount) && params.amount > 0 ? params.amount : 0;

  const merchantAccount =
    formatTLV('00', 'br.gov.bcb.pix') + formatTLV('01', key);

  const additionalData = formatTLV('05', safeTxid);

  let payload =
    formatTLV('00', '01') +
    formatTLV('26', merchantAccount) +
    formatTLV('52', '0000') +
    formatTLV('53', '986');

  if (amountNum > 0) {
    payload += formatTLV('54', amountNum.toFixed(2));
  }

  payload +=
    formatTLV('58', 'BR') +
    formatTLV('59', name) +
    formatTLV('60', city) +
    formatTLV('62', additionalData) +
    '6304';

  const crc = computeCrc16Ccitt(payload);
  return `${payload}${crc}`;
}

export async function generatePixQrDataUrl(brCode: string): Promise<string> {
  if (!brCode) return '';
  return QRCode.toDataURL(brCode, {
    width: 260,
    margin: 2,
    errorCorrectionLevel: 'M',
    color: {
      dark: '#000000',
      light: '#FFFFFF',
    },
  });
}

export function calculateDepositAmount(total: number, percent: number): number {
  const p = Number.isFinite(percent) ? Math.max(0, Math.min(100, percent)) : 0;
  if (p <= 0 || !Number.isFinite(total) || total <= 0) return 0;
  return Number(((total * p) / 100).toFixed(2));
}
