import React, { useMemo, useState } from 'react';
import { Download, FileSpreadsheet, FileText } from 'lucide-react';
import {
  Area,
  AreaChart,
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Line,
  LineChart,
  Pie,
  PieChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { useFinanceActions, useFinanceData } from '../context/FinanceContext';
import { CustomDatePicker } from '../components/FormControls';
import { exportAnalyticsToExcel, exportAnalyticsToPdf } from '../utils/exportReports';
import {
  calculateBudgetStatuses,
  calculateCashFlowSummary,
  calculateCategoryBreakdown,
  calculateMonthlySeries,
  deriveFinancialInsights,
  formatCurrencyBuckets,
  formatMoney,
  formatShortMoney,
  generateTransactionsCsv,
  getLocalMonthKey,
  getPreviousMonthKey,
  isDateInAnalyticsRange,
  type AnalyticsRangePreset,
} from '../utils/finance';
import { t } from '../utils/i18n';

export const AnalyticsPage: React.FC = () => {
  const { state } = useFinanceData();
  const { pushToast } = useFinanceActions();
  const [range, setRange] = useState<AnalyticsRangePreset>('year');
  const [customFrom, setCustomFrom] = useState('');
  const [customTo, setCustomTo] = useState('');

  const now = useMemo(() => new Date(), []);
  const timezone = state.profile.timezone;
  const currency = state.profile.currency;
  const lang = state.profile.language;
  const currentMonthKey = getLocalMonthKey(timezone, now);

  const filteredTransactions = useMemo(
    () =>
      state.transactions.filter((tx) =>
        isDateInAnalyticsRange(tx.date, range, {
          timezone,
          now,
          customFrom,
          customTo,
        }),
      ),
    [state.transactions, range, timezone, now, customFrom, customTo],
  );

  const summary = useMemo(
    () => calculateCashFlowSummary(filteredTransactions, currency, state.exchangeRates),
    [filteredTransactions, currency, state.exchangeRates],
  );

  const expenseBreakdown = useMemo(
    () =>
      calculateCategoryBreakdown(
        filteredTransactions,
        state.categories,
        'expense',
        currency,
        state.exchangeRates,
      ),
    [filteredTransactions, state.categories, currency, state.exchangeRates],
  );

  const incomeBreakdown = useMemo(
    () =>
      calculateCategoryBreakdown(
        filteredTransactions,
        state.categories,
        'income',
        currency,
        state.exchangeRates,
      ),
    [filteredTransactions, state.categories, currency, state.exchangeRates],
  );

  const last6Months = useMemo(() => {
    const months: string[] = [];
    let cursor = currentMonthKey;
    for (let i = 0; i < 6; i++) {
      months.unshift(cursor);
      cursor = getPreviousMonthKey(cursor);
    }
    return months;
  }, [currentMonthKey]);

  const monthlySeries = useMemo(
    () =>
      calculateMonthlySeries(
        state.transactions,
        last6Months,
        lang,
        currency,
        state.exchangeRates,
      ),
    [state.transactions, last6Months, lang, currency, state.exchangeRates],
  );

  const budgetStatuses = useMemo(
    () =>
      calculateBudgetStatuses(
        state.budgets,
        state.categories,
        state.transactions,
        currentMonthKey,
        currency,
        state.exchangeRates,
      ),
    [state.budgets, state.categories, state.transactions, currentMonthKey, currency, state.exchangeRates],
  );

  const insights = useMemo(
    () =>
      deriveFinancialInsights(
        state.transactions,
        state.categories,
        currentMonthKey,
        currency,
        state.exchangeRates,
      ),
    [state.transactions, state.categories, currentMonthKey, currency, state.exchangeRates],
  );

  const getInsightCopy = (insight: (typeof insights)[number]) => {
    if (insight.id === 'largest-category') {
      return {
        title: t(lang, 'insightLargestCategoryTitle'),
        detail: t(lang, 'insightLargestCategoryDetail', insight.params),
      };
    }
    if (insight.id === 'biggest-expense') {
      return {
        title: t(lang, 'insightBiggestExpenseTitle'),
        detail: t(lang, 'insightBiggestExpenseDetail', insight.params),
      };
    }
    if (insight.id === 'month-change') {
      return {
        title: t(lang, 'insightMonthChangeTitle'),
        detail: t(
          lang,
          insight.titleKey === 'insightSpendingDown'
            ? 'insightSpendingDownDetail'
            : 'insightSpendingUpDetail',
          insight.params,
        ),
      };
    }
    if (insight.id === 'savings-rate') {
      return {
        title: t(lang, 'insightSavingsRateTitle'),
        detail: t(lang, 'insightSavingsRateDetail', insight.params),
      };
    }
    if (insight.id === 'most-frequent') {
      return {
        title: t(lang, 'insightMostFrequentTitle'),
        detail: t(lang, 'insightMostFrequentDetail', insight.params),
      };
    }
    if (insight.id === 'category-increase') {
      return {
        title: t(lang, 'insightCategoryUptickTitle'),
        detail: t(lang, 'insightCategoryUptickDetail', insight.params),
      };
    }
    return { title: insight.title, detail: insight.detail };
  };

  const handleExportCsv = () => {
    const csv = generateTransactionsCsv(filteredTransactions, state.categories, state.wallets);
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `moneyflow-analytics-${range}.csv`;
    a.click();
    URL.revokeObjectURL(url);
    pushToast(t(lang, 'toastExportedCsv'));
  };

  const buildCategoryBreakdownRows = () => {
    const total = summary.totalExpenses > 0 ? summary.totalExpenses : 1;
    return expenseBreakdown.map((item) => ({
      categoryName: item.name,
      amount: item.amount,
      percentage: (item.amount / total) * 100,
    }));
  };

  const handleExportExcel = () => {
    exportAnalyticsToExcel({
      transactions: filteredTransactions,
      categories: state.categories,
      wallets: state.wallets,
      currency,
      summary: {
        totalIncome: summary.totalIncome,
        totalExpense: summary.totalExpenses,
        netCashFlow: summary.netSavings,
      },
      categoryBreakdown: buildCategoryBreakdownRows(),
      filename: `moneyflow-analytics-${range}.xlsx`,
    });
    pushToast('Exported analytics to Excel (.xlsx)');
  };

  const handleExportPdf = () => {
    const activeRangeLabel = rangeOptions.find((r) => r.id === range)?.label ?? range;
    exportAnalyticsToPdf({
      transactions: filteredTransactions,
      categories: state.categories,
      wallets: state.wallets,
      currency,
      summary: {
        totalIncome: summary.totalIncome,
        totalExpense: summary.totalExpenses,
        netCashFlow: summary.netSavings,
      },
      categoryBreakdown: buildCategoryBreakdownRows(),
      periodLabel: activeRangeLabel,
      filename: `moneyflow-analytics-${range}.pdf`,
    });
    pushToast('Exported analytics to PDF');
  };

  const rangeOptions: Array<{ id: AnalyticsRangePreset; label: string }> = [
    { id: '7d', label: t(lang, 'range7d') },
    { id: '30d', label: t(lang, 'range30d') },
    { id: 'this_month', label: t(lang, 'rangeThisMonth') },
    { id: 'last_month', label: t(lang, 'rangeLastMonth') },
    { id: '3m', label: t(lang, 'range3m') },
    { id: 'year', label: t(lang, 'rangeYear') },
    { id: 'custom', label: t(lang, 'rangeCustom') },
  ];

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="font-serif-display text-4xl font-semibold text-[#29322C] dark:text-[#EFF2ED]">
            {t(lang, 'analyticsHeadline')}
          </h1>
          <p className="text-sm text-[#747E75] dark:text-[#ABB4AA] mt-1">
            {t(lang, 'analyticsSubtitle')}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={handleExportExcel}
            className="inline-flex items-center gap-1.5 px-3.5 py-2.5 rounded-xl border border-[#E7EBE4] dark:border-[#343D35] bg-[#FFFFFF] dark:bg-[#202722] hover:bg-[#EFF2EC] dark:hover:bg-[#272F29] text-xs font-semibold whitespace-nowrap transition-colors"
          >
            <FileSpreadsheet className="w-4 h-4 text-[#6D967B] dark:text-[#86B194]" />
            <span>Excel</span>
          </button>
          <button
            type="button"
            onClick={handleExportPdf}
            className="inline-flex items-center gap-1.5 px-3.5 py-2.5 rounded-xl border border-[#E7EBE4] dark:border-[#343D35] bg-[#FFFFFF] dark:bg-[#202722] hover:bg-[#EFF2EC] dark:hover:bg-[#272F29] text-xs font-semibold whitespace-nowrap transition-colors"
          >
            <FileText className="w-4 h-4 text-[#C98275] dark:text-[#D69689]" />
            <span>PDF</span>
          </button>
          <button
            type="button"
            onClick={handleExportCsv}
            className="inline-flex items-center gap-1.5 px-3.5 py-2.5 rounded-xl border border-[#E7EBE4] dark:border-[#343D35] bg-[#FFFFFF] dark:bg-[#202722] hover:bg-[#EFF2EC] dark:hover:bg-[#272F29] text-xs font-semibold whitespace-nowrap transition-colors"
          >
            <Download className="w-4 h-4 text-[#718A75] dark:text-[#91AA91]" />
            <span>{t(lang, 'exportCsv')}</span>
          </button>
        </div>
      </div>

      {/* Date Range Filters */}
      <div className="mf-card p-3 flex flex-wrap items-center gap-2">
        {rangeOptions.map((item) => (
          <button
            key={item.id}
            type="button"
            onClick={() => setRange(item.id)}
            className={`px-3 py-1.5 rounded-xl text-xs font-medium transition-colors whitespace-nowrap ${
              range === item.id
                ? 'bg-[#E8EEE6] dark:bg-[#273329] text-[#5D765F] dark:text-[#A9C2A9]'
                : 'text-[#747E75] dark:text-[#ABB4AA] hover:text-[#29322C] dark:hover:text-[#EFF2ED]'
            }`}
          >
            {item.label}
          </button>
        ))}
        {range === 'custom' && (
          <div className="flex items-center gap-2 ml-auto text-xs">
            <CustomDatePicker
              value={customFrom}
              onChange={setCustomFrom}
              className="!py-1.5 !px-2.5 !text-xs !rounded-lg min-w-[140px]"
            />
            <span>{t(lang, 'toWord')}</span>
            <CustomDatePicker
              value={customTo}
              onChange={setCustomTo}
              className="!py-1.5 !px-2.5 !text-xs !rounded-lg min-w-[140px]"
            />
          </div>
        )}
      </div>

      {summary.hasUnconverted && (
        <div className="rounded-xl border border-[#BEA16D]/40 bg-[#BEA16D]/10 px-4 py-2.5 text-xs text-[#747E75] dark:text-[#D0B37C]">
          {t(lang, 'unconvertedForeignNote', {
            amounts: formatCurrencyBuckets(summary.unconvertedByCurrency),
          })}
        </div>
      )}

      {/* Summary Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
        <div className="mf-card p-5">
          <div className="text-xs text-[#747E75] dark:text-[#ABB4AA]">{t(lang, 'totalIncome')}</div>
          <div className="text-xl font-semibold text-[#6D967B] dark:text-[#86B194] tabular-nums mt-1.5">
            {formatMoney(summary.totalIncome, currency)}
          </div>
        </div>
        <div className="mf-card p-5">
          <div className="text-xs text-[#747E75] dark:text-[#ABB4AA]">{t(lang, 'totalExpenses')}</div>
          <div className="text-xl font-semibold text-[#C98275] dark:text-[#D69689] tabular-nums mt-1.5">
            {formatMoney(summary.totalExpenses, currency)}
          </div>
        </div>
        <div className="mf-card p-5">
          <div className="text-xs text-[#747E75] dark:text-[#ABB4AA]">{t(lang, 'netSavings')}</div>
          <div className="text-xl font-semibold tabular-nums mt-1.5">
            {formatMoney(summary.netSavings, currency)}
          </div>
        </div>
        <div className="mf-card p-5">
          <div className="text-xs text-[#747E75] dark:text-[#ABB4AA]">{t(lang, 'savingsRate')}</div>
          <div className="text-xl font-semibold text-[#5D765F] dark:text-[#A9C2A9] tabular-nums mt-1.5">
            {summary.savingsRate}%
          </div>
        </div>
      </div>

      {/* Charts Row 1 */}
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-6">
        <div className="mf-card p-6 xl:col-span-7 min-w-0">
          <h2 className="font-serif-display text-2xl font-semibold text-[#29322C] dark:text-[#EFF2ED]">
            {t(lang, 'incomeVsExpenses')}
          </h2>
          <p className="text-xs text-[#747E75] dark:text-[#ABB4AA] mb-4">{t(lang, 'sixMonthTrajectory')}</p>
          <div className="h-[250px] w-full">
            <ResponsiveContainer width="100%" height="100%">
              <LineChart data={monthlySeries}>
                <CartesianGrid strokeDasharray="3 3" stroke="var(--mf-border)" vertical={false} />
                <XAxis dataKey="label" tick={{ fontSize: 12, fill: 'var(--mf-muted)' }} axisLine={false} tickLine={false} />
                <YAxis
                  tickFormatter={(v) => formatShortMoney(v, currency, lang)}
                  tick={{ fontSize: 11, fill: 'var(--mf-muted)' }}
                  axisLine={false}
                  tickLine={false}
                />
                <Tooltip
                  formatter={(v) => formatMoney(Number(v ?? 0), currency)}
                  contentStyle={{
                    borderRadius: '12px',
                    border: '1px solid var(--mf-border)',
                    backgroundColor: 'var(--mf-card)',
                    color: 'var(--mf-text)',
                    fontSize: '12px',
                  }}
                />
                <Line
                  type="monotone"
                  dataKey="income"
                  name={t(lang, 'incomeType')}
                  stroke="#6D967B"
                  strokeWidth={2.5}
                  dot={{ r: 3.5 }}
                  isAnimationActive={false}
                />
                <Line
                  type="monotone"
                  dataKey="expenses"
                  name={t(lang, 'expensesType')}
                  stroke="#C98275"
                  strokeWidth={2.5}
                  dot={{ r: 3.5 }}
                  isAnimationActive={false}
                />
              </LineChart>
            </ResponsiveContainer>
          </div>
        </div>

        <div className="mf-card p-6 xl:col-span-5 min-w-0">
          <h2 className="font-serif-display text-2xl font-semibold text-[#29322C] dark:text-[#EFF2ED]">
            {t(lang, 'spendingBreakdown')}
          </h2>
          <p className="text-xs text-[#747E75] dark:text-[#ABB4AA] mb-2">{t(lang, 'filteredPeriodAllocation')}</p>
          {expenseBreakdown.length === 0 ? (
            <div className="py-20 text-center text-sm text-[#747E75] dark:text-[#ABB4AA]">
              {t(lang, 'noExpenseDataRange')}
            </div>
          ) : (
            <div className="h-[250px] w-full">
              <ResponsiveContainer width="100%" height="100%">
                <PieChart>
                  <Pie
                    data={expenseBreakdown}
                    dataKey="amount"
                    nameKey="name"
                    cx="50%"
                    cy="50%"
                    innerRadius={56}
                    outerRadius={88}
                    paddingAngle={2}
                    stroke="none"
                    isAnimationActive={false}
                  >
                    {expenseBreakdown.map((item) => (
                      <Cell key={item.name} fill={item.color} />
                    ))}
                  </Pie>
                  <Tooltip
                    formatter={(v) => formatMoney(Number(v ?? 0), currency)}
                    contentStyle={{
                      borderRadius: '12px',
                      border: '1px solid var(--mf-border)',
                      backgroundColor: 'var(--mf-card)',
                      color: 'var(--mf-text)',
                      fontSize: '12px',
                    }}
                  />
                </PieChart>
              </ResponsiveContainer>
            </div>
          )}
        </div>
      </div>

      {/* Charts Row 2 */}
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-6">
        <div className="mf-card p-6 xl:col-span-6 min-w-0">
          <h2 className="font-serif-display text-2xl font-semibold text-[#29322C] dark:text-[#EFF2ED]">
            {t(lang, 'monthlyCashFlow')}
          </h2>
          <p className="text-xs text-[#747E75] dark:text-[#ABB4AA] mb-4">{t(lang, 'netRetainedSurplus')}</p>
          <div className="h-[230px] w-full">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={monthlySeries}>
                <CartesianGrid strokeDasharray="3 3" stroke="var(--mf-border)" vertical={false} />
                <XAxis dataKey="label" tick={{ fontSize: 12, fill: 'var(--mf-muted)' }} axisLine={false} tickLine={false} />
                <YAxis
                  tickFormatter={(v) => formatShortMoney(v, currency, lang)}
                  tick={{ fontSize: 11, fill: 'var(--mf-muted)' }}
                  axisLine={false}
                  tickLine={false}
                />
                <Tooltip
                  formatter={(v) => formatMoney(Number(v ?? 0), currency)}
                  contentStyle={{
                    borderRadius: '12px',
                    border: '1px solid var(--mf-border)',
                    backgroundColor: 'var(--mf-card)',
                    color: 'var(--mf-text)',
                    fontSize: '12px',
                  }}
                />
                <Bar
                  dataKey="net"
                  name={t(lang, 'netCashFlow')}
                  fill="#718A75"
                  radius={[8, 8, 0, 0]}
                  isAnimationActive={false}
                />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>

        <div className="mf-card p-6 xl:col-span-6 min-w-0">
          <h2 className="font-serif-display text-2xl font-semibold text-[#29322C] dark:text-[#EFF2ED]">
            {t(lang, 'spendingTrends')}
          </h2>
          <p className="text-xs text-[#747E75] dark:text-[#ABB4AA] mb-4">{t(lang, 'monthlyExpenseCurve')}</p>
          <div className="h-[230px] w-full">
            <ResponsiveContainer width="100%" height="100%">
              <AreaChart data={monthlySeries}>
                <CartesianGrid strokeDasharray="3 3" stroke="var(--mf-border)" vertical={false} />
                <XAxis dataKey="label" tick={{ fontSize: 12, fill: 'var(--mf-muted)' }} axisLine={false} tickLine={false} />
                <YAxis
                  tickFormatter={(v) => formatShortMoney(v, currency, lang)}
                  tick={{ fontSize: 11, fill: 'var(--mf-muted)' }}
                  axisLine={false}
                  tickLine={false}
                />
                <Tooltip
                  formatter={(v) => formatMoney(Number(v ?? 0), currency)}
                  contentStyle={{
                    borderRadius: '12px',
                    border: '1px solid var(--mf-border)',
                    backgroundColor: 'var(--mf-card)',
                    color: 'var(--mf-text)',
                    fontSize: '12px',
                  }}
                />
                <Area
                  type="monotone"
                  dataKey="expenses"
                  name={t(lang, 'expensesType')}
                  stroke="#C98275"
                  fill="#C98275"
                  fillOpacity={0.18}
                  strokeWidth={2}
                  isAnimationActive={false}
                />
              </AreaChart>
            </ResponsiveContainer>
          </div>
        </div>
      </div>

      {/* Income Sources + Budget Utilization + Financial Insights */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        <div className="mf-card p-6">
          <h3 className="font-serif-display text-2xl font-semibold mb-4">
            {t(lang, 'incomeSources')}
          </h3>
          {incomeBreakdown.length === 0 ? (
            <p className="text-xs text-[#747E75] dark:text-[#ABB4AA]">{t(lang, 'noIncomeRange')}</p>
          ) : (
            <ul className="space-y-3">
              {incomeBreakdown.map((item) => (
                <li key={item.name} className="space-y-1">
                  <div className="flex justify-between text-xs">
                    <span className="font-medium">{item.name}</span>
                    <span className="tabular-nums text-[#6D967B] dark:text-[#86B194] font-semibold">
                      {formatMoney(item.amount, currency)} ({item.percentage}%)
                    </span>
                  </div>
                  <div className="h-1.5 rounded-full bg-[#EFF2EC] dark:bg-[#272F29] overflow-hidden">
                    <div
                      className="h-full w-full rounded-full transition-transform duration-300 origin-left"
                      style={{
                        transform: `scaleX(${Math.max(0, Math.min(1, item.percentage / 100))})`,
                        backgroundColor: item.color,
                      }}
                    />
                  </div>
                </li>
              ))}
            </ul>
          )}
        </div>

        <div className="mf-card p-6">
          <h3 className="font-serif-display text-2xl font-semibold mb-4">
            {t(lang, 'budgetUtilization')}
          </h3>
          {budgetStatuses.length === 0 ? (
            <p className="text-xs text-[#747E75] dark:text-[#ABB4AA]">{t(lang, 'noBudgetsMonth')}</p>
          ) : (
            <ul className="space-y-3">
              {budgetStatuses.slice(0, 5).map(({ category, utilizationPct, status }) => (
                <li key={category.id} className="space-y-1">
                  <div className="flex justify-between text-xs">
                    <span className="font-medium">{category.name}</span>
                    <span className="tabular-nums text-[#747E75] dark:text-[#ABB4AA]">{utilizationPct}%</span>
                  </div>
                  <div className="h-1.5 rounded-full bg-[#EFF2EC] dark:bg-[#272F29] overflow-hidden">
                    <div
                      className="h-full w-full rounded-full transition-transform duration-300 origin-left"
                      style={{
                        transform: `scaleX(${Math.max(0, Math.min(1, utilizationPct / 100))})`,
                        backgroundColor: status === 'exceeded' ? '#C98275' : '#718A75',
                      }}
                    />
                  </div>
                </li>
              ))}
            </ul>
          )}
        </div>

        <div className="mf-card p-6">
          <h3 className="font-serif-display text-2xl font-semibold mb-4">
            {t(lang, 'financialInsights')}
          </h3>
          {insights.length === 0 ? (
            <p className="text-xs text-[#747E75] dark:text-[#ABB4AA]">{t(lang, 'noInsightsYet')}</p>
          ) : (
            <ul className="space-y-3">
              {insights.map((insight) => {
                const copy = getInsightCopy(insight);
                return (
                  <li
                    key={insight.id}
                    className="p-3 rounded-xl bg-[#F6F7F4] dark:bg-[#272F29]/70 border border-[#E7EBE4] dark:border-[#343D35]"
                  >
                    <div className="text-xs font-semibold text-[#29322C] dark:text-[#EFF2ED]">
                      {copy.title}
                    </div>
                    <p className="text-xs text-[#747E75] dark:text-[#ABB4AA] mt-0.5 leading-relaxed">
                      {copy.detail}
                    </p>
                  </li>
                );
              })}
            </ul>
          )}
        </div>
      </div>
    </div>
  );
};
