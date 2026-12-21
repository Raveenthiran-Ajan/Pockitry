import { db, type Budget, type Category, type Investment, type Loan, type SavingsGoal, type Transaction } from './database';
import { seedDefaultCategories } from './seed';
import type { AppSettings, CurrencyCode, DateFormatOption } from '../hooks/useSettings';
import { formatDate, getMonthLabel, getTodayISO } from '../utils/formatters';

function blobToBase64(blob: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onloadend = () => {
      const result = typeof reader.result === 'string' ? reader.result : '';
      const idx = result.indexOf(',');
      resolve(idx >= 0 ? result.slice(idx + 1) : result);
    };
    reader.onerror = () => reject(reader.error ?? new Error('Failed to encode file'));
    reader.readAsDataURL(blob);
  });
}

async function saveExportedBlob(blob: Blob, filename: string, mimeType: string): Promise<string> {
  const capSave = (
    window as unknown as {
      Capacitor?: {
        Plugins?: {
          PockitryBars?: {
            saveFile?: (opts: {
              filename: string;
              mimeType: string;
              base64Data: string;
            }) => Promise<{ saved: boolean; filename: string }>;
          };
        };
      };
    }
  ).Capacitor?.Plugins?.PockitryBars?.saveFile;

  if (capSave) {
    const base64Data = await blobToBase64(blob);
    await capSave({ filename, mimeType, base64Data });
    return filename;
  }

  // On iOS Safari / iOS Home-Screen PWA, native Share Sheet ("Save to Files") is more reliable than <a download>
  const isIOS =
    /iPad|iPhone|iPod/.test(navigator.userAgent) ||
    (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
  if (isIOS && typeof navigator.share === 'function' && typeof File !== 'undefined') {
    try {
      const file = new File([blob], filename, { type: mimeType });
      if (!navigator.canShare || navigator.canShare({ files: [file] })) {
        await navigator.share({ files: [file], title: filename });
        return filename;
      }
    } catch (err) {
      if (err instanceof Error && err.name === 'AbortError') {
        return filename;
      }
      // Fall through to standard anchor download if share fails
    }
  }

  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 10000);
  return filename;
}

export async function exportTransactionsCSV(
  currency: CurrencyCode,
  dateFormat: DateFormatOption,
  startDate?: string,
  endDate?: string,
  reportLabel?: string,
): Promise<string> {
  const [transactions, categories, budgets, goals, investments, loans] = await Promise.all([
    db.transactions.toArray(),
    db.categories.toArray(),
    db.budgets.toArray(),
    db.goals.toArray(),
    db.investments.toArray(),
    db.loans.toArray(),
  ]);
  const catMap = new Map(categories.map((c) => [c.id, c.name]));
  const sorted = [...transactions]
    .filter((tx) => {
      if (startDate && tx.date < startDate) return false;
      if (endDate && tx.date > endDate) return false;
      return true;
    })
    .sort((a, b) => b.date.localeCompare(a.date));

  const resolvedLabel =
    reportLabel ||
    (startDate || endDate
      ? `${startDate ? formatDate(startDate, dateFormat) : 'Start'} - ${endDate ? formatDate(endDate, dateFormat) : 'Today'}`
      : 'All Transactions');

  const lines: string[] = [];
  lines.push(`"Pockitry Financial Report","Period: ${resolvedLabel.replace(/"/g, '""')}"`);
  lines.push(`"Generated: ${formatDate(getTodayISO(), dateFormat)}","Currency: ${currency}"`);
  lines.push('');
  lines.push(['Date', 'Type', 'Category', 'Amount', 'Currency', 'Description'].join(','));
  for (const tx of sorted) {
    lines.push([
      formatDate(tx.date, dateFormat),
      tx.type,
      catMap.get(tx.categoryId) ?? tx.categoryId,
      tx.amount.toFixed(2),
      currency,
      `"${(tx.note ?? '').replace(/"/g, '""')}"`,
    ].join(','));
  }

  if (budgets.length > 0) {
    lines.push('');
    lines.push('--- BUDGETS ---');
    lines.push(['Month', 'Category', 'Limit', 'Currency'].join(','));
    for (const b of budgets) {
      lines.push([
        b.month,
        b.categoryId === 'overall' ? 'Overall Monthly Budget' : (catMap.get(b.categoryId) ?? b.categoryId),
        b.limit.toFixed(2),
        currency,
      ].join(','));
    }
  }

  if (goals.length > 0) {
    lines.push('');
    lines.push('--- SAVINGS GOALS ---');
    lines.push(['Goal Name', 'Saved', 'Target', 'Progress %', 'Deadline', 'Currency'].join(','));
    for (const g of goals) {
      const pct = g.targetAmount > 0 ? ((g.currentAmount / g.targetAmount) * 100).toFixed(1) : '0.0';
      lines.push([
        `"${g.name.replace(/"/g, '""')}"`,
        g.currentAmount.toFixed(2),
        g.targetAmount.toFixed(2),
        pct,
        g.deadline ? formatDate(g.deadline, dateFormat) : '',
        currency,
      ].join(','));
    }
  }

  if (investments.length > 0) {
    lines.push('');
    lines.push('--- INVESTMENTS ---');
    lines.push([
      'Asset Type',
      'Asset Name',
      'Status',
      'Buy Date',
      'Buy Value',
      'Quantity',
      'Invested Amount',
      'Sale Date',
      'Sale Value',
      'Sold Quantity',
      'Sold Amount',
      'Profit / Loss',
      'Return %',
      'Currency',
      'Note',
    ].join(','));
    for (const inv of investments) {
      const hasSale = inv.sellShares !== undefined && inv.sellShares > 0 && inv.soldAmount !== undefined;
      const effSold = hasSale ? Math.min(inv.sellShares!, inv.buyShares > 0 ? inv.buyShares : inv.sellShares!) : 0;
      const costOfSold = hasSale ? (inv.buyShares > 0 ? (inv.investedAmount / inv.buyShares) * effSold : inv.investedAmount) : 0;
      const profit = hasSale ? inv.soldAmount! - costOfSold : 0;
      const retPct = hasSale && costOfSold > 0 ? (profit / costOfSold) * 100 : 0;
      const status = !hasSale ? 'Holding' : inv.buyShares - inv.sellShares! > 0 ? 'Partial' : 'Sold';
      const typeLabel = inv.assetType ? inv.assetType.charAt(0).toUpperCase() + inv.assetType.slice(1) : 'Shares';
      lines.push([
        typeLabel,
        `"${inv.shareName.replace(/"/g, '""')}"`,
        status,
        formatDate(inv.buyDate, dateFormat),
        inv.buyPrice.toFixed(2),
        String(inv.buyShares),
        inv.investedAmount.toFixed(2),
        inv.sellDate ? formatDate(inv.sellDate, dateFormat) : '',
        inv.sellPrice !== undefined ? inv.sellPrice.toFixed(2) : '',
        inv.sellShares !== undefined ? String(inv.sellShares) : '',
        inv.soldAmount !== undefined ? inv.soldAmount.toFixed(2) : '',
        hasSale ? profit.toFixed(2) : '',
        hasSale ? retPct.toFixed(2) : '',
        currency,
        `"${(inv.note ?? '').replace(/"/g, '""')}"`,
      ].join(','));
    }
  }

  if (loans.length > 0) {
    lines.push('');
    lines.push('--- LOANS ---');
    lines.push(['Type', 'Person / Bank', 'Total Amount', 'Paid Amount', 'Remaining', 'Start Date', 'Due Date', 'Currency', 'Note'].join(','));
    for (const loan of loans) {
      const remaining = Math.max(0, loan.totalAmount - loan.paidAmount);
      lines.push([
        loan.type === 'borrowed' ? 'Borrowed' : 'Lent',
        `"${loan.name.replace(/"/g, '""')}"`,
        loan.totalAmount.toFixed(2),
        loan.paidAmount.toFixed(2),
        remaining.toFixed(2),
        formatDate(loan.date, dateFormat),
        loan.dueDate ? formatDate(loan.dueDate, dateFormat) : '',
        currency,
        `"${(loan.note ?? '').replace(/"/g, '""')}"`,
      ].join(','));
    }
  }

  const csv = lines.join('\n');
  const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
  const suffix = startDate || endDate ? `${startDate || 'start'}_to_${endDate || 'end'}` : getTodayISO();
  return saveExportedBlob(blob, `pockitry-transactions-${suffix}.csv`, 'text/csv');
}

const WINANSI_SAFE_SYMBOLS: Partial<Record<CurrencyCode, string>> = {
  LKR: 'Rs.',
  USD: '$',
  GBP: '£',
  AUD: 'A$',
  CAD: 'C$',
  SGD: 'S$',
  NZD: 'NZ$',
  CHF: 'CHF',
  MYR: 'RM',
  ZAR: 'R',
  BRL: 'R$',
  IDR: 'Rp',
};

function formatPdfMoney(amount: number, currency: CurrencyCode): string {
  const abs = Math.abs(amount);
  const sign = amount < 0 ? '-' : '';
  const hasFraction = Math.round(abs * 100) % 100 !== 0;
  const num = abs.toLocaleString('en-US', {
    minimumFractionDigits: hasFraction ? 2 : 0,
    maximumFractionDigits: 2,
  });
  const prefix = WINANSI_SAFE_SYMBOLS[currency] ?? currency;
  return `${sign}${prefix} ${num}`;
}

const APP_LOGO_SVG = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 512 512" fill="none">
  <rect width="512" height="512" rx="128" fill="#14B8A6" />
  <g transform="translate(112, 112) scale(12)" stroke="#FFFFFF" stroke-width="2.1" stroke-linecap="round" stroke-linejoin="round" fill="none">
    <path d="M19 7V4a1 1 0 0 0-1-1H5a2 2 0 0 0 0 4h15a1 1 0 0 1 1 1v4h-3a2 2 0 0 0 0 4h3a1 1 0 0 0 1-1v-2a1 1 0 0 0-1-1" />
    <path d="M3 5v14a2 2 0 0 0 2 2h15a1 1 0 0 0 1-1v-4" />
  </g>
</svg>`;

async function loadAppLogoPng(): Promise<string | null> {
  try {
    const blob = new Blob([APP_LOGO_SVG], { type: 'image/svg+xml;charset=utf-8' });
    const url = URL.createObjectURL(blob);

    return await new Promise<string | null>((resolve) => {
      const img = new Image();
      img.onload = () => {
        const canvas = document.createElement('canvas');
        canvas.width = 160;
        canvas.height = 160;
        const ctx = canvas.getContext('2d');
        if (ctx) {
          ctx.drawImage(img, 0, 0, 160, 160);
          URL.revokeObjectURL(url);
          resolve(canvas.toDataURL('image/png'));
        } else {
          URL.revokeObjectURL(url);
          resolve(null);
        }
      };
      img.onerror = () => {
        URL.revokeObjectURL(url);
        resolve(null);
      };
      img.src = url;
    });
  } catch {
    return null;
  }
}

function fitText(doc: import('jspdf').jsPDF, text: string, maxWidth: number): string {
  if (doc.getTextWidth(text) <= maxWidth) return text;
  let trimmed = text;
  while (trimmed.length > 1 && doc.getTextWidth(`${trimmed}...`) > maxWidth) {
    trimmed = trimmed.slice(0, -1);
  }
  return `${trimmed}...`;
}

function drawPockitryIcon(doc: import('jspdf').jsPDF, x: number, y: number, size: number) {
  // White rounded square badge
  doc.setFillColor(255, 255, 255);
  doc.roundedRect(x, y, size, size, size * 0.22, size * 0.22, 'F');

  // Inner emerald wallet outline
  doc.setDrawColor(15, 118, 110);
  doc.setLineWidth(1.8);
  const wx = x + size * 0.2;
  const wy = y + size * 0.27;
  const ww = size * 0.6;
  const wh = size * 0.46;
  doc.roundedRect(wx, wy, ww, wh, size * 0.08, size * 0.08, 'S');

  // Wallet top flap line
  doc.line(wx, wy + wh * 0.34, wx + ww, wy + wh * 0.34);

  // Clasp
  doc.setFillColor(20, 184, 166);
  doc.roundedRect(wx + ww * 0.62, wy + wh * 0.45, ww * 0.42, wh * 0.32, 2, 2, 'FD');
  doc.setFillColor(255, 255, 255);
  doc.circle(wx + ww * 0.78, wy + wh * 0.61, 1.5, 'F');
}

export async function exportFinancialReportPDF(
  currency: CurrencyCode,
  dateFormat: DateFormatOption,
  monthKey: string,
  startDate?: string,
  endDate?: string,
  reportLabel?: string,
): Promise<string> {
  const { jsPDF } = await import('jspdf');
  const [transactions, categories, budgets, goals, investments, loans] = await Promise.all([
    db.transactions.toArray(),
    db.categories.toArray(),
    db.budgets.where('month').equals(monthKey).toArray(),
    db.goals.toArray(),
    db.investments.orderBy('createdAt').reverse().toArray(),
    db.loans.orderBy('createdAt').reverse().toArray(),
  ]);

  const isCustomRange = Boolean(startDate || endDate);
  const catMap = new Map(categories.map((c) => [c.id, c]));
  const periodTxs = transactions
    .filter((tx) => {
      if (isCustomRange) {
        if (startDate && tx.date < startDate) return false;
        if (endDate && tx.date > endDate) return false;
        return true;
      }
      return tx.date.startsWith(monthKey);
    })
    .sort((a, b) => (a.date === b.date ? b.createdAt - a.createdAt : b.date.localeCompare(a.date)));

  let totalIncome = 0;
  let totalExpense = 0;
  const catExpenseMap = new Map<string, { amount: number; count: number }>();

  for (const tx of periodTxs) {
    if (tx.type === 'income') {
      totalIncome += tx.amount;
    } else {
      totalExpense += tx.amount;
      const prev = catExpenseMap.get(tx.categoryId) ?? { amount: 0, count: 0 };
      catExpenseMap.set(tx.categoryId, { amount: prev.amount + tx.amount, count: prev.count + 1 });
    }
  }

  const netSavings = totalIncome - totalExpense;
  const savingsRate = totalIncome > 0 ? Math.round((netSavings / totalIncome) * 100) : 0;

  const periodTitle =
    reportLabel ||
    (isCustomRange
      ? `${startDate ? formatDate(startDate, dateFormat) : 'Start'} - ${endDate ? formatDate(endDate, dateFormat) : 'Today'}`
      : getMonthLabel(monthKey));

  const doc = new jsPDF({ unit: 'pt', format: 'a4' });
  const pageWidth = doc.internal.pageSize.getWidth();
  const pageHeight = doc.internal.pageSize.getHeight();
  const margin = 36;
  const contentWidth = pageWidth - margin * 2;
  let y = 0;

  const ensureSpace = (needed: number) => {
    if (y + needed > pageHeight - 48) {
      doc.addPage();
      y = 42;
      return true;
    }
    return false;
  };

  // --- Auditor Header Banner ---
  doc.setFillColor(15, 118, 110);
  doc.rect(0, 0, pageWidth, 82, 'F');

  const logoPng = await loadAppLogoPng();
  if (logoPng) {
    doc.addImage(logoPng, 'PNG', margin, 21, 40, 40);
  } else {
    drawPockitryIcon(doc, margin, 21, 40);
  }

  doc.setTextColor(255, 255, 255);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(18);
  doc.text('Pockitry Financial Statement', margin + 52, 38);

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(9.5);
  doc.text('Track Smart. Spend Better.', margin + 52, 54);

  // Right-aligned metadata in header
  doc.setFontSize(8.5);
  doc.text(`Period: ${periodTitle}`, pageWidth - margin, 34, { align: 'right' });
  doc.text(`Currency: ${currency}`, pageWidth - margin, 47, { align: 'right' });
  doc.text(`Generated: ${formatDate(getTodayISO(), dateFormat)}`, pageWidth - margin, 60, { align: 'right' });

  y = 104;

  // --- Section 1: Executive Financial Summary (4-Column Table) ---
  doc.setTextColor(15, 23, 42);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(11);
  doc.text('1. Executive Summary', margin, y);
  y += 10;

  const boxW = contentWidth / 4;
  const boxH = 44;
  const summaryCols = [
    { label: 'TOTAL INCOME', value: formatPdfMoney(totalIncome, currency), color: [5, 150, 105] as const },
    { label: 'TOTAL EXPENSES', value: formatPdfMoney(totalExpense, currency), color: [225, 29, 72] as const },
    { label: 'NET BALANCE', value: formatPdfMoney(netSavings, currency), color: netSavings >= 0 ? ([15, 118, 110] as const) : ([225, 29, 72] as const) },
    { label: 'SAVINGS RATE', value: `${savingsRate}% (${periodTxs.length} txns)`, color: [15, 23, 42] as const },
  ];

  doc.setDrawColor(226, 232, 240);
  doc.setLineWidth(0.75);
  summaryCols.forEach((col, i) => {
    const bx = margin + i * boxW;
    doc.setFillColor(248, 250, 252);
    doc.rect(bx, y, boxW, boxH, 'FD');

    doc.setFont('helvetica', 'bold');
    doc.setFontSize(7.5);
    doc.setTextColor(100, 116, 139);
    doc.text(col.label, bx + 10, y + 15);

    doc.setFontSize(10.5);
    doc.setTextColor(col.color[0], col.color[1], col.color[2]);
    doc.text(col.value, bx + 10, y + 32);
  });
  y += boxH + 22;

  // --- Section 2: Expense Breakdown by Category ---
  const catRows = Array.from(catExpenseMap.entries())
    .map(([catId, info]) => ({
      name: catMap.get(catId)?.name ?? catId,
      count: info.count,
      amount: info.amount,
      pct: totalExpense > 0 ? ((info.amount / totalExpense) * 100).toFixed(1) : '0.0',
    }))
    .sort((a, b) => b.amount - a.amount);

  if (catRows.length > 0) {
    ensureSpace(60);
    doc.setTextColor(15, 23, 42);
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(11);
    doc.text('2. Expense Breakdown by Category', margin, y);
    y += 10;

    // Table Header
    doc.setFillColor(15, 118, 110);
    doc.rect(margin, y, contentWidth, 22, 'F');
    doc.setTextColor(255, 255, 255);
    doc.setFontSize(8.5);
    doc.text('Category', margin + 10, y + 14);
    doc.text('Entries', margin + 270, y + 14, { align: 'right' });
    doc.text('Share', margin + 355, y + 14, { align: 'right' });
    doc.text('Amount', pageWidth - margin - 10, y + 14, { align: 'right' });
    y += 22;

    doc.setFont('helvetica', 'normal');
    catRows.forEach((row, idx) => {
      ensureSpace(22);
      doc.setFillColor(idx % 2 === 0 ? 255 : 248, idx % 2 === 0 ? 255 : 250, idx % 2 === 0 ? 255 : 252);
      doc.setDrawColor(226, 232, 240);
      doc.rect(margin, y, contentWidth, 20, 'FD');

      doc.setTextColor(15, 23, 42);
      doc.setFontSize(8.5);
      doc.text(fitText(doc, row.name, 200), margin + 10, y + 13);
      doc.text(String(row.count), margin + 270, y + 13, { align: 'right' });
      doc.text(`${row.pct}%`, margin + 355, y + 13, { align: 'right' });
      doc.setFont('helvetica', 'bold');
      doc.text(formatPdfMoney(row.amount, currency), pageWidth - margin - 10, y + 13, { align: 'right' });
      doc.setFont('helvetica', 'normal');
      y += 20;
    });

    y += 20;
  }

  // --- Section 3: Budgets & Savings Goals (if present) ---
  if (budgets.length > 0 || goals.length > 0) {
    ensureSpace(60);
    doc.setTextColor(15, 23, 42);
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(11);
    doc.text('3. Budgets & Savings Goals', margin, y);
    y += 10;

    if (budgets.length > 0) {
      doc.setFillColor(241, 245, 249);
      doc.setDrawColor(226, 232, 240);
      doc.rect(margin, y, contentWidth, 20, 'FD');
      doc.setFontSize(8);
      doc.setTextColor(71, 85, 105);
      doc.text('Budget', margin + 10, y + 13);
      doc.text('Spent', margin + 280, y + 13, { align: 'right' });
      doc.text('Limit', margin + 390, y + 13, { align: 'right' });
      doc.text('Status', pageWidth - margin - 10, y + 13, { align: 'right' });
      y += 20;

      doc.setFont('helvetica', 'normal');
      budgets.forEach((b) => {
        ensureSpace(20);
        const label = b.categoryId === 'overall' ? 'Overall Monthly Budget' : (catMap.get(b.categoryId)?.name ?? b.categoryId);
        const spent = b.categoryId === 'overall' ? totalExpense : (catExpenseMap.get(b.categoryId)?.amount ?? 0);
        const pct = b.limit > 0 ? Math.round((spent / b.limit) * 100) : 0;

        doc.setFillColor(255, 255, 255);
        doc.rect(margin, y, contentWidth, 20, 'FD');
        doc.setTextColor(15, 23, 42);
        doc.setFontSize(8.5);
        doc.text(fitText(doc, label, 200), margin + 10, y + 13);
        doc.text(formatPdfMoney(spent, currency), margin + 280, y + 13, { align: 'right' });
        doc.text(formatPdfMoney(b.limit, currency), margin + 390, y + 13, { align: 'right' });
        doc.text(`${pct}%`, pageWidth - margin - 10, y + 13, { align: 'right' });
        y += 20;
      });
      y += 12;
    }

    if (goals.length > 0) {
      ensureSpace(40);
      doc.setFillColor(241, 245, 249);
      doc.setDrawColor(226, 232, 240);
      doc.rect(margin, y, contentWidth, 20, 'FD');
      doc.setFont('helvetica', 'bold');
      doc.setFontSize(8);
      doc.setTextColor(71, 85, 105);
      doc.text('Savings Goal', margin + 10, y + 13);
      doc.text('Saved', margin + 280, y + 13, { align: 'right' });
      doc.text('Target', margin + 390, y + 13, { align: 'right' });
      doc.text('Progress', pageWidth - margin - 10, y + 13, { align: 'right' });
      y += 20;

      doc.setFont('helvetica', 'normal');
      goals.forEach((g) => {
        ensureSpace(20);
        const pct = g.targetAmount > 0 ? Math.round((g.currentAmount / g.targetAmount) * 100) : 0;
        doc.setFillColor(255, 255, 255);
        doc.rect(margin, y, contentWidth, 20, 'FD');
        doc.setTextColor(15, 23, 42);
        doc.setFontSize(8.5);
        doc.text(fitText(doc, g.name, 200), margin + 10, y + 13);
        doc.text(formatPdfMoney(g.currentAmount, currency), margin + 280, y + 13, { align: 'right' });
        doc.text(formatPdfMoney(g.targetAmount, currency), margin + 390, y + 13, { align: 'right' });
        doc.text(`${pct}%`, pageWidth - margin - 10, y + 13, { align: 'right' });
        y += 20;
      });
      y += 18;
    }
  }

  // --- Section 4: Investments Portfolio (if present) ---
  let nextSectionNum = budgets.length > 0 || goals.length > 0 ? 4 : catRows.length > 0 ? 3 : 2;
  if (investments.length > 0) {
    ensureSpace(64);
    doc.setTextColor(15, 23, 42);
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(11);
    doc.text(`${nextSectionNum}. Investments (${investments.length})`, margin, y);
    nextSectionNum += 1;
    y += 10;

    doc.setFillColor(15, 118, 110);
    doc.rect(margin, y, contentWidth, 22, 'F');
    doc.setTextColor(255, 255, 255);
    doc.setFontSize(8);
    doc.text('Asset (Type)', margin + 8, y + 14);
    doc.text('Buy', margin + 125, y + 14);
    doc.text('Sale / Status', margin + 245, y + 14);
    doc.text('Profit / Loss', margin + 430, y + 14, { align: 'right' });
    doc.text('Return %', pageWidth - margin - 8, y + 14, { align: 'right' });
    y += 22;

    let sumInvested = 0;
    let sumSold = 0;
    let sumCostOfSold = 0;
    let sumProfit = 0;

    investments.forEach((inv, idx) => {
      ensureSpace(24);
      sumInvested += inv.investedAmount;
      const hasSale = inv.sellShares !== undefined && inv.sellShares > 0 && inv.soldAmount !== undefined;
      const effSold = hasSale ? Math.min(inv.sellShares!, inv.buyShares > 0 ? inv.buyShares : inv.sellShares!) : 0;
      const costOfSold = hasSale ? (inv.buyShares > 0 ? (inv.investedAmount / inv.buyShares) * effSold : inv.investedAmount) : 0;
      const profit = hasSale ? inv.soldAmount! - costOfSold : 0;
      const retPct = hasSale && costOfSold > 0 ? (profit / costOfSold) * 100 : 0;
      if (hasSale) {
        sumSold += inv.soldAmount!;
        sumCostOfSold += costOfSold;
        sumProfit += profit;
      }

      doc.setFillColor(idx % 2 === 0 ? 255 : 248, idx % 2 === 0 ? 255 : 250, idx % 2 === 0 ? 255 : 252);
      doc.setDrawColor(226, 232, 240);
      doc.rect(margin, y, contentWidth, 22, 'FD');

      doc.setFont('helvetica', 'bold');
      doc.setFontSize(8);
      doc.setTextColor(15, 23, 42);
      const typeLabel = inv.assetType ? inv.assetType.toUpperCase() : 'SHARES';
      doc.text(fitText(doc, `${inv.shareName} (${typeLabel})`, 112), margin + 8, y + 14);

      doc.setFont('helvetica', 'normal');
      doc.text(
        fitText(doc, `${inv.buyShares} @ ${formatPdfMoney(inv.buyPrice, currency)}`, 112),
        margin + 125,
        y + 14,
      );

      if (hasSale) {
        const rem = Math.max(0, inv.buyShares - inv.sellShares!);
        const saleTxt =
          rem > 0
            ? `${inv.sellShares} @ ${formatPdfMoney(inv.sellPrice ?? 0, currency)} (${rem} left)`
            : `${inv.sellShares} @ ${formatPdfMoney(inv.sellPrice ?? 0, currency)}`;
        doc.text(fitText(doc, saleTxt, 125), margin + 245, y + 14);

        doc.setFont('helvetica', 'bold');
        doc.setTextColor(profit >= 0 ? 5 : 225, profit >= 0 ? 150 : 29, profit >= 0 ? 105 : 72);
        doc.text(`${profit >= 0 ? '+' : ''}${formatPdfMoney(profit, currency)}`, margin + 430, y + 14, { align: 'right' });
        doc.text(`${retPct >= 0 ? '+' : ''}${retPct.toFixed(2)}%`, pageWidth - margin - 8, y + 14, { align: 'right' });
      } else {
        doc.setTextColor(2, 132, 199);
        doc.text('Holding', margin + 245, y + 14);
        doc.setTextColor(100, 116, 139);
        doc.text('-', margin + 430, y + 14, { align: 'right' });
        doc.text('-', pageWidth - margin - 8, y + 14, { align: 'right' });
      }
      y += 22;
    });

    // Portfolio Total Row
    ensureSpace(22);
    const totalRetPct = sumCostOfSold > 0 ? (sumProfit / sumCostOfSold) * 100 : 0;
    doc.setFillColor(241, 245, 249);
    doc.setDrawColor(226, 232, 240);
    doc.rect(margin, y, contentWidth, 22, 'FD');
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(8);
    doc.setTextColor(15, 23, 42);
    doc.text('Total Portfolio', margin + 8, y + 14);
    doc.text(`Inv: ${formatPdfMoney(sumInvested, currency)}`, margin + 125, y + 14);
    doc.text(`Sold: ${formatPdfMoney(sumSold, currency)}`, margin + 245, y + 14);
    doc.setTextColor(sumProfit >= 0 ? 5 : 225, sumProfit >= 0 ? 150 : 29, sumProfit >= 0 ? 105 : 72);
    doc.text(`${sumProfit >= 0 ? '+' : ''}${formatPdfMoney(sumProfit, currency)}`, margin + 430, y + 14, { align: 'right' });
    doc.text(`${totalRetPct >= 0 ? '+' : ''}${totalRetPct.toFixed(2)}%`, pageWidth - margin - 8, y + 14, { align: 'right' });
    y += 32;
  }

  // --- Loans & Debts (if present) ---
  if (loans.length > 0) {
    ensureSpace(64);
    doc.setTextColor(15, 23, 42);
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(11);
    doc.text(`${nextSectionNum}. Loans & Debts (${loans.length})`, margin, y);
    nextSectionNum += 1;
    y += 10;

    doc.setFillColor(15, 118, 110);
    doc.rect(margin, y, contentWidth, 22, 'F');
    doc.setTextColor(255, 255, 255);
    doc.setFontSize(8);
    doc.text('Person / Bank', margin + 8, y + 14);
    doc.text('Type', margin + 185, y + 14);
    doc.text('Paid', margin + 315, y + 14, { align: 'right' });
    doc.text('Total', margin + 415, y + 14, { align: 'right' });
    doc.text('Remaining', pageWidth - margin - 8, y + 14, { align: 'right' });
    y += 22;

    loans.forEach((loan, idx) => {
      ensureSpace(22);
      const remaining = Math.max(0, loan.totalAmount - loan.paidAmount);
      doc.setFillColor(idx % 2 === 0 ? 255 : 248, idx % 2 === 0 ? 255 : 250, idx % 2 === 0 ? 255 : 252);
      doc.setDrawColor(226, 232, 240);
      doc.rect(margin, y, contentWidth, 20, 'FD');

      doc.setFont('helvetica', 'bold');
      doc.setFontSize(8);
      doc.setTextColor(15, 23, 42);
      doc.text(fitText(doc, loan.name, 165), margin + 8, y + 13);

      doc.setFont('helvetica', 'bold');
      doc.setTextColor(loan.type === 'borrowed' ? 225 : 5, loan.type === 'borrowed' ? 29 : 150, loan.type === 'borrowed' ? 72 : 105);
      doc.text(loan.type === 'borrowed' ? 'Borrowed' : 'Lent', margin + 185, y + 13);

      doc.setFont('helvetica', 'normal');
      doc.setTextColor(15, 23, 42);
      doc.text(formatPdfMoney(loan.paidAmount, currency), margin + 315, y + 13, { align: 'right' });
      doc.text(formatPdfMoney(loan.totalAmount, currency), margin + 415, y + 13, { align: 'right' });
      doc.setFont('helvetica', 'bold');
      doc.text(remaining <= 0 ? 'Settled' : formatPdfMoney(remaining, currency), pageWidth - margin - 8, y + 13, { align: 'right' });
      y += 20;
    });
    y += 18;
  }

  // --- Detailed Transaction Ledger ---
  ensureSpace(64);
  doc.setTextColor(15, 23, 42);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(11);
  doc.text(`${nextSectionNum}. Detailed Transaction Ledger (${periodTxs.length})`, margin, y);
  y += 10;

  const drawLedgerHeader = () => {
    doc.setFillColor(15, 118, 110);
    doc.rect(margin, y, contentWidth, 22, 'F');
    doc.setTextColor(255, 255, 255);
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(8.5);
    doc.text('#', margin + 8, y + 14);
    doc.text('Date', margin + 32, y + 14);
    doc.text('Category', margin + 112, y + 14);
    doc.text('Description', margin + 225, y + 14);
    doc.text('Type', margin + 390, y + 14);
    doc.text('Amount', pageWidth - margin - 8, y + 14, { align: 'right' });
    y += 22;
  };

  drawLedgerHeader();

  if (periodTxs.length === 0) {
    doc.setFillColor(255, 255, 255);
    doc.setDrawColor(226, 232, 240);
    doc.rect(margin, y, contentWidth, 24, 'FD');
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(8.5);
    doc.setTextColor(100, 116, 139);
    doc.text('No transactions recorded for this period.', margin + 10, y + 15);
  } else {
    periodTxs.forEach((tx, idx) => {
      const catName = catMap.get(tx.categoryId)?.name ?? tx.categoryId;
      const isIncome = tx.type === 'income';
      const sign = isIncome ? '+' : '-';

      doc.setFont('helvetica', 'normal');
      doc.setFontSize(8);
      const rawDesc = (tx.note || '-').trim();
      const wrappedDesc = doc.splitTextToSize(rawDesc, 152) as string[];
      const descLines = wrappedDesc.slice(0, 2);
      if (wrappedDesc.length > 2) {
        descLines[1] = fitText(doc, descLines[1], 145);
      }
      const rowH = descLines.length > 1 ? 28 : 20;

      if (ensureSpace(rowH)) {
        drawLedgerHeader();
      }

      doc.setFillColor(idx % 2 === 0 ? 255 : 248, idx % 2 === 0 ? 255 : 250, idx % 2 === 0 ? 255 : 252);
      doc.setDrawColor(226, 232, 240);
      doc.rect(margin, y, contentWidth, rowH, 'FD');

      doc.setFont('helvetica', 'normal');
      doc.setFontSize(8);
      doc.setTextColor(100, 116, 139);
      doc.text(String(idx + 1), margin + 8, y + 13);

      doc.setTextColor(15, 23, 42);
      doc.text(formatDate(tx.date, dateFormat), margin + 32, y + 13);
      doc.text(fitText(doc, catName, 102), margin + 112, y + 13);
      doc.text(descLines, margin + 225, y + 13);

      doc.setFont('helvetica', 'bold');
      doc.setTextColor(isIncome ? 5 : 225, isIncome ? 150 : 29, isIncome ? 105 : 72);
      doc.text(isIncome ? 'Income' : 'Expense', margin + 390, y + 13);
      doc.text(`${sign}${formatPdfMoney(tx.amount, currency)}`, pageWidth - margin - 8, y + 13, { align: 'right' });

      y += rowH;
    });
  }

  // --- Footer on every page ---
  const totalPages = doc.getNumberOfPages();
  for (let p = 1; p <= totalPages; p++) {
    doc.setPage(p);
    doc.setDrawColor(226, 232, 240);
    doc.line(margin, pageHeight - 32, pageWidth - margin, pageHeight - 32);
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(8);
    doc.setTextColor(100, 116, 139);
    doc.text('Pockitry Personal Finance Statement', margin, pageHeight - 18);
    doc.text(`Page ${p} of ${totalPages}`, pageWidth - margin, pageHeight - 18, { align: 'right' });
  }

  const pdfFilename = `pockitry-statement-${isCustomRange ? `${startDate || 'start'}_to_${endDate || 'end'}` : monthKey}.pdf`;
  const pdfBlob = doc.output('blob');
  return saveExportedBlob(pdfBlob, pdfFilename, 'application/pdf');
}

export interface BackupPayload {
  app: 'Pockitry';
  version: number;
  exportedAt: string;
  transactions: Transaction[];
  categories: Category[];
  budgets: Budget[];
  goals: SavingsGoal[];
  investments?: Investment[];
  loans?: Loan[];
  settings?: Partial<AppSettings>;
  onboarded?: boolean;
}

const SETTINGS_STORAGE_KEY = 'pockitry_settings_v1';
const ONBOARDED_STORAGE_KEY = 'pockitry_onboarded_v1';
const SYNC_HASH_PREFIX = '#sync=';

function toBase64Url(bytes: Uint8Array): string {
  let binary = '';
  const chunkSize = 0x8000;
  for (let i = 0; i < bytes.length; i += chunkSize) {
    binary += String.fromCharCode(...bytes.subarray(i, i + chunkSize));
  }
  return btoa(binary).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

function fromBase64Url(encoded: string): Uint8Array {
  const base64 = encoded.replace(/-/g, '+').replace(/_/g, '/');
  const pad = base64.length % 4 === 0 ? '' : '='.repeat(4 - (base64.length % 4));
  const binary = atob(base64 + pad);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) {
    bytes[i] = binary.charCodeAt(i);
  }
  return bytes;
}

async function compressPayload(json: string): Promise<string> {
  const rawBytes = new TextEncoder().encode(json);
  if (typeof CompressionStream !== 'undefined') {
    const stream = new Blob([rawBytes]).stream().pipeThrough(new CompressionStream('gzip'));
    const compressed = new Uint8Array(await new Response(stream).arrayBuffer());
    const tagged = new Uint8Array(compressed.length + 1);
    tagged[0] = 1; // 1 = gzip
    tagged.set(compressed, 1);
    return toBase64Url(tagged);
  }
  const tagged = new Uint8Array(rawBytes.length + 1);
  tagged[0] = 0; // 0 = raw utf-8
  tagged.set(rawBytes, 1);
  return toBase64Url(tagged);
}

async function decompressPayload(encoded: string): Promise<string> {
  const tagged = fromBase64Url(encoded);
  if (tagged.length < 2) {
    throw new Error('Invalid sync payload.');
  }
  const mode = tagged[0];
  const body = tagged.subarray(1);
  if (mode === 1) {
    if (typeof DecompressionStream === 'undefined') {
      throw new Error('Browser does not support gzip decompression.');
    }
    const stream = new Blob([body]).stream().pipeThrough(new DecompressionStream('gzip'));
    const decompressed = await new Response(stream).arrayBuffer();
    return new TextDecoder().decode(decompressed);
  }
  if (mode === 0) {
    return new TextDecoder().decode(body);
  }
  throw new Error('Unsupported sync payload format.');
}

async function buildPayload(includeSettings: boolean): Promise<BackupPayload> {
  const [transactions, categories, budgets, goals, investments, loans] = await Promise.all([
    db.transactions.toArray(),
    db.categories.toArray(),
    db.budgets.toArray(),
    db.goals.toArray(),
    db.investments.toArray(),
    db.loans.toArray(),
  ]);

  const payload: BackupPayload = {
    app: 'Pockitry',
    version: 3,
    exportedAt: new Date().toISOString(),
    transactions,
    categories,
    budgets,
    goals,
    investments,
    loans,
  };

  if (includeSettings) {
    try {
      const rawSettings = localStorage.getItem(SETTINGS_STORAGE_KEY);
      if (rawSettings) {
        payload.settings = JSON.parse(rawSettings) as Partial<AppSettings>;
      }
      payload.onboarded = localStorage.getItem(ONBOARDED_STORAGE_KEY) === 'true';
    } catch {
      // Ignore localStorage read errors
    }
  }

  return payload;
}

async function restorePayload(parsed: Partial<BackupPayload>): Promise<{ count: number; investmentCount: number }> {
  if (parsed.app !== 'Pockitry' || !Array.isArray(parsed.transactions)) {
    throw new Error('Invalid Pockitry backup payload.');
  }

  await db.transaction('rw', [db.transactions, db.categories, db.budgets, db.goals, db.investments, db.loans], async () => {
    await db.transactions.clear();
    await db.categories.clear();
    await db.budgets.clear();
    await db.goals.clear();
    await db.investments.clear();
    await db.loans.clear();

    if (Array.isArray(parsed.categories) && parsed.categories.length > 0) {
      await db.categories.bulkPut(parsed.categories);
    } else {
      await seedDefaultCategories();
    }

    if (parsed.transactions && parsed.transactions.length > 0) {
      await db.transactions.bulkPut(parsed.transactions);
    }
    if (Array.isArray(parsed.budgets) && parsed.budgets.length > 0) {
      await db.budgets.bulkPut(parsed.budgets);
    }
    if (Array.isArray(parsed.goals) && parsed.goals.length > 0) {
      await db.goals.bulkPut(parsed.goals);
    }
    if (Array.isArray(parsed.investments) && parsed.investments.length > 0) {
      await db.investments.bulkPut(parsed.investments);
    }
    if (Array.isArray(parsed.loans) && parsed.loans.length > 0) {
      await db.loans.bulkPut(parsed.loans);
    }
  });

  if (parsed.settings && typeof parsed.settings === 'object') {
    try {
      const existingRaw = localStorage.getItem(SETTINGS_STORAGE_KEY);
      const existing = existingRaw ? (JSON.parse(existingRaw) as Partial<AppSettings>) : {};
      localStorage.setItem(
        SETTINGS_STORAGE_KEY,
        JSON.stringify({
          ...existing,
          ...parsed.settings,
          notifications: {
            ...(existing.notifications ?? {}),
            ...(parsed.settings.notifications ?? {}),
          },
        }),
      );
    } catch {
      // Ignore localStorage write errors
    }
  }

  if (parsed.onboarded) {
    try {
      localStorage.setItem(ONBOARDED_STORAGE_KEY, 'true');
    } catch {
      // Ignore localStorage write errors
    }
  }

  return {
    count: parsed.transactions.length,
    investmentCount: Array.isArray(parsed.investments) ? parsed.investments.length : 0,
  };
}

export async function exportBackupJSON(): Promise<string> {
  const payload = await buildPayload(false);
  const blob = new Blob([JSON.stringify(payload, null, 2)], { type: 'application/json' });
  return saveExportedBlob(blob, `pockitry-backup-${getTodayISO()}.json`, 'application/json');
}

export async function importBackupJSON(file: File): Promise<{ count: number; investmentCount: number }> {
  const raw = await file.text();
  const text = raw.replace(/^\uFEFF/, '').trim();
  const parsed = JSON.parse(text) as Partial<BackupPayload>;
  return restorePayload(parsed);
}

export async function buildBrowserSyncUrl(baseUrl: string): Promise<string> {
  const trimmed = baseUrl.trim().replace(/#.*$/, '');
  if (!/^https?:\/\//i.test(trimmed)) {
    throw new Error('Please enter a valid http:// or https:// web app URL.');
  }
  const payload = await buildPayload(true);
  const encoded = await compressPayload(JSON.stringify(payload));
  return `${trimmed}${SYNC_HASH_PREFIX}${encoded}`;
}

export async function parseBrowserSyncHash(hash: string): Promise<BackupPayload | null> {
  if (!hash.startsWith(SYNC_HASH_PREFIX)) return null;
  const encoded = hash.slice(SYNC_HASH_PREFIX.length).trim();
  if (!encoded) return null;
  const json = await decompressPayload(encoded);
  const parsed = JSON.parse(json) as Partial<BackupPayload>;
  if (parsed.app !== 'Pockitry' || !Array.isArray(parsed.transactions)) {
    throw new Error('Invalid sync link data.');
  }
  return parsed as BackupPayload;
}

export async function applyBrowserSyncPayload(payload: BackupPayload): Promise<{ count: number; investmentCount: number }> {
  return restorePayload(payload);
}

export async function hasExistingLocalData(): Promise<boolean> {
  const [txCount, budgetCount, goalCount, invCount, loanCount] = await Promise.all([
    db.transactions.count(),
    db.budgets.count(),
    db.goals.count(),
    db.investments.count(),
    db.loans.count(),
  ]);
  return txCount > 0 || budgetCount > 0 || goalCount > 0 || invCount > 0 || loanCount > 0;
}

export async function clearAllLocalData(): Promise<void> {
  await db.transaction('rw', [db.transactions, db.categories, db.budgets, db.goals, db.investments, db.loans], async () => {
    await db.transactions.clear();
    await db.categories.clear();
    await db.budgets.clear();
    await db.goals.clear();
    await db.investments.clear();
    await db.loans.clear();
  });
  await seedDefaultCategories();
}
