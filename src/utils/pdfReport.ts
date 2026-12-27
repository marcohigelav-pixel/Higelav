import jsPDF from 'jspdf';
import autoTable from 'jspdf-autotable';
import { AppointmentRecord, CompanyProfile } from '../types';
import { formatCurrency, formatDateBR } from './format';

async function loadImageAsDataUrl(src: string): Promise<string | null> {
  if (!src) return null;
  if (src.startsWith('data:image/')) return src;

  return new Promise((resolve) => {
    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.onload = () => {
      try {
        const canvas = document.createElement('canvas');
        const size = Math.min(img.naturalWidth || 200, img.naturalHeight || 200);
        const sx = ((img.naturalWidth || size) - size) / 2;
        const sy = ((img.naturalHeight || size) - size) / 2;
        canvas.width = size;
        canvas.height = size;
        const ctx = canvas.getContext('2d');
        if (!ctx) {
          resolve(null);
          return;
        }
        ctx.fillStyle = '#FFFFFF';
        ctx.fillRect(0, 0, size, size);
        ctx.save();
        ctx.beginPath();
        ctx.arc(size / 2, size / 2, size * 0.48, 0, Math.PI * 2);
        ctx.closePath();
        ctx.clip();
        ctx.drawImage(img, sx, sy, size, size, 0, 0, size, size);
        ctx.restore();
        resolve(canvas.toDataURL('image/jpeg', 0.92));
      } catch {
        resolve(null);
      }
    };
    img.onerror = () => resolve(null);
    img.src = src;
  });
}

export interface PdfReportParams {
  profile: CompanyProfile;
  appointments: AppointmentRecord[];
  startDate: string;
  endDate: string;
  clientLabel: string; // "Todos os clientes" or client name
}

export async function generateFinancialPdf(params: PdfReportParams): Promise<void> {
  const { profile, appointments, startDate, endDate, clientLabel } = params;
  const doc = new jsPDF({ orientation: 'portrait', unit: 'mm', format: 'a4' });
  const pageWidth = doc.internal.pageSize.getWidth();
  const pageHeight = doc.internal.pageSize.getHeight();
  const margin = 14;

  const active = appointments.filter((a) => a.status !== 'cancelado');
  const received = active
    .filter((a) => a.paymentStatus === 'pago')
    .reduce((sum, a) => sum + a.totalAmount, 0);
  const pending = active
    .filter((a) => a.paymentStatus === 'pendente')
    .reduce((sum, a) => sum + a.totalAmount, 0);
  const total = received + pending;

  // Header band
  doc.setFillColor(10, 12, 16);
  doc.rect(0, 0, pageWidth, 34, 'F');

  doc.setTextColor(2, 170, 254); // #02AAFE
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(18);
  doc.text('Relatório Financeiro', margin, 15);

  doc.setTextColor(124, 232, 158); // light green
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(11);
  doc.text(profile.companyName || 'Higelav', margin, 23);

  doc.setTextColor(220, 226, 232);
  doc.setFontSize(9);
  const emittedText = `Emitido em ${new Date().toLocaleDateString('pt-BR')} às ${new Date().toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' })}`;
  doc.text(emittedText, pageWidth - margin, 15, { align: 'right' });
  doc.text(`Período: ${formatDateBR(startDate)} até ${formatDateBR(endDate)}`, pageWidth - margin, 22, { align: 'right' });
  doc.text(`Filtro: ${clientLabel}`, pageWidth - margin, 28, { align: 'right' });

  // KPI cards row
  const cardGap = 4;
  const cardWidth = (pageWidth - margin * 2 - cardGap * 2) / 3;
  const cardY = 42;
  const cardH = 22;

  const drawKpi = (x: number, label: string, val: string, r: number, g: number, b: number) => {
    doc.setFillColor(244, 247, 249);
    doc.roundedRect(x, cardY, cardWidth, cardH, 3, 3, 'F');
    doc.setDrawColor(226, 232, 240);
    doc.roundedRect(x, cardY, cardWidth, cardH, 3, 3, 'S');
    doc.setTextColor(100, 116, 139);
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(8.5);
    doc.text(label, x + 5, cardY + 8);
    doc.setTextColor(r, g, b);
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(13);
    doc.text(val, x + 5, cardY + 16.5);
  };

  drawKpi(margin, 'Recebidos', formatCurrency(received), 22, 163, 74);
  drawKpi(margin + cardWidth + cardGap, 'A Receber', formatCurrency(pending), 2, 132, 199);
  drawKpi(margin + (cardWidth + cardGap) * 2, 'Total Geral', formatCurrency(total), 15, 23, 42);

  // Appointments table
  const sorted = [...active].sort((a, b) =>
    `${a.date} ${a.startTime}`.localeCompare(`${b.date} ${b.startTime}`)
  );

  const tableRows = sorted.map((item) => [
    `${formatDateBR(item.date)}\n${item.startTime} - ${item.endTime}`,
    item.clientName,
    item.services.map((s) => s.name).join(', '),
    item.paymentCategory === 'parcelado'
      ? `${item.paymentMethodName}\n(${item.installments}x de ${formatCurrency(item.installmentValue)})`
      : item.paymentMethodName,
    item.paymentStatus === 'pago' ? 'Pago' : 'A receber',
    formatCurrency(item.totalAmount),
  ]);

  autoTable(doc, {
    startY: 72,
    head: [['Data / Horário', 'Cliente', 'Serviços', 'Pagamento', 'Status', 'Valor']],
    body: tableRows.length > 0 ? tableRows : [['—', 'Nenhum registro neste período', '—', '—', '—', 'R$ 0,00']],
    theme: 'striped',
    margin: { left: margin, right: margin, bottom: 38 },
    styles: {
      font: 'helvetica',
      fontSize: 8.5,
      cellPadding: 3,
      textColor: [15, 23, 42],
      valign: 'middle',
    },
    headStyles: {
      fillColor: [2, 170, 254],
      textColor: [255, 255, 255],
      fontStyle: 'bold',
    },
    alternateRowStyles: {
      fillColor: [248, 250, 252],
    },
    columnStyles: {
      0: { cellWidth: 26 },
      1: { cellWidth: 32 },
      2: { cellWidth: 46 },
      3: { cellWidth: 34 },
      4: { cellWidth: 19 },
      5: { cellWidth: 25, halign: 'right' },
    },
    didParseCell: (data) => {
      if (data.section === 'body' && data.column.index === 4) {
        const text = String(data.cell.raw);
        if (text === 'Pago') {
          data.cell.styles.textColor = [22, 163, 74];
          data.cell.styles.fontStyle = 'bold';
        } else if (text === 'A receber') {
          data.cell.styles.textColor = [2, 132, 199];
          data.cell.styles.fontStyle = 'bold';
        }
      }
    },
  });

  // Footer with company logo at the bottom of EVERY page
  const logoDataUrl = await loadImageAsDataUrl(profile.logoUrl);
  const pageCount = doc.getNumberOfPages();

  for (let i = 1; i <= pageCount; i++) {
    doc.setPage(i);
    const footerTopY = pageHeight - 30;
    doc.setDrawColor(226, 232, 240);
    doc.line(margin, footerTopY, pageWidth - margin, footerTopY);

    if (logoDataUrl) {
      try {
        doc.addImage(logoDataUrl, 'JPEG', margin, footerTopY + 3, 20, 20);
      } catch {
        // Skip image if unsupported format
      }
    }

    const textX = logoDataUrl ? margin + 25 : margin;
    doc.setTextColor(15, 23, 42);
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(10);
    doc.text(profile.companyName || 'Higelav', textX, footerTopY + 9);

    doc.setTextColor(100, 116, 139);
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(8.2);
    doc.text(`${profile.ownerName} · WhatsApp: ${profile.whatsapp}`, textX, footerTopY + 14.5);
    if (profile.address) {
      doc.text(profile.address, textX, footerTopY + 19.5);
    }

    doc.setTextColor(148, 163, 184);
    doc.setFontSize(8);
    doc.text(`Página ${i} de ${pageCount}`, pageWidth - margin, footerTopY + 19.5, { align: 'right' });
  }

  const safeClient = clientLabel === 'Todos os clientes' ? 'geral' : clientLabel.toLowerCase().replace(/[^a-z0-9]+/g, '-');
  doc.save(`relatorio-financeiro-${safeClient}-${startDate}-a-${endDate}.pdf`);
}
