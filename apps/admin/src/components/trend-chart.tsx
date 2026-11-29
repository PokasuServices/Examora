"use client";

import * as React from "react";
import type { DashboardTrendPoint } from "@examora/types";
import { cn } from "@examora/ui";

/**
 * Six weeks of attendance % and average quiz score % on one 0–100 scale.
 * Two series, one axis, thin lines, a legend plus a direct label on the last
 * point, and a hover column per week with a tooltip. A hidden table carries
 * the same numbers for screen readers.
 */
const SERIES = [
  {
    key: "attendance" as const,
    label: "Attendance",
    stroke: "stroke-[#2a78d6] dark:stroke-[#3987e5]",
    fill: "fill-[#2a78d6] dark:fill-[#3987e5]",
    swatch: "bg-[#2a78d6] dark:bg-[#3987e5]",
  },
  {
    key: "score" as const,
    label: "Avg quiz score",
    stroke: "stroke-[#eb6834] dark:stroke-[#d95926]",
    fill: "fill-[#eb6834] dark:fill-[#d95926]",
    swatch: "bg-[#eb6834] dark:bg-[#d95926]",
  },
];

const W = 560;
const H = 200;
const PAD = { top: 12, right: 44, bottom: 28, left: 34 };

function weekLabel(iso: string): string {
  return new Date(`${iso}T00:00:00Z`).toLocaleDateString("en-IN", {
    day: "numeric",
    month: "short",
    timeZone: "UTC",
  });
}

export function TrendChart({ points }: { points: DashboardTrendPoint[] }) {
  const [hover, setHover] = React.useState<number | null>(null);
  const n = points.length;
  const innerW = W - PAD.left - PAD.right;
  const innerH = H - PAD.top - PAD.bottom;
  const x = (i: number) => PAD.left + (n <= 1 ? innerW / 2 : (i * innerW) / (n - 1));
  const y = (v: number) => PAD.top + innerH - (v / 100) * innerH;
  const hasData = points.some((p) => p.attendance !== null || p.score !== null);

  /** Line segments that skip weeks with no data. */
  function paths(key: "attendance" | "score"): string[] {
    const out: string[] = [];
    let cur = "";
    points.forEach((p, i) => {
      const v = p[key];
      if (v === null) {
        if (cur) out.push(cur);
        cur = "";
        return;
      }
      cur += `${cur ? "L" : "M"}${x(i).toFixed(1)},${y(v).toFixed(1)}`;
    });
    if (cur) out.push(cur);
    return out;
  }

  if (!hasData) {
    return (
      <p className="py-8 text-center text-sm text-neutral-500">
        No marked classes or finished quizzes in the last six weeks yet.
      </p>
    );
  }

  const tip = hover === null ? null : points[hover];
  return (
    <div>
      <ul className="mb-2 flex flex-wrap gap-4 text-xs text-neutral-600 dark:text-neutral-300">
        {SERIES.map((s) => (
          <li key={s.key} className="flex items-center gap-1.5">
            <span className={cn("h-2 w-3 rounded-sm", s.swatch)} aria-hidden="true" />
            {s.label}
          </li>
        ))}
      </ul>
      <div className="relative">
        <svg
          viewBox={`0 0 ${W} ${H}`}
          className="h-auto w-full overflow-visible"
          role="img"
          aria-label="Attendance and average quiz score, last six weeks"
          onMouseLeave={() => setHover(null)}
        >
          {[0, 50, 100].map((g) => (
            <g key={g}>
              <line
                x1={PAD.left}
                x2={W - PAD.right}
                y1={y(g)}
                y2={y(g)}
                className="stroke-neutral-200 dark:stroke-neutral-800"
                strokeWidth={1}
              />
              <text
                x={PAD.left - 6}
                y={y(g) + 3}
                textAnchor="end"
                className="fill-neutral-400 text-[10px]"
              >
                {g}%
              </text>
            </g>
          ))}
          {points.map((p, i) => (
            <text
              key={p.week}
              x={x(i)}
              y={H - 8}
              textAnchor="middle"
              className={cn(
                "text-[10px]",
                hover === i ? "fill-neutral-700 dark:fill-neutral-200" : "fill-neutral-400",
              )}
            >
              {weekLabel(p.week)}
            </text>
          ))}
          {hover !== null ? (
            <line
              x1={x(hover)}
              x2={x(hover)}
              y1={PAD.top}
              y2={PAD.top + innerH}
              className="stroke-neutral-300 dark:stroke-neutral-700"
              strokeWidth={1}
            />
          ) : null}
          {SERIES.map((s) => (
            <g key={s.key}>
              {paths(s.key).map((d) => (
                <path
                  key={d}
                  d={d}
                  fill="none"
                  className={s.stroke}
                  strokeWidth={2}
                  strokeLinejoin="round"
                  strokeLinecap="round"
                />
              ))}
              {points.map((p, i) => {
                const v = p[s.key];
                if (v === null) return null;
                return (
                  <circle
                    key={p.week}
                    cx={x(i)}
                    cy={y(v)}
                    r={hover === i ? 5 : 4}
                    className={cn(s.fill, "stroke-white dark:stroke-neutral-900")}
                    strokeWidth={2}
                  />
                );
              })}
            </g>
          ))}
          {/* Direct labels on the latest point of each series. */}
          {SERIES.map((s, si) => {
            let last = -1;
            points.forEach((p, i) => {
              if (p[s.key] !== null) last = i;
            });
            if (last < 0) return null;
            const v = points[last]![s.key]!;
            const other = points[last]![SERIES[1 - si]!.key];
            const nudge = other !== null && Math.abs(other - v) < 8 ? (v >= other ? -6 : 8) : 3;
            return (
              <text
                key={s.key}
                x={x(last) + 9}
                y={y(v) + nudge}
                className="fill-neutral-700 text-[11px] font-semibold dark:fill-neutral-200"
              >
                {v}%
              </text>
            );
          })}
          {points.map((p, i) => (
            <rect
              key={p.week}
              x={x(i) - innerW / (2 * Math.max(1, n - 1))}
              y={PAD.top}
              width={innerW / Math.max(1, n - 1)}
              height={innerH}
              fill="transparent"
              onMouseEnter={() => setHover(i)}
              onFocus={() => setHover(i)}
            />
          ))}
        </svg>
        {tip && hover !== null ? (
          <div
            className="pointer-events-none absolute top-0 z-10 w-40 -translate-x-1/2 rounded-lg border border-neutral-200 bg-white p-2 text-xs shadow-theme-lg dark:border-neutral-700 dark:bg-neutral-900"
            style={{
              left: `${Math.min(85, Math.max(15, (x(hover) / W) * 100))}%`,
            }}
          >
            <p className="font-medium text-neutral-800 dark:text-white">
              Week of {weekLabel(tip.week)}
            </p>
            {SERIES.map((s) => (
              <p
                key={s.key}
                className="mt-1 flex items-center justify-between gap-2 text-neutral-600 dark:text-neutral-300"
              >
                <span className="flex items-center gap-1.5">
                  <span className={cn("h-2 w-2 rounded-full", s.swatch)} aria-hidden="true" />
                  {s.label}
                </span>
                <span className="font-semibold tabular-nums text-neutral-900 dark:text-white">
                  {tip[s.key] === null ? "—" : `${tip[s.key]}%`}
                </span>
              </p>
            ))}
          </div>
        ) : null}
      </div>
      <table className="sr-only">
        <caption>Attendance and average quiz score by week</caption>
        <thead>
          <tr>
            <th scope="col">Week of</th>
            <th scope="col">Attendance</th>
            <th scope="col">Average quiz score</th>
          </tr>
        </thead>
        <tbody>
          {points.map((p) => (
            <tr key={p.week}>
              <th scope="row">{weekLabel(p.week)}</th>
              <td>{p.attendance === null ? "no classes" : `${p.attendance}%`}</td>
              <td>{p.score === null ? "no quizzes" : `${p.score}%`}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
