import { useId, useState } from 'react';
import { BarChart2, TrendingUp } from 'lucide-react';

interface Point {
  x: number;
  y: number;
}

function buildSmoothLinePath(points: Point[]): string {
  if (points.length === 0) return '';
  if (points.length === 1) return `M ${points[0].x} ${points[0].y}`;
  let d = `M ${points[0].x.toFixed(1)} ${points[0].y.toFixed(1)}`;
  for (let i = 0; i < points.length - 1; i++) {
    const p0 = points[i];
    const p1 = points[i + 1];
    const midX = ((p0.x + p1.x) / 2).toFixed(1);
    d += ` C ${midX} ${p0.y.toFixed(1)}, ${midX} ${p1.y.toFixed(1)}, ${p1.x.toFixed(1)} ${p1.y.toFixed(1)}`;
  }
  return d;
}

function buildAreaPath(points: Point[], baselineY: number): string {
  if (points.length === 0) return '';
  const line = buildSmoothLinePath(points);
  const last = points[points.length - 1];
  const first = points[0];
  return `${line} L ${last.x.toFixed(1)} ${baselineY} L ${first.x.toFixed(1)} ${baselineY} Z`;
}

export interface DualSeriesItem {
  key: string;
  label: string;
  income: number;
  expense: number;
}

export function DualLineAreaChart({
  data,
  activeKey,
  formatValue,
}: {
  data: DualSeriesItem[];
  activeKey?: string;
  formatValue: (v: number) => string;
}) {
  const uid = useId();
  const [mode, setMode] = useState<'bar' | 'area'>(() => {
    try {
      return localStorage.getItem('pockitry_income_chart') === 'area' ? 'area' : 'bar';
    } catch {
      return 'bar';
    }
  });
  const defaultIdx = Math.max(
    0,
    activeKey ? data.findIndex((d) => d.key === activeKey) : data.length - 1,
  );
  const [selectedIdx, setSelectedIdx] = useState<number>(defaultIdx);
  const safeIdx = selectedIdx >= 0 && selectedIdx < data.length ? selectedIdx : data.length - 1;
  const activeItem = data[safeIdx];
  const maxVal = Math.max(...data.flatMap((d) => [d.income, d.expense]), 1);

  const toggleMode = (next: 'bar' | 'area') => {
    setMode(next);
    try {
      localStorage.setItem('pockitry_income_chart', next);
    } catch {
      // Ignore storage errors
    }
  };

  const width = 320;
  const height = 104;
  const padX = 18;
  const padTop = 10;
  const baselineY = 92;
  const plotH = baselineY - padTop;
  const stepX = data.length > 1 ? (width - padX * 2) / (data.length - 1) : 0;
  const incPts: Point[] = data.map((d, i) => ({
    x: padX + i * stepX,
    y: baselineY - (d.income / maxVal) * plotH,
  }));
  const expPts: Point[] = data.map((d, i) => ({
    x: padX + i * stepX,
    y: baselineY - (d.expense / maxVal) * plotH,
  }));
  const colW = data.length > 1 ? stepX : width;

  return (
    <div className="space-y-2">
      <div className="flex items-center justify-between gap-2 px-1">
        {activeItem ? (
          <div className="flex items-center gap-2.5 text-[11.5px] tabular-nums min-w-0">
            <span className="font-semibold text-[var(--text-secondary)]">{activeItem.label}</span>
            <span className="font-semibold text-[var(--status-income)]">
              +{formatValue(activeItem.income)}
            </span>
            <span className="font-semibold text-[var(--status-expense)]">
              -{formatValue(activeItem.expense)}
            </span>
          </div>
        ) : (
          <span />
        )}

        <div className="inline-flex p-0.5 rounded-lg bg-[var(--bg-surface-muted)] shrink-0">
          <button
            type="button"
            onClick={() => toggleMode('bar')}
            aria-label="Bar chart"
            className={`px-2 py-1 rounded-md text-[11px] font-semibold flex items-center gap-1 transition-colors cursor-pointer ${
              mode === 'bar'
                ? 'bg-[var(--bg-surface)] text-[var(--brand-primary)] shadow-xs'
                : 'text-[var(--text-muted)]'
            }`}
          >
            <BarChart2 className="w-3 h-3" />
          </button>
          <button
            type="button"
            onClick={() => toggleMode('area')}
            aria-label="Line chart"
            className={`px-2 py-1 rounded-md text-[11px] font-semibold flex items-center gap-1 transition-colors cursor-pointer ${
              mode === 'area'
                ? 'bg-[var(--bg-surface)] text-[var(--brand-primary)] shadow-xs'
                : 'text-[var(--text-muted)]'
            }`}
          >
            <TrendingUp className="w-3 h-3" />
          </button>
        </div>
      </div>

      {mode === 'bar' ? (
        <div className="grid grid-cols-6 gap-2 items-end h-28 pt-1">
          {data.map((item, i) => {
            const incH = Math.max(4, Math.round((item.income / maxVal) * 82));
            const expH = Math.max(4, Math.round((item.expense / maxVal) * 82));
            const isSel = i === safeIdx;
            const isCurrent = item.key === activeKey;
            return (
              <button
                key={item.key}
                type="button"
                onClick={() => setSelectedIdx(i)}
                className={`flex flex-col items-center gap-1.5 rounded-xl py-1 transition-colors cursor-pointer ${
                  isSel ? 'bg-[var(--bg-surface-muted)]/70' : 'hover:bg-[var(--bg-surface-muted)]/40'
                }`}
              >
                <div className="flex items-end gap-1 h-[82px]">
                  <div
                    className="w-3 rounded-t-md bg-[var(--status-income)] transition-all"
                    style={{
                      height: `${item.income === 0 ? 4 : incH}px`,
                      opacity: item.income === 0 ? 0.25 : 1,
                    }}
                  />
                  <div
                    className="w-3 rounded-t-md bg-[var(--status-expense)] transition-all"
                    style={{
                      height: `${item.expense === 0 ? 4 : expH}px`,
                      opacity: item.expense === 0 ? 0.25 : 1,
                    }}
                  />
                </div>
                <span
                  className={`text-[12px] leading-none ${
                    isSel || isCurrent
                      ? 'font-bold text-[var(--brand-primary)]'
                      : 'text-[var(--text-muted)]'
                  }`}
                >
                  {item.label}
                </span>
              </button>
            );
          })}
        </div>
      ) : (
        <>
          <svg viewBox={`0 0 ${width} ${height}`} className="w-full h-26 overflow-visible select-none">
            <defs>
              <linearGradient id={`${uid}-inc`} x1="0" y1="0" x2="0" y2="1">
                <stop offset="0%" stopColor="var(--status-income)" stopOpacity="0.28" />
                <stop offset="100%" stopColor="var(--status-income)" stopOpacity="0.01" />
              </linearGradient>
              <linearGradient id={`${uid}-exp`} x1="0" y1="0" x2="0" y2="1">
                <stop offset="0%" stopColor="var(--status-expense)" stopOpacity="0.24" />
                <stop offset="100%" stopColor="var(--status-expense)" stopOpacity="0.01" />
              </linearGradient>
            </defs>

            {[0, 0.5, 1].map((t) => {
              const y = padTop + plotH * t;
              return (
                <line
                  key={t}
                  x1={padX}
                  x2={width - padX}
                  y1={y}
                  y2={y}
                  stroke="var(--border-subtle)"
                  strokeDasharray="3 3"
                  strokeWidth="1"
                />
              );
            })}

            {incPts[safeIdx] && (
              <line
                x1={incPts[safeIdx].x}
                x2={incPts[safeIdx].x}
                y1={padTop}
                y2={baselineY}
                stroke="var(--border-subtle)"
                strokeWidth="1.2"
              />
            )}

            <path d={buildAreaPath(incPts, baselineY)} fill={`url(#${uid}-inc)`} />
            <path d={buildAreaPath(expPts, baselineY)} fill={`url(#${uid}-exp)`} />
            <path
              d={buildSmoothLinePath(incPts)}
              fill="none"
              stroke="var(--status-income)"
              strokeWidth="2.2"
              strokeLinecap="round"
            />
            <path
              d={buildSmoothLinePath(expPts)}
              fill="none"
              stroke="var(--status-expense)"
              strokeWidth="2.2"
              strokeLinecap="round"
            />

            {data.map((d, i) => {
              const ip = incPts[i];
              const ep = expPts[i];
              const isSel = i === safeIdx;
              return (
                <g
                  key={d.key}
                  onClick={() => setSelectedIdx(i)}
                  onMouseEnter={() => setSelectedIdx(i)}
                  className="cursor-pointer"
                >
                  <rect x={ip.x - colW / 2} y={0} width={colW} height={height} fill="transparent" />
                  <circle
                    cx={ip.x}
                    cy={ip.y}
                    r={isSel ? 4 : 2.5}
                    fill="var(--status-income)"
                    stroke="var(--bg-surface)"
                    strokeWidth="1.5"
                  />
                  <circle
                    cx={ep.x}
                    cy={ep.y}
                    r={isSel ? 4 : 2.5}
                    fill="var(--status-expense)"
                    stroke="var(--bg-surface)"
                    strokeWidth="1.5"
                  />
                </g>
              );
            })}
          </svg>

          <div className="grid grid-cols-6 text-center">
            {data.map((d, i) => (
              <button
                key={d.key}
                type="button"
                onClick={() => setSelectedIdx(i)}
                className={`text-[12px] cursor-pointer ${
                  i === safeIdx || d.key === activeKey
                    ? 'font-bold text-[var(--brand-primary)]'
                    : 'text-[var(--text-muted)]'
                }`}
              >
                {d.label}
              </button>
            ))}
          </div>
        </>
      )}
    </div>
  );
}

export interface SingleSeriesItem {
  key: string;
  label: string;
  expense: number;
}

export function SpendingAreaChart({
  data,
  formatValue,
}: {
  data: SingleSeriesItem[];
  formatValue: (v: number) => string;
}) {
  const uid = useId();
  const [mode, setMode] = useState<'area' | 'bar'>(() => {
    try {
      return localStorage.getItem('pockitry_spending_chart') === 'bar' ? 'bar' : 'area';
    } catch {
      return 'area';
    }
  });
  const [selectedIdx, setSelectedIdx] = useState<number>(Math.max(0, data.length - 1));
  const safeIdx = selectedIdx >= 0 && selectedIdx < data.length ? selectedIdx : data.length - 1;
  const activeItem = data[safeIdx];

  const toggleMode = (next: 'area' | 'bar') => {
    setMode(next);
    try {
      localStorage.setItem('pockitry_spending_chart', next);
    } catch {
      // Ignore storage errors
    }
  };

  const width = 320;
  const height = 96;
  const padX = 18;
  const padTop = 10;
  const baselineY = 82;
  const plotH = baselineY - padTop;
  const maxVal = Math.max(...data.map((d) => d.expense), 1);
  const stepX = data.length > 1 ? (width - padX * 2) / (data.length - 1) : 0;

  const pts: Point[] = data.map((d, i) => ({
    x: padX + i * stepX,
    y: baselineY - (d.expense / maxVal) * plotH,
  }));
  const colW = data.length > 1 ? stepX : width;

  return (
    <div className="space-y-2">
      <div className="flex items-center justify-between gap-2 px-1">
        {activeItem ? (
          <div className="flex items-center gap-2.5 text-[11.5px] tabular-nums">
            <span className="font-semibold text-[var(--text-secondary)]">{activeItem.label}</span>
            <span className="font-bold text-[var(--status-expense)]">
              {formatValue(activeItem.expense)}
            </span>
          </div>
        ) : (
          <span />
        )}

        <div className="inline-flex p-0.5 rounded-lg bg-[var(--bg-surface-muted)] shrink-0">
          <button
            type="button"
            onClick={() => toggleMode('area')}
            aria-label="Area chart"
            className={`px-2 py-1 rounded-md text-[11px] font-semibold flex items-center gap-1 transition-colors cursor-pointer ${
              mode === 'area'
                ? 'bg-[var(--bg-surface)] text-[var(--status-expense)] shadow-xs'
                : 'text-[var(--text-muted)]'
            }`}
          >
            <TrendingUp className="w-3 h-3" />
          </button>
          <button
            type="button"
            onClick={() => toggleMode('bar')}
            aria-label="Bar chart"
            className={`px-2 py-1 rounded-md text-[11px] font-semibold flex items-center gap-1 transition-colors cursor-pointer ${
              mode === 'bar'
                ? 'bg-[var(--bg-surface)] text-[var(--status-expense)] shadow-xs'
                : 'text-[var(--text-muted)]'
            }`}
          >
            <BarChart2 className="w-3 h-3" />
          </button>
        </div>
      </div>

      {mode === 'bar' ? (
        <div className="grid grid-cols-6 gap-2 items-end h-24 pt-1">
          {data.map((item, i) => {
            const h = Math.max(4, Math.round((item.expense / maxVal) * 68));
            const isSel = i === safeIdx;
            return (
              <button
                key={item.key}
                type="button"
                onClick={() => setSelectedIdx(i)}
                className={`flex flex-col items-center gap-1.5 rounded-xl py-1 transition-colors cursor-pointer ${
                  isSel ? 'bg-[var(--bg-surface-muted)]/70' : 'hover:bg-[var(--bg-surface-muted)]/40'
                }`}
              >
                <div
                  className="w-5 rounded-t-lg bg-[var(--status-expense)] transition-all"
                  style={{
                    height: `${item.expense === 0 ? 4 : h}px`,
                    opacity: item.expense === 0 ? 0.22 : 0.9,
                  }}
                />
                <span
                  className={`text-[12px] leading-none ${
                    isSel ? 'font-bold text-[var(--status-expense)]' : 'text-[var(--text-muted)]'
                  }`}
                >
                  {item.label}
                </span>
              </button>
            );
          })}
        </div>
      ) : (
        <>

      <svg viewBox={`0 0 ${width} ${height}`} className="w-full h-24 overflow-visible select-none">
        <defs>
          <linearGradient id={`${uid}-trend`} x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor="var(--status-expense)" stopOpacity="0.32" />
            <stop offset="100%" stopColor="var(--status-expense)" stopOpacity="0.02" />
          </linearGradient>
        </defs>

        {[0, 0.5, 1].map((t) => {
          const y = padTop + plotH * t;
          return (
            <line
              key={t}
              x1={padX}
              x2={width - padX}
              y1={y}
              y2={y}
              stroke="var(--border-subtle)"
              strokeDasharray="3 3"
              strokeWidth="1"
            />
          );
        })}

        {pts[safeIdx] && (
          <line
            x1={pts[safeIdx].x}
            x2={pts[safeIdx].x}
            y1={padTop}
            y2={baselineY}
            stroke="var(--border-subtle)"
            strokeWidth="1.2"
          />
        )}

        <path d={buildAreaPath(pts, baselineY)} fill={`url(#${uid}-trend)`} />
        <path
          d={buildSmoothLinePath(pts)}
          fill="none"
          stroke="var(--status-expense)"
          strokeWidth="2.4"
          strokeLinecap="round"
        />

        {data.map((d, i) => {
          const p = pts[i];
          const isSel = i === safeIdx;
          return (
            <g
              key={d.key}
              onClick={() => setSelectedIdx(i)}
              onMouseEnter={() => setSelectedIdx(i)}
              className="cursor-pointer"
            >
              <rect
                x={p.x - colW / 2}
                y={0}
                width={colW}
                height={height}
                fill="transparent"
              />
              <circle
                cx={p.x}
                cy={p.y}
                r={isSel ? 4.5 : 3}
                fill="var(--status-expense)"
                stroke="var(--bg-surface)"
                strokeWidth="1.5"
              />
            </g>
          );
        })}
      </svg>

      <div className="grid grid-cols-6 text-center">
        {data.map((d, i) => (
          <button
            key={d.key}
            type="button"
            onClick={() => setSelectedIdx(i)}
            className={`text-[12px] cursor-pointer ${
              i === safeIdx
                ? 'font-bold text-[var(--status-expense)]'
                : 'text-[var(--text-muted)]'
            }`}
          >
            {d.label}
          </button>
        ))}
      </div>
        </>
      )}
    </div>
  );
}
