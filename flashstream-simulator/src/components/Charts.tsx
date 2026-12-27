import { useId, useState } from 'react';
import { Info } from 'lucide-react';

export interface ChartSeries {
  name: string;
  color: string;
  values: number[];
}

interface GraphInfoProps {
  title: string;
  description: string;
  formula?: string;
}

export function GraphInfo({ title, description, formula }: GraphInfoProps) {
  const [open, setOpen] = useState(false);

  return (
    <div
      className="relative inline-flex items-center"
      onMouseEnter={() => setOpen(true)}
      onMouseLeave={() => setOpen(false)}
    >
      <button
        type="button"
        onClick={() => setOpen((o) => !o)}
        aria-label={`Info about ${title}`}
        className="p-1 rounded hover:bg-slate-100 dark:hover:bg-slate-800 text-[#64748B] dark:text-[#9CA3AF] hover:text-[#2563EB] dark:hover:text-[#3B82F6] transition-colors cursor-pointer"
      >
        <Info className="w-3.5 h-3.5" />
      </button>

      {open && (
        <div
          role="tooltip"
          className="absolute left-0 top-full mt-1.5 z-40 w-72 p-3 rounded-lg bg-white dark:bg-[#0B0F17] border border-[#E2E8F0] dark:border-[#1F2937] shadow-lg text-xs space-y-1.5"
        >
          <div className="font-bold text-[#0F172A] dark:text-[#F9FAFB]">{title}</div>
          <p className="text-[11px] leading-relaxed text-[#64748B] dark:text-[#9CA3AF]">{description}</p>
          {formula && (
            <div className="pt-1 border-t border-[#E2E8F0] dark:border-[#1F2937] font-mono text-[10px] text-[#2563EB] dark:text-[#3B82F6]">
              {formula}
            </div>
          )}
        </div>
      )}
    </div>
  );
}

interface AreaLineChartProps {
  labels: string[];
  series: ChartSeries[];
  height?: number;
  unit?: string;
  threshold?: { value: number; label: string; color: string };
}

export function AreaLineChart({
  labels,
  series,
  height = 240,
  unit = '',
  threshold,
}: AreaLineChartProps) {
  const uid = useId().replace(/:/g, '');
  const [hoverIdx, setHoverIdx] = useState<number | null>(null);

  const w = 720;
  const padL = 52;
  const padR = 16;
  const padT = 18;
  const padB = 28;
  const plotW = w - padL - padR;
  const plotH = height - padT - padB;

  const allValues = series.flatMap((s) => s.values);
  if (threshold) allValues.push(threshold.value);
  const rawMax = Math.max(1, ...allValues);
  const maxVal = rawMax * 1.15;
  const count = Math.max(1, labels.length);
  const stepX = count > 1 ? plotW / (count - 1) : plotW;

  const yFor = (v: number) => {
    const clamped = Math.max(0, Math.min(maxVal, v));
    return padT + plotH - (clamped / maxVal) * plotH;
  };
  const xFor = (i: number) => (count === 1 ? padL + plotW / 2 : padL + i * stepX);

  const yTicks = [0, 0.33, 0.66, 1].map((r) => Math.round(maxVal * r * 10) / 10);
  const tooltipLeftPct = hoverIdx !== null ? Math.min(62, Math.max(6, (xFor(hoverIdx) / w) * 100)) : 0;

  return (
    <div className="relative w-full overflow-hidden rounded-md bg-[#F8FAFC] dark:bg-[#0B0F17] border border-[#E2E8F0] dark:border-[#1F2937] p-2">
      <svg
        viewBox={`0 0 ${w} ${height}`}
        className="w-full h-auto block select-none"
        onMouseLeave={() => setHoverIdx(null)}
      >
        <defs>
          <clipPath id={`clip-${uid}`}>
            <rect x={padL} y={padT} width={plotW} height={plotH} />
          </clipPath>
          {series.map((s, idx) => (
            <linearGradient key={s.name} id={`grad-${uid}-${idx}`} x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor={s.color} stopOpacity="0.28" />
              <stop offset="100%" stopColor={s.color} stopOpacity="0.02" />
            </linearGradient>
          ))}
        </defs>

        {yTicks.map((tick, idx) => {
          const y = yFor(tick);
          return (
            <g key={idx}>
              <line
                x1={padL}
                y1={y}
                x2={w - padR}
                y2={y}
                className="stroke-slate-200 dark:stroke-slate-800"
                strokeDasharray="3 3"
              />
              <text
                x={padL - 8}
                y={y + 4}
                textAnchor="end"
                className="fill-[#64748B] dark:fill-[#9CA3AF] font-mono text-xs"
              >
                {tick}
                {unit}
              </text>
            </g>
          );
        })}

        {threshold && (
          <g clipPath={`url(#clip-${uid})`}>
            <line
              x1={padL}
              y1={yFor(threshold.value)}
              x2={w - padR}
              y2={yFor(threshold.value)}
              stroke={threshold.color}
              strokeWidth="1.2"
              strokeDasharray="5 4"
            />
            <text
              x={w - padR - 4}
              y={Math.max(padT + 14, yFor(threshold.value) - 6)}
              textAnchor="end"
              fill={threshold.color}
              className="font-mono text-xs font-bold"
            >
              {threshold.label}
            </text>
          </g>
        )}

        <g clipPath={`url(#clip-${uid})`}>
          {series.map((s, idx) => {
            if (s.values.length === 0) return null;
            const pts = s.values.map((v, i) => `${xFor(i).toFixed(1)},${yFor(v).toFixed(1)}`);
            const linePath = `M ${pts.join(' L ')}`;
            const areaPath =
              s.values.length > 1
                ? `${linePath} L ${xFor(s.values.length - 1).toFixed(1)},${(padT + plotH).toFixed(1)} L ${xFor(0).toFixed(1)},${(padT + plotH).toFixed(1)} Z`
                : '';

            return (
              <g key={s.name}>
                {areaPath && <path d={areaPath} fill={`url(#grad-${uid}-${idx})`} />}
                {s.values.length > 1 ? (
                  <path d={linePath} fill="none" stroke={s.color} strokeWidth="2" strokeLinejoin="round" />
                ) : (
                  <circle cx={xFor(0)} cy={yFor(s.values[0])} r="3.5" fill={s.color} />
                )}
              </g>
            );
          })}
        </g>

        {labels.map((lbl, i) => {
          if (i !== 0 && i !== labels.length - 1 && i !== Math.floor(labels.length / 2)) return null;
          return (
            <text
              key={i}
              x={xFor(i)}
              y={height - 6}
              textAnchor={i === 0 ? 'start' : i === labels.length - 1 ? 'end' : 'middle'}
              className="fill-[#64748B] dark:fill-[#9CA3AF] font-mono text-xs"
            >
              {lbl}
            </text>
          );
        })}

        {hoverIdx !== null && (
          <g>
            <line
              x1={xFor(hoverIdx)}
              y1={padT}
              x2={xFor(hoverIdx)}
              y2={padT + plotH}
              className="stroke-slate-400 dark:stroke-slate-500"
              strokeWidth="1"
              strokeDasharray="2 2"
            />
            {series.map((s) => {
              const val = s.values[hoverIdx];
              if (val === undefined) return null;
              return (
                <circle
                  key={s.name}
                  cx={xFor(hoverIdx)}
                  cy={yFor(val)}
                  r="4"
                  fill={s.color}
                  stroke="#0B0F17"
                  strokeWidth="1.5"
                />
              );
            })}
          </g>
        )}

        {labels.map((_, i) => (
          <rect
            key={i}
            x={Math.max(padL, xFor(i) - stepX / 2)}
            y={padT}
            width={Math.max(12, stepX)}
            height={plotH}
            fill="transparent"
            onMouseEnter={() => setHoverIdx(i)}
          />
        ))}
      </svg>

      {hoverIdx !== null && (
        <div
          className="absolute top-2.5 z-20 pointer-events-none px-3 py-2 rounded-md bg-white/95 dark:bg-[#0B0F17]/95 border border-[#E2E8F0] dark:border-[#1F2937] shadow-md font-mono text-xs tabular-nums space-y-1 max-w-[230px]"
          style={{ left: `${tooltipLeftPct}%` }}
        >
          <div className="font-bold text-[#64748B] dark:text-[#9CA3AF] border-b border-[#E2E8F0] dark:border-[#1F2937] pb-0.5 truncate">
            {labels[hoverIdx]}
          </div>
          {series.map((s) => (
            <div key={s.name} className="flex items-center justify-between gap-2">
              <span className="flex items-center gap-1.5 truncate">
                <span className="w-2 h-2 rounded-full shrink-0" style={{ backgroundColor: s.color }} />
                <span className="truncate">{s.name}</span>
              </span>
              <strong className="shrink-0">
                {s.values[hoverIdx] ?? 0}
                {unit}
              </strong>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}

export interface StackedBucket {
  label: string;
  segments: { name: string; value: number; color: string }[];
}

export function StackedBarChart({
  buckets,
  height = 240,
  unit = '',
}: {
  buckets: StackedBucket[];
  height?: number;
  unit?: string;
}) {
  const [hoverIdx, setHoverIdx] = useState<number | null>(null);

  const maxTotal = Math.max(
    1,
    ...buckets.map((b) => b.segments.reduce((acc, seg) => acc + seg.value, 0))
  );

  return (
    <div
      className="relative w-full overflow-hidden flex flex-col justify-between px-3 pt-3 pb-2 rounded-md bg-[#F8FAFC] dark:bg-[#0B0F17] border border-[#E2E8F0] dark:border-[#1F2937]"
      style={{ height }}
      onMouseLeave={() => setHoverIdx(null)}
    >
      {/* Plot Area */}
      <div className="flex-1 flex items-end gap-2 min-h-0 pt-2">
        {buckets.map((b, idx) => {
          const total = b.segments.reduce((acc, seg) => acc + seg.value, 0);
          const heightPct = total > 0 ? Math.max(8, Math.min(100, Math.round((total / maxTotal) * 100))) : 4;
          return (
            <div
              key={`${b.label}-${idx}`}
              onMouseEnter={() => setHoverIdx(idx)}
              className="flex-1 h-full flex flex-col items-center justify-end cursor-crosshair min-w-0"
            >
              <div
                className={`w-full max-w-[40px] rounded-t overflow-hidden flex flex-col-reverse transition-opacity ${
                  hoverIdx !== null && hoverIdx !== idx ? 'opacity-50' : 'opacity-100'
                }`}
                style={{ height: `${heightPct}%` }}
              >
                {total > 0 ? (
                  b.segments.map((seg) => {
                    const segPct = (seg.value / total) * 100;
                    return (
                      <div
                        key={seg.name}
                        style={{ height: `${segPct}%`, backgroundColor: seg.color }}
                      />
                    );
                  })
                ) : (
                  <div className="w-full h-full bg-slate-200 dark:bg-slate-800" />
                )}
              </div>
            </div>
          );
        })}
      </div>

      {/* X-Axis Labels */}
      <div className="flex items-center gap-2 pt-2 border-t border-[#E2E8F0] dark:border-[#1F2937]">
        {buckets.map((b, idx) => (
          <span
            key={`${b.label}-lbl-${idx}`}
            className="flex-1 text-center font-mono text-xs text-[#64748B] dark:text-[#9CA3AF] truncate"
          >
            {b.label}
          </span>
        ))}
      </div>

      {hoverIdx !== null && buckets[hoverIdx] && (
        <div className="absolute top-2.5 right-2.5 z-20 pointer-events-none px-3 py-2 rounded-md bg-white/95 dark:bg-[#0B0F17]/95 border border-[#E2E8F0] dark:border-[#1F2937] shadow-md font-mono text-xs tabular-nums space-y-1 min-w-[155px]">
          <div className="font-bold text-[#64748B] dark:text-[#9CA3AF] border-b border-[#E2E8F0] dark:border-[#1F2937] pb-0.5">
            {buckets[hoverIdx].label}
          </div>
          {buckets[hoverIdx].segments.map((seg) => (
            <div key={seg.name} className="flex items-center justify-between gap-3">
              <span className="flex items-center gap-1.5">
                <span className="w-2 h-2 rounded-sm shrink-0" style={{ backgroundColor: seg.color }} />
                <span>{seg.name}</span>
              </span>
              <strong>
                {seg.value}
                {unit}
              </strong>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}

export function GaugeRing({
  label,
  value,
  max = 100,
  unit = '%',
  color,
  detail,
}: {
  label: string;
  value: number;
  max?: number;
  unit?: string;
  color: string;
  detail?: string;
}) {
  const [hovered, setHovered] = useState(false);
  const pct = Math.max(0, Math.min(100, (value / max) * 100));
  const r = 24;
  const circ = 2 * Math.PI * r;
  const dash = circ - (pct / 100) * circ;

  return (
    <div
      className="relative flex items-center gap-2.5 p-2.5 rounded bg-[#F8FAFC] dark:bg-[#0B0F17] border border-[#E2E8F0] dark:border-[#1F2937]"
      onMouseEnter={() => setHovered(true)}
      onMouseLeave={() => setHovered(false)}
    >
      <svg width="58" height="58" viewBox="0 0 60 60" className="shrink-0 -rotate-90">
        <circle cx="30" cy="30" r={r} fill="none" strokeWidth="5" className="stroke-slate-200 dark:stroke-slate-800" />
        <circle
          cx="30"
          cy="30"
          r={r}
          fill="none"
          strokeWidth="5"
          stroke={color}
          strokeDasharray={circ}
          strokeDashoffset={dash}
          strokeLinecap="round"
        />
      </svg>
      <div className="min-w-0">
        <div className="text-xs text-[#64748B] dark:text-[#9CA3AF] truncate">{label}</div>
        <div className="font-mono text-base font-bold tabular-nums">
          {value}
          {unit}
        </div>
      </div>

      {hovered && detail && (
        <div className="absolute left-0 bottom-full mb-1.5 z-30 pointer-events-none w-48 px-2.5 py-1.5 rounded bg-white dark:bg-[#0B0F17] border border-[#E2E8F0] dark:border-[#1F2937] shadow-md text-[10px] text-[#64748B] dark:text-[#9CA3AF]">
          <strong className="block text-[#0F172A] dark:text-[#F9FAFB]">{label}: {value}{unit}</strong>
          {detail}
        </div>
      )}
    </div>
  );
}
