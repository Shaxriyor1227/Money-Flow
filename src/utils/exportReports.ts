import * as XLSX from 'xlsx';
import jsPDF from 'jspdf';
import autoTable from 'jspdf-autotable';
import { formatMoney } from './finance';
import type { Category, CurrencyCode, Transaction, Wallet } from '../types/finance';

export interface AnalyticsExportSummary {
  totalIncome: number;
  totalExpense: number;
  netCashFlow: number;
}

export interface CategoryBreakdownRow {
  categoryName: string;
  amount: number;
  percentage: number;
}

const buildTransactionRows = (
  transactions: Transaction[],
  categories: Category[],
  wallets: Wallet[],
) => {
  const catMap = new Map(categories.map((c) => [c.id, c.name]));
  const walletMap = new Map(wallets.map((w) => [w.id, w.name]));

  return transactions.map((tx) => ({
    Date: tx.date,
    Type: tx.type.toUpperCase(),
    Description: tx.description,
    Category: tx.categoryId ? catMap.get(tx.categoryId) ?? '—' : 'Transfer',
    Wallet: walletMap.get(tx.walletId) ?? '—',
    'To Wallet': tx.toWalletId ? walletMap.get(tx.toWalletId) ?? '—' : '—',
    Amount: tx.amount,
    Currency: tx.currency,
    Note: tx.note ?? '',
  }));
};

const autoFitColumns = (rows: Array<Record<string, unknown>>): XLSX.ColInfo[] => {
  if (rows.length === 0) return [];
  const keys = Object.keys(rows[0]);
  return keys.map((key) => {
    const maxLen = rows.reduce((acc, row) => {
      const val = row[key] == null ? '' : String(row[key]);
      return Math.max(acc, val.length);
    }, key.length);
    return { wch: Math.min(42, Math.max(10, maxLen + 3)) };
  });
};

export function exportTransactionsToExcel(
  transactions: Transaction[],
  categories: Category[],
  wallets: Wallet[],
  filename = 'moneyflow-transactions.xlsx',
): void {
  const wb = XLSX.utils.book_new();
  const txRows = buildTransactionRows(transactions, categories, wallets);
  const txSheet = XLSX.utils.json_to_sheet(
    txRows.length > 0 ? txRows : [{ Message: 'No transactions to export' }],
  );
  if (txRows.length > 0) txSheet['!cols'] = autoFitColumns(txRows);
  XLSX.utils.book_append_sheet(wb, txSheet, 'Transactions');

  if (wallets.length > 0) {
    const walletRows = wallets.map((w) => ({
      Name: w.name,
      Type: w.type,
      Currency: w.currency,
      'Initial Balance': w.initialBalance,
    }));
    const walletSheet = XLSX.utils.json_to_sheet(walletRows);
    walletSheet['!cols'] = autoFitColumns(walletRows);
    XLSX.utils.book_append_sheet(wb, walletSheet, 'Wallets');
  }

  XLSX.writeFile(wb, filename);
}

export function exportAnalyticsToExcel(params: {
  transactions: Transaction[];
  categories: Category[];
  wallets: Wallet[];
  currency: CurrencyCode;
  summary: AnalyticsExportSummary;
  categoryBreakdown?: CategoryBreakdownRow[];
  filename?: string;
}): void {
  const {
    transactions,
    categories,
    wallets,
    currency,
    summary,
    categoryBreakdown = [],
    filename = 'moneyflow-analytics.xlsx',
  } = params;

  const wb = XLSX.utils.book_new();

  const summaryRows = [
    { Metric: 'Exported At', Value: new Date().toISOString().slice(0, 10) },
    { Metric: 'Base Currency', Value: currency },
    { Metric: 'Total Income', Value: summary.totalIncome },
    { Metric: 'Total Expense', Value: summary.totalExpense },
    { Metric: 'Net Cash Flow', Value: summary.netCashFlow },
    { Metric: 'Wallets Count', Value: wallets.length },
    { Metric: 'Transactions Count', Value: transactions.length },
  ];
  const summarySheet = XLSX.utils.json_to_sheet(summaryRows);
  summarySheet['!cols'] = autoFitColumns(summaryRows);
  XLSX.utils.book_append_sheet(wb, summarySheet, 'Summary');

  if (categoryBreakdown.length > 0) {
    const catRows = categoryBreakdown.map((item) => ({
      Category: item.categoryName,
      Amount: item.amount,
      Currency: currency,
      'Share (%)': `${item.percentage.toFixed(1)}%`,
    }));
    const catSheet = XLSX.utils.json_to_sheet(catRows);
    catSheet['!cols'] = autoFitColumns(catRows);
    XLSX.utils.book_append_sheet(wb, catSheet, 'Categories');
  }

  const txRows = buildTransactionRows(transactions, categories, wallets);
  const txSheet = XLSX.utils.json_to_sheet(
    txRows.length > 0 ? txRows : [{ Message: 'No transactions in range' }],
  );
  if (txRows.length > 0) txSheet['!cols'] = autoFitColumns(txRows);
  XLSX.utils.book_append_sheet(wb, txSheet, 'Transactions');

  XLSX.writeFile(wb, filename);
}

export function exportTransactionsToPdf(params: {
  transactions: Transaction[];
  categories: Category[];
  wallets: Wallet[];
  currency: CurrencyCode;
  title?: string;
  filename?: string;
}): void {
  const {
    transactions,
    categories,
    wallets,
    currency,
    title = 'MoneyFlow — Transactions Report',
    filename = 'moneyflow-transactions.pdf',
  } = params;

  const doc = new jsPDF({ orientation: 'portrait', unit: 'pt', format: 'a4' });
  const catMap = new Map(categories.map((c) => [c.id, c.name]));
  const walletMap = new Map(wallets.map((w) => [w.id, w.name]));

  doc.setFontSize(18);
  doc.setTextColor(41, 50, 44);
  doc.text(title, 40, 46);

  doc.setFontSize(10);
  doc.setTextColor(116, 126, 117);
  doc.text(
    `Generated: ${new Date().toISOString().slice(0, 10)}   |   Entries: ${transactions.length}   |   Base Currency: ${currency}`,
    40,
    64,
  );

  const body = transactions.map((tx) => [
    tx.date,
    tx.type.toUpperCase(),
    tx.description,
    tx.categoryId ? catMap.get(tx.categoryId) ?? '—' : 'Transfer',
    walletMap.get(tx.walletId) ?? '—',
    formatMoney(tx.amount, tx.currency),
  ]);

  autoTable(doc, {
    startY: 82,
    head: [['Date', 'Type', 'Description', 'Category', 'Wallet', 'Amount']],
    body: body.length > 0 ? body : [['—', '—', 'No transactions found', '—', '—', '—']],
    styles: { fontSize: 8.5, cellPadding: 6, textColor: [41, 50, 44] },
    headStyles: { fillColor: [93, 118, 95], textColor: [255, 255, 255], fontStyle: 'bold' },
    alternateRowStyles: { fillColor: [246, 247, 244] },
    margin: { left: 40, right: 40 },
  });

  doc.save(filename);
}

export function exportAnalyticsToPdf(params: {
  transactions: Transaction[];
  categories: Category[];
  wallets: Wallet[];
  currency: CurrencyCode;
  summary: AnalyticsExportSummary;
  categoryBreakdown?: CategoryBreakdownRow[];
  periodLabel?: string;
  filename?: string;
}): void {
  const {
    transactions,
    categories,
    wallets,
    currency,
    summary,
    categoryBreakdown = [],
    periodLabel,
    filename = 'moneyflow-analytics.pdf',
  } = params;

  const doc = new jsPDF({ orientation: 'portrait', unit: 'pt', format: 'a4' });
  const catMap = new Map(categories.map((c) => [c.id, c.name]));
  const walletMap = new Map(wallets.map((w) => [w.id, w.name]));

  doc.setFontSize(18);
  doc.setTextColor(41, 50, 44);
  doc.text('MoneyFlow — Financial Analytics Report', 40, 46);

  doc.setFontSize(10);
  doc.setTextColor(116, 126, 117);
  const metaParts = [
    `Generated: ${new Date().toISOString().slice(0, 10)}`,
    periodLabel ? `Period: ${periodLabel}` : null,
    `Currency: ${currency}`,
  ].filter(Boolean);
  doc.text(metaParts.join('   |   '), 40, 64);

  autoTable(doc, {
    startY: 82,
    head: [['Summary Metric', 'Value']],
    body: [
      ['Total Income', formatMoney(summary.totalIncome, currency)],
      ['Total Expense', formatMoney(summary.totalExpense, currency)],
      ['Net Cash Flow', formatMoney(summary.netCashFlow, currency)],
      ['Wallets Count', String(wallets.length)],
      ['Transactions Count', String(transactions.length)],
    ],
    styles: { fontSize: 9, cellPadding: 6, textColor: [41, 50, 44] },
    headStyles: { fillColor: [93, 118, 95], textColor: [255, 255, 255], fontStyle: 'bold' },
    alternateRowStyles: { fillColor: [246, 247, 244] },
    margin: { left: 40, right: 40 },
  });

  if (categoryBreakdown.length > 0) {
    const prevY = (doc as jsPDF & { lastAutoTable?: { finalY: number } }).lastAutoTable?.finalY ?? 180;
    autoTable(doc, {
      startY: prevY + 18,
      head: [['Expense Category', 'Amount', 'Share']],
      body: categoryBreakdown.map((item) => [
        item.categoryName,
        formatMoney(item.amount, currency),
        `${item.percentage.toFixed(1)}%`,
      ]),
      styles: { fontSize: 8.5, cellPadding: 5, textColor: [41, 50, 44] },
      headStyles: { fillColor: [113, 138, 117], textColor: [255, 255, 255], fontStyle: 'bold' },
      alternateRowStyles: { fillColor: [246, 247, 244] },
      margin: { left: 40, right: 40 },
    });
  }

  const afterCatY = (doc as jsPDF & { lastAutoTable?: { finalY: number } }).lastAutoTable?.finalY ?? 260;
  autoTable(doc, {
    startY: afterCatY + 18,
    head: [['Date', 'Type', 'Description', 'Category', 'Wallet', 'Amount']],
    body:
      transactions.length > 0
        ? transactions.map((tx) => [
            tx.date,
            tx.type.toUpperCase(),
            tx.description,
            tx.categoryId ? catMap.get(tx.categoryId) ?? '—' : 'Transfer',
            walletMap.get(tx.walletId) ?? '—',
            formatMoney(tx.amount, tx.currency),
          ])
        : [['—', '—', 'No transactions in selected period', '—', '—', '—']],
    styles: { fontSize: 8, cellPadding: 5, textColor: [41, 50, 44] },
    headStyles: { fillColor: [93, 118, 95], textColor: [255, 255, 255], fontStyle: 'bold' },
    alternateRowStyles: { fillColor: [246, 247, 244] },
    margin: { left: 40, right: 40 },
  });

  doc.save(filename);
}
