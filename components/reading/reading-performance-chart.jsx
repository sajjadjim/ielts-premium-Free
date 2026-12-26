'use client';

import {
  ResponsiveContainer,
  AreaChart,
  Area,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
} from 'recharts';
import { BarChart3 } from 'lucide-react';

export function ReadingPerformanceChart({ data = [] }) {
  const hasBanded = data.some((d) => d.band !== null);

  if (data.length === 0) {
    return (
      <div className="flex h-60 flex-col items-center justify-center rounded-xl border border-dashed border-border bg-muted/30 px-6 text-center">
        <BarChart3 className="h-8 w-8 text-muted-foreground/60" />
        <p className="mt-3 text-sm font-medium text-foreground">No reading results yet</p>
        <p className="mt-1 text-xs text-muted-foreground">
          Complete a published reading test to see your raw score and band progression here.
        </p>
      </div>
    );
  }

  return (
    <div className="h-64 w-full">
      <ResponsiveContainer width="100%" height="100%">
        <AreaChart data={data} margin={{ top: 10, right: 16, left: -12, bottom: 0 }}>
          <defs>
            <linearGradient id="readingScoreGrad" x1="0" y1="0" x2="0" y2="1">
              <stop offset="5%" stopColor="#2563EB" stopOpacity={0.28} />
              <stop offset="95%" stopColor="#2563EB" stopOpacity={0} />
            </linearGradient>
          </defs>
          <CartesianGrid strokeDasharray="3 3" stroke="hsl(var(--border))" />
          <XAxis
            dataKey="label"
            tick={{ fontSize: 12, fill: 'hsl(var(--muted-foreground))' }}
            axisLine={false}
            tickLine={false}
          />
          <YAxis
            domain={hasBanded ? [0, 9] : [0, 40]}
            tick={{ fontSize: 12, fill: 'hsl(var(--muted-foreground))' }}
            axisLine={false}
            tickLine={false}
          />
          <Tooltip
            contentStyle={{
              backgroundColor: 'hsl(var(--card))',
              borderColor: 'hsl(var(--border))',
              borderRadius: '12px',
              fontSize: '12px',
            }}
            formatter={(value) => [
              hasBanded ? `Band ${Number(value).toFixed(1)}` : `${value} / 40`,
              hasBanded ? 'Estimated Band' : 'Raw Score',
            ]}
            labelFormatter={(_, payload) => payload?.[0]?.payload?.title || ''}
          />
          <Area
            type="monotone"
            dataKey={hasBanded ? 'band' : 'rawScore'}
            stroke="#2563EB"
            strokeWidth={2.5}
            fill="url(#readingScoreGrad)"
            dot={{ r: 4, fill: '#2563EB' }}
            activeDot={{ r: 6 }}
          />
        </AreaChart>
      </ResponsiveContainer>
    </div>
  );
}
