"use client";

import { useEffect, useRef, useState } from "react";
import { niceTicks, scale } from "@/lib/chart-scale";

// Validated for the dark card surface (#1f2937): lightness, chroma, colour-blind
// separation and 3:1 contrast. Assigned in fixed order.
const SERIES_COLORS = ["#338ced", "#e76624"];
const SURFACE = "#1f2937";

const HEIGHT = 200;
const MARGIN = { top: 12, right: 12, bottom: 24, left: 44 };

export type ChartPoint = {
  key: string;
  time: number;
  label: string; // preformatted on the server, so hydration can't disagree
  isPersonalRecord: boolean;
  values: Array<number | null>; // one per series
};

type TrendChartProps = {
  title: string;
  unit: string;
  series: string[]; // at most two
  points: ChartPoint[];
};

const format = (value: number) => value.toLocaleString("en-GB");

export default function TrendChart({ title, unit, series, points }: TrendChartProps) {
  const frame = useRef<HTMLDivElement>(null);
  const [width, setWidth] = useState(320);
  const [active, setActive] = useState<number | null>(null);
  const [keyboard, setKeyboard] = useState(false);

  useEffect(() => {
    const node = frame.current;
    if (!node) return;
    const observer = new ResizeObserver(([entry]) => setWidth(entry.contentRect.width));
    observer.observe(node);
    return () => observer.disconnect();
  }, []);

  const values = points.flatMap((p) => p.values).filter((v): v is number => v !== null);
  if (values.length === 0) return null;

  const ticks = niceTicks(Math.min(...values), Math.max(...values));
  const yDomain: [number, number] = [ticks[0], ticks[ticks.length - 1]];
  const xDomain: [number, number] = [points[0].time, points[points.length - 1].time];
  const x = (time: number) => scale(time, xDomain, [MARGIN.left + 6, width - MARGIN.right - 6]);
  const y = (value: number) => scale(value, yDomain, [HEIGHT - MARGIN.bottom, MARGIN.top]);

  const selected = points[active ?? points.length - 1];
  const hasRecords = points.some((p) => p.isPersonalRecord);

  function pick(clientX: number) {
    const left = frame.current?.getBoundingClientRect().left ?? 0;
    const target = clientX - left;
    let nearest = 0;
    points.forEach((p, i) => {
      if (Math.abs(x(p.time) - target) < Math.abs(x(points[nearest].time) - target)) nearest = i;
    });
    setActive(nearest);
  }

  return (
    <figure className="rounded-2xl border border-gray-700 bg-gray-800 p-4">
      <figcaption className="text-base font-semibold">{title}</figcaption>

      {series.length > 1 && (
        <ul className="mt-2 flex flex-wrap gap-x-4 gap-y-1 text-xs text-gray-300">
          {series.map((name, i) => (
            <li key={name} className="flex items-center gap-2">
              <span aria-hidden="true" className="h-0.5 w-4 rounded" style={{ background: SERIES_COLORS[i] }} />
              {name}
            </li>
          ))}
        </ul>
      )}

      {/* The readout: the tapped or hovered session, otherwise the latest. */}
      <p className="mt-2 min-h-10 text-sm text-gray-400" aria-live="polite">
        <span>{selected.label}{selected.isPersonalRecord ? " · 🏆 PR" : ""}</span>
        <span className="block text-white">
          {series
            .map((name, i) => {
              const value = selected.values[i];
              const text = value === null ? "—" : `${format(value)} ${unit}`;
              return series.length > 1 ? `${name}: ${text}` : text;
            })
            .join(" · ")}
        </span>
      </p>

      <div ref={frame} className="mt-1 w-full">
        <svg
          width={width}
          height={HEIGHT}
          role="img"
          aria-label={`${title}: ${points.length} sessions from ${points[0].label} to ${points[points.length - 1].label}. Values are listed in the table below.`}
          tabIndex={0}
          className={`block touch-pan-y select-none rounded outline-offset-2 ${keyboard ? "outline-2 outline-solid outline-blue-500" : "outline-hidden"}`}
          onFocus={(event) => setKeyboard(event.currentTarget.dataset.pointer !== "true")}
          onBlur={(event) => {
            delete event.currentTarget.dataset.pointer;
            setKeyboard(false);
          }}
          onPointerMove={(event) => pick(event.clientX)}
          onPointerDown={(event) => {
            event.currentTarget.dataset.pointer = "true";
            setKeyboard(false);
            pick(event.clientX);
          }}
          onKeyDown={(event) => {
            if (event.key !== "ArrowLeft" && event.key !== "ArrowRight") return;
            event.preventDefault();
            const step = event.key === "ArrowLeft" ? -1 : 1;
            setActive((i) => Math.min(points.length - 1, Math.max(0, (i ?? points.length - 1) + step)));
          }}
        >
          {ticks.map((tick) => (
            <g key={tick}>
              <line x1={MARGIN.left} x2={width - MARGIN.right} y1={y(tick)} y2={y(tick)} stroke="#374151" strokeWidth="1" />
              <text x={MARGIN.left - 8} y={y(tick) + 4} textAnchor="end" fontSize="11" fill="#9ca3af">{format(tick)}</text>
            </g>
          ))}

          <text x={MARGIN.left} y={HEIGHT - 6} fontSize="11" fill="#9ca3af">{points[0].label}</text>
          {points.length > 1 && (
            <text x={width - MARGIN.right} y={HEIGHT - 6} textAnchor="end" fontSize="11" fill="#9ca3af">
              {points[points.length - 1].label}
            </text>
          )}

          {active !== null && (
            <line x1={x(selected.time)} x2={x(selected.time)} y1={MARGIN.top} y2={HEIGHT - MARGIN.bottom} stroke="#9ca3af" strokeWidth="1" />
          )}

          {series.map((name, i) => {
            const drawn = points.filter((p) => p.values[i] !== null);
            return (
              <g key={name}>
                {drawn.length > 1 && (
                  <polyline
                    fill="none"
                    stroke={SERIES_COLORS[i]}
                    strokeWidth="2"
                    strokeLinejoin="round"
                    strokeLinecap="round"
                    points={drawn.map((p) => `${x(p.time)},${y(p.values[i]!)}`).join(" ")}
                  />
                )}
                {drawn.map((p) => {
                  // PRs are marked on the first series only, with a hollow ring.
                  const record = i === 0 && p.isPersonalRecord;
                  const emphasised = record || p.key === selected.key || drawn.length === 1;
                  return (
                    <circle
                      key={p.key}
                      cx={x(p.time)}
                      cy={y(p.values[i]!)}
                      r={record ? 5 : emphasised ? 4 : 2.5}
                      fill={record ? SURFACE : SERIES_COLORS[i]}
                      stroke={record ? SERIES_COLORS[i] : SURFACE}
                      strokeWidth={record ? 2.5 : emphasised ? 2 : 0}
                    />
                  );
                })}
              </g>
            );
          })}
        </svg>
      </div>

      {hasRecords && <p className="mt-1 text-xs text-gray-400">○ Hollow point: new personal record</p>}

      <details className="mt-2 text-sm">
        <summary className="flex min-h-11 cursor-pointer items-center text-gray-400">Show as table</summary>
        <table className="w-full text-left tabular-nums">
          <thead className="text-gray-400">
            <tr>
              <th className="py-1 font-medium">Date</th>
              {series.map((name) => <th key={name} className="py-1 text-right font-medium">{name} ({unit})</th>)}
            </tr>
          </thead>
          <tbody>
            {[...points].reverse().map((p) => (
              <tr key={p.key} className="border-t border-gray-700">
                <td className="py-1">{p.label}{p.isPersonalRecord ? " 🏆" : ""}</td>
                {p.values.map((value, i) => (
                  <td key={series[i]} className="py-1 text-right">{value === null ? "—" : format(value)}</td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </details>
    </figure>
  );
}
