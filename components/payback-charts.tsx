"use client";

import { useEffect, useRef, useState } from "react";

type Point = { date: string; spent: number; received: number };
type Month = { month: string; label: string; received: number; spent: number; capital: number };

/** ₦80m, ₦1.2m, ₦350k: short enough for an axis. */
export function shortNaira(n: number) {
  const a = Math.abs(n);
  const sign = n < 0 ? "−" : "";
  // Up to two decimals, never rounded into a different unit: 1,030,000 is ₦1.03m, 500,000 is ₦500k.
  const trim = (v: number) => v.toLocaleString("en-NG", { maximumFractionDigits: 2 });
  if (a >= 1e9) return `${sign}₦${trim(a / 1e9)}bn`;
  if (a >= 1e6) return `${sign}₦${trim(a / 1e6)}m`;
  if (a >= 1e3) return `${sign}₦${trim(a / 1e3)}k`;
  return `${sign}₦${trim(a)}`;
}
const full = (n: number) => `₦${n.toLocaleString("en-NG", { maximumFractionDigits: 0 })}`;
const day = (iso: string) => new Date(`${iso}T00:00:00Z`).toLocaleDateString("en-NG", { day: "numeric", month: "short", timeZone: "UTC" });

function niceMax(v: number) {
  if (v <= 0) return 1;
  const p = 10 ** Math.floor(Math.log10(v));
  for (const m of [1, 1.2, 1.5, 2, 2.5, 3, 4, 5, 6, 8, 10]) if (m * p >= v) return m * p;
  return 10 * p;
}

function useWidth<T extends HTMLElement>() {
  const ref = useRef<T>(null);
  const [width, setWidth] = useState(640);
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const ro = new ResizeObserver(([e]) => setWidth(Math.max(280, Math.round(e.contentRect.width))));
    ro.observe(el);
    return () => ro.disconnect();
  }, []);
  return { ref, width };
}

function Legend() {
  return (
    <div className="flex flex-wrap gap-x-4 gap-y-1 text-xs text-muted">
      <span className="flex items-center gap-1.5">
        <span className="h-0.5 w-4 rounded-full bg-[var(--chart-spent)]" /> Total spent (capital + money out)
      </span>
      <span className="flex items-center gap-1.5">
        <span className="h-0.5 w-4 rounded-full bg-[var(--chart-in)]" /> Money in
      </span>
    </div>
  );
}

/** Running totals: money in climbing toward everything spent. Where they cross is break-even. */
export function PaybackLine({ points }: { points: Point[] }) {
  const { ref, width } = useWidth<HTMLDivElement>();
  const [hover, setHover] = useState<number | null>(null);
  const height = 260;
  const pad = { l: 52, r: 16, t: 14, b: 28 };
  const w = width - pad.l - pad.r;
  const h = height - pad.t - pad.b;
  const top = niceMax(Math.max(...points.map((p) => Math.max(p.spent, p.received)), 1));
  const x = (i: number) => pad.l + (points.length <= 1 ? w : (i / (points.length - 1)) * w);
  const y = (v: number) => pad.t + h - (v / top) * h;
  const path = (key: "spent" | "received") => points.map((p, i) => `${i ? "L" : "M"}${x(i).toFixed(1)},${y(p[key]).toFixed(1)}`).join("");
  const area = `${path("received")}L${x(points.length - 1).toFixed(1)},${y(0)}L${x(0).toFixed(1)},${y(0)}Z`;
  const ticks = [0, 0.25, 0.5, 0.75, 1].map((f) => f * top);
  const xTicks = Math.min(5, points.length);
  const xIdx = [...new Set(Array.from({ length: xTicks }, (_, k) => Math.round((k / Math.max(xTicks - 1, 1)) * (points.length - 1))))];
  const hp = hover != null ? points[hover] : null;

  function pick(clientX: number) {
    const box = ref.current?.getBoundingClientRect();
    if (!box) return;
    const rel = clientX - box.left - pad.l;
    const i = Math.round((rel / w) * (points.length - 1));
    setHover(Math.min(points.length - 1, Math.max(0, i)));
  }

  return (
    <div className="space-y-3">
      <Legend />
      <div ref={ref} className="relative select-none">
        <svg
          width={width}
          height={height}
          role="img"
          aria-label="Running totals of money spent and money in"
          onPointerMove={(e) => pick(e.clientX)}
          onPointerDown={(e) => pick(e.clientX)}
          onPointerLeave={() => setHover(null)}
          className="block touch-pan-y"
        >
          {ticks.map((t) => (
            <g key={t}>
              <line x1={pad.l} x2={width - pad.r} y1={y(t)} y2={y(t)} stroke="var(--line)" strokeWidth={1} />
              <text x={pad.l - 8} y={y(t) + 4} textAnchor="end" className="fill-[var(--muted)] text-[11px]">
                {shortNaira(t)}
              </text>
            </g>
          ))}
          {xIdx.map((i) => (
            <text key={i} x={x(i)} y={height - 8} textAnchor={i === 0 ? "start" : i === points.length - 1 ? "end" : "middle"} className="fill-[var(--muted)] text-[11px]">
              {day(points[i].date)}
            </text>
          ))}
          <path d={area} fill="var(--chart-in)" opacity={0.1} />
          <path d={path("spent")} fill="none" stroke="var(--chart-spent)" strokeWidth={2} strokeLinejoin="round" />
          <path d={path("received")} fill="none" stroke="var(--chart-in)" strokeWidth={2} strokeLinejoin="round" />
          {hp && (
            <g>
              <line x1={x(hover!)} x2={x(hover!)} y1={pad.t} y2={pad.t + h} stroke="var(--muted)" strokeDasharray="3 3" strokeWidth={1} />
              <circle cx={x(hover!)} cy={y(hp.spent)} r={4.5} fill="var(--chart-spent)" stroke="var(--surface)" strokeWidth={2} />
              <circle cx={x(hover!)} cy={y(hp.received)} r={4.5} fill="var(--chart-in)" stroke="var(--surface)" strokeWidth={2} />
            </g>
          )}
        </svg>
        {hp && (
          <div
            className="pointer-events-none absolute top-2 z-10 w-52 rounded-xl border border-line bg-surface px-3 py-2 text-xs shadow-card"
            style={{ left: Math.min(Math.max(x(hover!) - 104, 0), width - 208) }}
          >
            <p className="font-semibold">{day(hp.date)}</p>
            <p className="mt-1 flex justify-between gap-2">
              <span className="flex items-center gap-1.5 text-muted">
                <span className="size-2 rounded-full bg-[var(--chart-spent)]" /> Total spent
              </span>
              <span className="tabular font-semibold">{full(hp.spent)}</span>
            </p>
            <p className="flex justify-between gap-2">
              <span className="flex items-center gap-1.5 text-muted">
                <span className="size-2 rounded-full bg-[var(--chart-in)]" /> Money in
              </span>
              <span className="tabular font-semibold">{full(hp.received)}</span>
            </p>
            <p className="mt-1 border-t border-line pt-1 text-muted">
              {hp.received >= hp.spent ? `In profit by ${full(hp.received - hp.spent)}` : `${full(hp.spent - hp.received)} still to recover`}
            </p>
          </div>
        )}
      </div>
    </div>
  );
}

/** Money in and money out, month by month. Capital is left out so ordinary months stay readable. */
export function MonthBars({ months }: { months: Month[] }) {
  const { ref, width } = useWidth<HTMLDivElement>();
  const [hover, setHover] = useState<number | null>(null);
  const shown = months.slice(-12);
  const height = 220;
  const pad = { l: 52, r: 8, t: 12, b: 28 };
  const w = width - pad.l - pad.r;
  const h = height - pad.t - pad.b;
  const top = niceMax(Math.max(...shown.map((m) => Math.max(m.received, m.spent)), 1));
  const slot = w / Math.max(shown.length, 1);
  const bar = Math.max(4, Math.min(28, (slot - 14) / 2));
  const y = (v: number) => pad.t + h - (v / top) * h;
  const ticks = [0, 0.5, 1].map((f) => f * top);
  const hm = hover != null ? shown[hover] : null;

  // A bar with rounded data end, square on the baseline.
  const shape = (x0: number, v: number) => {
    const y0 = y(0);
    const y1 = y(v);
    const r = Math.min(4, (y0 - y1) / 2, bar / 2);
    if (y0 - y1 < 0.5) return "";
    return `M${x0},${y0}V${y1 + r}Q${x0},${y1} ${x0 + r},${y1}H${x0 + bar - r}Q${x0 + bar},${y1} ${x0 + bar},${y1 + r}V${y0}Z`;
  };

  return (
    <div className="space-y-3">
      <div className="flex flex-wrap gap-x-4 gap-y-1 text-xs text-muted">
        <span className="flex items-center gap-1.5">
          <span className="size-2.5 rounded-sm bg-[var(--chart-in)]" /> Money in
        </span>
        <span className="flex items-center gap-1.5">
          <span className="size-2.5 rounded-sm bg-[var(--chart-spent)]" /> Money out (purchases and running costs)
        </span>
      </div>
      <div ref={ref} className="relative select-none">
        <svg width={width} height={height} role="img" aria-label="Money in and out each month" onPointerLeave={() => setHover(null)} className="block">
          {ticks.map((t) => (
            <g key={t}>
              <line x1={pad.l} x2={width - pad.r} y1={y(t)} y2={y(t)} stroke="var(--line)" strokeWidth={1} />
              <text x={pad.l - 8} y={y(t) + 4} textAnchor="end" className="fill-[var(--muted)] text-[11px]">
                {shortNaira(t)}
              </text>
            </g>
          ))}
          {shown.map((m, i) => {
            const cx = pad.l + slot * i + slot / 2;
            return (
              <g key={m.month} onPointerEnter={() => setHover(i)} onPointerDown={() => setHover(i)}>
                <rect x={pad.l + slot * i} y={pad.t} width={slot} height={h + pad.b} fill={hover === i ? "var(--surface-2)" : "transparent"} />
                <path d={shape(cx - bar - 1, m.received)} fill="var(--chart-in)" />
                <path d={shape(cx + 1, m.spent)} fill="var(--chart-spent)" />
                <text x={cx} y={height - 8} textAnchor="middle" className="fill-[var(--muted)] text-[11px]">
                  {m.label}
                </text>
              </g>
            );
          })}
        </svg>
        {hm && (
          <div
            className="pointer-events-none absolute top-2 z-10 w-52 rounded-xl border border-line bg-surface px-3 py-2 text-xs shadow-card"
            style={{ left: Math.min(Math.max(pad.l + slot * hover! + slot / 2 - 104, 0), width - 208) }}
          >
            <p className="font-semibold">{hm.label}</p>
            <p className="mt-1 flex justify-between gap-2">
              <span className="text-muted">Money in</span>
              <span className="tabular font-semibold">{full(hm.received)}</span>
            </p>
            <p className="flex justify-between gap-2">
              <span className="text-muted">Money out</span>
              <span className="tabular font-semibold">{full(hm.spent)}</span>
            </p>
            {hm.capital > 0 && (
              <p className="flex justify-between gap-2">
                <span className="text-muted">Capital</span>
                <span className="tabular font-semibold">{full(hm.capital)}</span>
              </p>
            )}
            <p className="mt-1 border-t border-line pt-1 text-muted">
              {hm.received - hm.spent >= 0 ? "Ahead by " : "Short by "}
              {full(Math.abs(hm.received - hm.spent))}
            </p>
          </div>
        )}
      </div>
    </div>
  );
}
