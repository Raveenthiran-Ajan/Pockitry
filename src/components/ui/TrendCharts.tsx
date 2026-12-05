import { useId, useState } from 'react';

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
  const defaultIdx = Math.max(
    0,
    activeKey ? data.findIndex((d) => d.key === activeKey) : data.length - 1,
  );
  const [selectedIdx, setSelectedIdx] = useState<number>(defaultIdx);
  const safeIdx = selectedIdx >= 0 && selectedIdx < data.length ? selectedIdx : data.length - 1;
  const activeItem = data[safeIdx];

  const width = 320;
  const height = 108;
  const padX = 18;
  const padTop = 10;
  const baselineY = 94;
  const plotH = baselineY - padTop;
  const maxVal = Math.max(...data.flatMap((d) => [d.income, d.expense]), 1);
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
      {activeItem && (
        <div className="flex items-center justify-between text-[11.5px] px-1 tabular-nums">
          <span className="font-semibold text-[var(--text-secondary)]">{activeItem.label}</span>
          <div className="flex items-center gap-3">
            <span className="font-semibold text-[var(--status-income)]">
              +{formatValue(activeItem.income)}
            </span>
            <span className="font-semibold text-[var(--status-expense)]">
              -{formatValue(activeItem.expense)}
            </span>
          </div>
        </div>
      )}

      <svg viewBox={`0 0 ${width} ${height}`} className="w-full h-28 overflow-visible select-none">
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

        {/* Horizontal dashed gridlines */}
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

        {/* Selected vertical guide */}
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

        {/* Areas */}
        <path d={buildAreaPath(incPts, baselineY)} fill={`url(#${uid}-inc)`} />
        <path d={buildAreaPath(expPts, baselineY)} fill={`url(#${uid}-exp)`} />

        {/* Lines */}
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

        {/* Nodes + Touch Hit Targets */}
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
              <rect
                x={ip.x - colW / 2}
                y={0}
                width={colW}
                height={height}
                fill="transparent"
              />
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
  const [selectedIdx, setSelectedIdx] = useState<number>(Math.max(0, data.length - 1));
  const safeIdx = selectedIdx >= 0 && selectedIdx < data.length ? selectedIdx : data.length - 1;
  const activeItem = data[safeIdx];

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
      {activeItem && (
        <div className="flex items-center justify-between text-[11.5px] px-1 tabular-nums">
          <span className="font-semibold text-[var(--text-secondary)]">{activeItem.label}</span>
          <span className="font-bold text-[var(--brand-primary)]">
            {formatValue(activeItem.expense)}
          </span>
        </div>
      )}

      <svg viewBox={`0 0 ${width} ${height}`} className="w-full h-24 overflow-visible select-none">
        <defs>
          <linearGradient id={`${uid}-trend`} x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor="var(--brand-primary)" stopOpacity="0.32" />
            <stop offset="100%" stopColor="var(--brand-primary)" stopOpacity="0.02" />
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
          stroke="var(--brand-primary)"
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
                fill="var(--brand-primary)"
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
                ? 'font-bold text-[var(--brand-primary)]'
                : 'text-[var(--text-muted)]'
            }`}
          >
            {d.label}
          </button>
        ))}
      </div>
    </div>
  );
}
