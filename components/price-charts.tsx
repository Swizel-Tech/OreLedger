"use client";

import { useEffect, useRef, useState } from "react";
import { commodityByKey, formatChange, formatNairaWhole, formatUsd, pctChange, periodLabel, unitPhrase } from "@/lib/market-catalogue";
import { inputClass } from "@/components/ui";
import { cn } from "@/lib/utils";

type Point = { period: string; price: number };

/** A small trend line with no axes: the shape of the last months at a glance. */
export function Sparkline({ points, up, className }: { points: Point[]; up: boolean | null; className?: string }) {
  if (points.length < 2) return <div className={cn("h-10", className)} aria-hidden="true" />;
  const w = 120;
  const h = 40;
  const min = Math.min(...points.map((p) => p.price));
  const max = Math.max(...points.map((p) => p.price));
  const span = max - min || 1;
  const x = (i: number) => (i / (points.length - 1)) * w;
  const y = (v: number) => 3 + (h - 6) * (1 - (v - min) / span);
  const line = points.map((p, i) => `${i ? "L" : "M"}${x(i).toFixed(1)},${y(p.price).toFixed(1)}`).join("");
  const colour = up == null ? "var(--muted)" : up ? "var(--ok)" : "var(--danger)";
  return (
    <svg viewBox={`0 0 ${w} ${h}`} preserveAspectRatio="none" aria-hidden="true" className={cn("h-10 w-full", className)}>
      <path d={`${line}L${w},${h}L0,${h}Z`} fill={colour} opacity={0.1} />
      <path d={line} fill="none" stroke={colour} strokeWidth={1.75} strokeLinejoin="round" strokeLinecap="round" vectorEffect="non-scaling-stroke" />
    </svg>
  );
}

function niceStep(span: number) {
  const raw = span / 4 || 1;
  const p = 10 ** Math.floor(Math.log10(raw));
  for (const m of [1, 2, 2.5, 5, 10]) if (m * p >= raw) return m * p;
  return 10 * p;
}

/** Monthly averages of one mineral, chosen from a list. Hover or tap for the figure of any month. */
export function PriceTrend({ history, usdRate, initial }: { history: Record<string, Point[]>; usdRate: number | null; initial: string }) {
  const keys = Object.keys(history).filter((k) => commodityByKey.has(k) && history[k].length > 1);
  const [key, setKey] = useState(keys.includes(initial) ? initial : (keys[0] ?? ""));
  const [hover, setHover] = useState<number | null>(null);
  const ref = useRef<HTMLDivElement>(null);
  const [width, setWidth] = useState(640);
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const ro = new ResizeObserver(([e]) => setWidth(Math.max(280, Math.round(e.contentRect.width))));
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  const item = commodityByKey.get(key);
  const points = history[key] ?? [];
  if (!item || points.length < 2) return <p className="px-5 py-10 text-center text-sm text-muted">The trend shows once a few months of prices are in.</p>;

  const height = 280;
  const pad = { l: 62, r: 16, t: 14, b: 28 };
  const w = width - pad.l - pad.r;
  const h = height - pad.t - pad.b;
  const lo = Math.min(...points.map((p) => p.price));
  const hi = Math.max(...points.map((p) => p.price));
  const step = niceStep(hi - lo);
  const bottom = Math.max(0, Math.floor(lo / step) * step);
  const top = Math.ceil(hi / step) * step || 1;
  const ticks: number[] = [];
  for (let t = bottom; t <= top + step / 2; t += step) ticks.push(t);
  const x = (i: number) => pad.l + (i / (points.length - 1)) * w;
  const y = (v: number) => pad.t + h - ((v - bottom) / (top - bottom || 1)) * h;
  const line = points.map((p, i) => `${i ? "L" : "M"}${x(i).toFixed(1)},${y(p.price).toFixed(1)}`).join("");
  const first = points[0];
  const last = points[points.length - 1];
  const overall = pctChange(last.price, first.price);
  const up = overall == null ? null : overall >= 0;
  const colour = up == null ? "var(--brand)" : up ? "var(--ok)" : "var(--danger)";
  const xCount = Math.min(width < 480 ? 3 : 6, points.length);
  const xIdx = [...new Set(Array.from({ length: xCount }, (_, k) => Math.round((k / Math.max(xCount - 1, 1)) * (points.length - 1))))];
  const hp = hover != null ? points[hover] : null;
  const before = hover != null && hover > 0 ? points[hover - 1] : null;
  const month = hp ? pctChange(hp.price, before?.price) : null;

  function pick(clientX: number) {
    const box = ref.current?.getBoundingClientRect();
    if (!box) return;
    const i = Math.round(((clientX - box.left - pad.l) / w) * (points.length - 1));
    setHover(Math.min(points.length - 1, Math.max(0, i)));
  }

  return (
    <div className="space-y-4 p-5">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <label className="block text-sm font-medium">
          Mineral
          <select
            value={key}
            onChange={(e) => {
              setKey(e.target.value);
              setHover(null);
            }}
            className={cn(inputClass, "w-56 max-w-full")}
          >
            {keys.map((k) => (
              <option key={k} value={k}>
                {commodityByKey.get(k)!.name}
              </option>
            ))}
          </select>
        </label>
        <p className="text-sm text-muted">
          {periodLabel(first.period, "imf")} to {periodLabel(last.period, "imf")}:{" "}
          <span className={cn("tabular font-semibold", up == null ? "text-ink" : up ? "text-ok" : "text-danger")}>{overall == null ? "—" : formatChange(overall)}</span>
        </p>
      </div>
      <div ref={ref} className="relative select-none">
        <svg
          width={width}
          height={height}
          role="img"
          aria-label={`${item.name}: monthly average price, ${periodLabel(first.period, "imf")} to ${periodLabel(last.period, "imf")}`}
          onPointerMove={(e) => pick(e.clientX)}
          onPointerDown={(e) => pick(e.clientX)}
          onPointerLeave={() => setHover(null)}
          className="block touch-pan-y"
        >
          {ticks.map((t) => (
            <g key={t}>
              <line x1={pad.l} x2={width - pad.r} y1={y(t)} y2={y(t)} stroke="var(--line)" strokeWidth={1} />
              <text x={pad.l - 8} y={y(t) + 4} textAnchor="end" className="fill-[var(--muted)] text-[11px]">
                {formatUsd(t)}
              </text>
            </g>
          ))}
          {xIdx.map((i) => (
            <text key={i} x={x(i)} y={height - 8} textAnchor={i === 0 ? "start" : i === points.length - 1 ? "end" : "middle"} className="fill-[var(--muted)] text-[11px]">
              {periodLabel(points[i].period, "imf")}
            </text>
          ))}
          <path d={`${line}L${x(points.length - 1).toFixed(1)},${y(bottom)}L${x(0).toFixed(1)},${y(bottom)}Z`} fill={colour} opacity={0.08} />
          <path d={line} fill="none" stroke={colour} strokeWidth={2} strokeLinejoin="round" strokeLinecap="round" />
          {hp && (
            <g>
              <line x1={x(hover!)} x2={x(hover!)} y1={pad.t} y2={pad.t + h} stroke="var(--muted)" strokeDasharray="3 3" strokeWidth={1} />
              <circle cx={x(hover!)} cy={y(hp.price)} r={4.5} fill={colour} stroke="var(--surface)" strokeWidth={2} />
            </g>
          )}
        </svg>
        {hp && (
          <div
            className="pointer-events-none absolute top-2 z-10 w-52 rounded-xl border border-line bg-surface px-3 py-2 text-xs shadow-card"
            style={{ left: Math.min(Math.max(x(hover!) - 104, 0), width - 208) }}
          >
            <p className="font-semibold">{periodLabel(hp.period, "imf")}</p>
            <p className="mt-1 flex justify-between gap-2">
              <span className="text-muted">Average</span>
              <span className="tabular font-semibold">{formatUsd(hp.price)}</span>
            </p>
            {usdRate && (
              <p className="flex justify-between gap-2">
                <span className="text-muted">In naira</span>
                <span className="tabular font-semibold">{formatNairaWhole(hp.price * usdRate)}</span>
              </p>
            )}
            {month != null && (
              <p className="mt-1 border-t border-line pt-1 text-muted">
                <span className={cn("tabular font-semibold", month >= 0 ? "text-ok" : "text-danger")}>{formatChange(month)}</span> on the month before
              </p>
            )}
          </div>
        )}
      </div>
      <p className="text-xs text-muted">
        {item.basis}, {unitPhrase(item.unit)}. Monthly averages from the IMF.
      </p>
    </div>
  );
}
