import React, { useMemo, useState } from 'react';
import { MonthlyGroup, formatBRL } from '../utils/monthUtils';

interface RevenueChartProps {
  groups: MonthlyGroup[];
  taxRate: number;
  selectedMonthKey?: string;
  onSelectMonth?: (monthKey: string) => void;
  maxBars?: number;
}

export const RevenueChart: React.FC<RevenueChartProps> = ({
  groups,
  taxRate,
  selectedMonthKey,
  onSelectMonth,
  maxBars = 12,
}) => {
  const [hoveredKey, setHoveredKey] = useState<string | null>(null);

  // Ordenar cronologicamente (mais antigo à esquerda -> mais recente à direita)
  const chartData = useMemo(() => {
    return [...groups]
      .sort((a, b) => a.monthKey.localeCompare(b.monthKey))
      .slice(-maxBars);
  }, [groups, maxBars]);

  if (chartData.length === 0) {
    return (
      <div className="py-12 text-center text-xs text-zinc-500 dark:text-zinc-400">
        Processe ou importe notas fiscais para visualizar a evolução mensal.
      </div>
    );
  }

  const maxValue = Math.max(...chartData.map((g) => g.totalValue), 100);
  const hoveredGroup = chartData.find((g) => g.monthKey === hoveredKey) || null;

  const chartHeight = 190;
  const topPad = 14;
  const bottomPad = 26;
  const plotHeight = chartHeight - topPad - bottomPad;
  const viewWidth = Math.max(520, chartData.length * 64);
  const slotWidth = viewWidth / chartData.length;
  const barWidth = Math.min(34, Math.max(16, slotWidth * 0.54));

  const formatCompactBRL = (val: number) => {
    if (val >= 1000) {
      return `R$ ${(val / 1000).toFixed(val >= 10000 ? 0 : 1).replace('.', ',')}k`;
    }
    return `R$ ${val.toFixed(0)}`;
  };

  return (
    <div className="space-y-3">
      {/* Header/Legend + Active Hover Readout */}
      <div className="flex flex-wrap items-center justify-between gap-2 min-h-[24px]">
        <div className="flex items-center gap-4 text-[11px] text-zinc-500 dark:text-zinc-400">
          <span className="inline-flex items-center gap-1.5">
            <span className="w-2.5 h-2.5 rounded-[2px] bg-zinc-900 dark:bg-zinc-200 inline-block" />
            <span>Faturamento líquido</span>
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span className="w-2.5 h-2.5 rounded-[2px] bg-amber-500 dark:bg-amber-400 inline-block" />
            <span>Imposto ({taxRate.toFixed(1).replace('.', ',')}%)</span>
          </span>
        </div>

        {hoveredGroup ? (
          <div className="text-[11px] text-zinc-700 dark:text-zinc-300 flex flex-wrap items-center gap-2.5 tabular-nums">
            <span className="font-semibold text-zinc-900 dark:text-zinc-100">
              {hoveredGroup.shortLabel}:
            </span>
            <span>Bruto {hoveredGroup.totalValueFormatted}</span>
            <span className="text-amber-700 dark:text-amber-400">
              DAS {formatBRL(hoveredGroup.totalValue * (taxRate / 100))}
            </span>
            <span className="text-zinc-500">
              ({hoveredGroup.totalInvoices}{' '}
              {hoveredGroup.totalInvoices === 1 ? 'nota' : 'notas'})
            </span>
          </div>
        ) : (
          <span className="text-[11px] text-zinc-400">
            Passe o cursor sobre um mês para detalhar
          </span>
        )}
      </div>

      {/* SVG Plot */}
      <div className="w-full overflow-x-auto">
        <svg
          viewBox={`0 0 ${viewWidth} ${chartHeight}`}
          className="w-full h-48 min-w-[420px] select-none overflow-visible"
          role="img"
          aria-label="Gráfico de faturamento e imposto mensal"
        >
          {/* Grid lines */}
          {[0.25, 0.5, 0.75, 1].map((ratio) => {
            const y = topPad + plotHeight * (1 - ratio);
            return (
              <g key={ratio}>
                <line
                  x1={0}
                  y1={y}
                  x2={viewWidth}
                  y2={y}
                  stroke="currentColor"
                  strokeDasharray="3 3"
                  className="text-zinc-200 dark:text-zinc-800"
                />
                <text
                  x={2}
                  y={y - 3}
                  className="fill-zinc-400 dark:fill-zinc-500 text-[9px] tabular-nums"
                >
                  {formatCompactBRL(maxValue * ratio)}
                </text>
              </g>
            );
          })}

          {/* Baseline */}
          <line
            x1={0}
            y1={topPad + plotHeight}
            x2={viewWidth}
            y2={topPad + plotHeight}
            stroke="currentColor"
            className="text-zinc-300 dark:text-zinc-700"
          />

          {/* Bars */}
          {chartData.map((group, idx) => {
            const xCenter = idx * slotWidth + slotWidth / 2;
            const x = xCenter - barWidth / 2;
            const totalHeight = Math.max(
              3,
              (group.totalValue / maxValue) * plotHeight
            );
            const taxRatio = Math.min(Math.max(taxRate / 100, 0), 0.9);
            const taxHeight = group.totalValue > 0 ? Math.max(2, totalHeight * taxRatio) : 0;
            const netHeight = Math.max(1, totalHeight - taxHeight);

            const yTop = topPad + plotHeight - totalHeight;
            const yNet = yTop + taxHeight;

            const isSelected = selectedMonthKey === group.monthKey;
            const isHovered = hoveredKey === group.monthKey;

            return (
              <g
                key={group.monthKey}
                onMouseEnter={() => setHoveredKey(group.monthKey)}
                onMouseLeave={() => setHoveredKey(null)}
                onClick={() => onSelectMonth?.(group.monthKey)}
                className={onSelectMonth ? 'cursor-pointer' : undefined}
              >
                {/* Hover highlight column */}
                {(isHovered || isSelected) && (
                  <rect
                    x={x - 5}
                    y={topPad}
                    width={barWidth + 10}
                    height={plotHeight}
                    rx={4}
                    className="fill-zinc-200/50 dark:fill-zinc-800/50"
                  />
                )}

                {/* Tax slice (top) */}
                {taxHeight > 0 && (
                  <rect
                    x={x}
                    y={yTop}
                    width={barWidth}
                    height={taxHeight}
                    rx={2}
                    className="fill-amber-500 dark:fill-amber-400 transition-opacity"
                    opacity={hoveredKey && !isHovered ? 0.55 : 1}
                  />
                )}

                {/* Net revenue slice (bottom) */}
                <rect
                  x={x}
                  y={yNet}
                  width={barWidth}
                  height={netHeight}
                  rx={2}
                  className={
                    isSelected
                      ? 'fill-emerald-600 dark:fill-emerald-400'
                      : 'fill-zinc-900 dark:fill-zinc-200'
                  }
                  opacity={hoveredKey && !isHovered ? 0.55 : 1}
                />

                {/* Month label */}
                <text
                  x={xCenter}
                  y={chartHeight - 6}
                  textAnchor="middle"
                  className={`text-[10px] font-medium ${
                    isSelected || isHovered
                      ? 'fill-zinc-900 dark:fill-zinc-100'
                      : 'fill-zinc-500 dark:fill-zinc-400'
                  }`}
                >
                  {group.shortLabel}
                </text>
              </g>
            );
          })}
        </svg>
      </div>
    </div>
  );
};
