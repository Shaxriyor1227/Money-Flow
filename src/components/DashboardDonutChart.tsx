import React from 'react';
import { Cell, Pie, PieChart, ResponsiveContainer, Tooltip } from 'recharts';
import { formatMoney, type CategoryBreakdownItem } from '../utils/finance';
import type { CurrencyCode } from '../types/finance';

interface DashboardDonutChartProps {
  data: CategoryBreakdownItem[];
  currency: CurrencyCode;
  totalSpentLabel: string;
  totalExpenses: number;
}

const DashboardDonutChart: React.FC<DashboardDonutChartProps> = ({
  data,
  currency,
  totalSpentLabel,
  totalExpenses,
}) => {
  return (
    <div className="my-4 relative h-[220px] w-full">
      <ResponsiveContainer width="100%" height="100%">
        <PieChart>
          <Pie
            data={data}
            dataKey="amount"
            nameKey="name"
            cx="50%"
            cy="50%"
            innerRadius={64}
            outerRadius={92}
            paddingAngle={2.5}
            stroke="none"
            isAnimationActive={false}
          >
            {data.map((entry) => (
              <Cell key={entry.name} fill={entry.color} />
            ))}
          </Pie>
          <Tooltip
            formatter={(value) => formatMoney(Number(value ?? 0), currency)}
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
      <div className="absolute inset-0 flex flex-col items-center justify-center pointer-events-none">
        <span className="text-[11px] text-[var(--mf-muted)]">{totalSpentLabel}</span>
        <span className="text-sm font-semibold text-[var(--mf-text)] tabular-nums mt-0.5">
          {formatMoney(totalExpenses, currency)}
        </span>
      </div>
    </div>
  );
};

export default DashboardDonutChart;
