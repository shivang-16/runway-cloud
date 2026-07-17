"use client";

import { useEffect, useMemo, useState, type ReactNode } from "react";
import { Loader2 } from "lucide-react";
import { cn } from "@/lib/utils";
import type { RuntimeUsageSummary } from "@/lib/utho/usage";
import type { MetricPoint } from "@/lib/runtime/host-metrics";

type UsagePanelProps = {
  initialUsage?: RuntimeUsageSummary | null;
  /** Compact bars (dashboard aside) vs full performance charts */
  variant?: "compact" | "full";
};

function formatRate(bps: number) {
  if (bps >= 1e9) return `${(bps / 1e9).toFixed(2)} Gb/s`;
  if (bps >= 1e6) return `${(bps / 1e6).toFixed(2)} Mb/s`;
  if (bps >= 1e3) return `${(bps / 1e3).toFixed(2)} kb/s`;
  return `${bps.toFixed(0)} b/s`;
}

function formatPps(pps: number) {
  if (pps >= 1e3) return `${(pps / 1e3).toFixed(2)} kp/s`;
  return `${pps.toFixed(2)} p/s`;
}

function formatPct(v: number) {
  return `${v.toFixed(2)}%`;
}

function seriesStats(points: MetricPoint[]) {
  if (!points.length) return { last: 0, min: 0, max: 0 };
  let min = points[0]!.v;
  let max = points[0]!.v;
  for (const p of points) {
    if (p.v < min) min = p.v;
    if (p.v > max) max = p.v;
  }
  return { last: points[points.length - 1]!.v, min, max };
}

function buildPath(
  points: MetricPoint[],
  width: number,
  height: number,
  yMax: number,
) {
  if (!points.length || yMax <= 0) return "";
  const minT = points[0]!.t;
  const maxT = points[points.length - 1]!.t;
  const span = Math.max(1, maxT - minT);

  return points
    .map((p, i) => {
      const x = ((p.t - minT) / span) * width;
      const y = height - (Math.min(p.v, yMax) / yMax) * height;
      return `${i === 0 ? "M" : "L"}${x.toFixed(2)},${y.toFixed(2)}`;
    })
    .join(" ");
}

function AreaChart({
  series,
  yMax,
  formatValue,
}: {
  series: Array<{ points: MetricPoint[]; color: string; fill: string }>;
  yMax?: number;
  formatValue: (v: number) => string;
}) {
  const width = 320;
  const height = 120;
  const allPoints = series.flatMap((s) => s.points);
  const stats = seriesStats(allPoints);
  const maxY = yMax ?? Math.max(stats.max * 1.15, 1);
  const firstT = allPoints[0]?.t ?? 0;
  const lastT = allPoints[allPoints.length - 1]?.t ?? 0;

  const timeLabels = useMemo(() => {
    if (allPoints.length < 2) return [];
    const ticks = 4;
    return Array.from({ length: ticks + 1 }, (_, i) => {
      const t = firstT + ((lastT - firstT) * i) / ticks;
      const d = new Date(t);
      return `${String(d.getHours()).padStart(2, "0")}:${String(d.getMinutes()).padStart(2, "0")}`;
    });
  }, [allPoints.length, firstT, lastT]);

  if (allPoints.length === 0) {
    return (
      <div className="flex h-36 items-center justify-center text-xs text-zinc-600">
        Collecting samples…
      </div>
    );
  }

  return (
    <div className="space-y-2">
      <svg
        viewBox={`0 0 ${width} ${height}`}
        className="h-36 w-full"
        preserveAspectRatio="none"
      >
        {[0.25, 0.5, 0.75].map((f) => (
          <line
            key={f}
            x1={0}
            x2={width}
            y1={height * f}
            y2={height * f}
            stroke="rgba(255,255,255,0.06)"
            strokeWidth={1}
          />
        ))}
        {series.map((s) => {
          const line = buildPath(s.points, width, height, maxY);
          if (!line) return null;
          const area = `${line} L${width},${height} L0,${height} Z`;
          return (
            <g key={s.color}>
              <path d={area} fill={s.fill} />
              <path
                d={line}
                fill="none"
                stroke={s.color}
                strokeWidth={1.5}
                vectorEffect="non-scaling-stroke"
              />
            </g>
          );
        })}
      </svg>
      <div className="flex justify-between text-[10px] tabular-nums text-zinc-600">
        {timeLabels.map((label) => (
          <span key={label}>{label}</span>
        ))}
      </div>
      <div className="flex flex-wrap gap-x-3 gap-y-1 text-[11px] text-zinc-500">
        {series.map((s) => {
          const st = seriesStats(s.points);
          return (
            <span key={s.color} className="inline-flex items-center gap-1.5">
              <span
                className="h-1.5 w-1.5 rounded-full"
                style={{ background: s.color }}
              />
              Last: {formatValue(st.last)} · Min: {formatValue(st.min)} · Max:{" "}
              {formatValue(st.max)}
            </span>
          );
        })}
      </div>
    </div>
  );
}

function ChartCard({
  title,
  children,
}: {
  title: string;
  children: ReactNode;
}) {
  return (
    <div className="rounded-xl border border-white/[0.08] bg-[#0a0a0a] p-4">
      <div className="mb-3 flex items-center justify-between">
        <h3 className="text-sm font-medium text-zinc-200">{title}</h3>
      </div>
      {children}
    </div>
  );
}

export function UsagePanel({
  initialUsage = null,
  variant = "compact",
}: UsagePanelProps) {
  const [usage, setUsage] = useState<RuntimeUsageSummary | null>(initialUsage);
  const [loading, setLoading] = useState(!initialUsage);
  const [error, setError] = useState<string | null>(null);
  const [range] = useState("1 hour");

  useEffect(() => {
    let active = true;

    const load = async () => {
      try {
        const res = await fetch("/api/runtime/usage");
        const data = await res.json();
        if (!active) return;
        if (!res.ok) throw new Error(data.error ?? "Failed to load usage");
        setUsage(data.usage);
        setError(null);
      } catch (err) {
        if (active) {
          setError(err instanceof Error ? err.message : "Failed to load usage");
        }
      } finally {
        if (active) setLoading(false);
      }
    };

    if (!initialUsage) void load();
    else setLoading(false);

    const id = window.setInterval(() => void load(), 20000);
    return () => {
      active = false;
      window.clearInterval(id);
    };
  }, [initialUsage]);

  if (variant === "full") {
    return (
      <section id="usage" className="space-y-5">
        <div className="flex flex-wrap items-end justify-between gap-3">
          <div>
            <h1 className="text-lg font-medium text-white">
              Performance Overview
            </h1>
            <p className="text-sm text-zinc-500">
              Server metrics and monitoring
              {usage
                ? ` · ${usage.hostname} · ${usage.hostIp}`
                : ""}
            </p>
          </div>
          <div className="flex items-center gap-2">
            {usage?.hourlyCost != null ? (
              <span className="rounded-full border border-white/10 px-2.5 py-1 text-[11px] text-zinc-400">
                ₹{usage.hourlyCost}/hr
              </span>
            ) : null}
            <span className="rounded-lg border border-white/10 bg-white/[0.03] px-3 py-1.5 text-xs text-zinc-300">
              {range}
            </span>
          </div>
        </div>

        {loading && !usage ? (
          <div className="flex items-center gap-2 py-16 text-sm text-zinc-500">
            <Loader2 className="h-4 w-4 animate-spin" />
            Loading metrics…
          </div>
        ) : error && !usage ? (
          <p className="py-10 text-sm text-red-300/90">{error}</p>
        ) : usage ? (
          <>
            <div className="grid gap-4 md:grid-cols-2">
              <ChartCard title="CPU Usage %">
                <AreaChart
                  series={[
                    {
                      points: usage.charts.cpu,
                      color: "#34d399",
                      fill: "rgba(52,211,153,0.18)",
                    },
                  ]}
                  yMax={Math.max(
                    100,
                    ...usage.charts.cpu.map((p) => p.v),
                    1,
                  )}
                  formatValue={formatPct}
                />
              </ChartCard>

              <ChartCard title="Memory Usage %">
                <AreaChart
                  series={[
                    {
                      points: usage.charts.memory,
                      color: "#60a5fa",
                      fill: "rgba(96,165,250,0.18)",
                    },
                  ]}
                  yMax={100}
                  formatValue={formatPct}
                />
              </ChartCard>

              <ChartCard title="Network Traffic">
                <AreaChart
                  series={[
                    {
                      points: usage.charts.netRx,
                      color: "#34d399",
                      fill: "rgba(52,211,153,0.12)",
                    },
                    {
                      points: usage.charts.netTx,
                      color: "#fbbf24",
                      fill: "rgba(251,191,36,0.12)",
                    },
                  ]}
                  formatValue={formatRate}
                />
              </ChartCard>

              <ChartCard title="Network Packets">
                <AreaChart
                  series={[
                    {
                      points: usage.charts.netRxPkt,
                      color: "#34d399",
                      fill: "rgba(52,211,153,0.12)",
                    },
                    {
                      points: usage.charts.netTxPkt,
                      color: "#fbbf24",
                      fill: "rgba(251,191,36,0.12)",
                    },
                  ]}
                  formatValue={formatPps}
                />
              </ChartCard>

              <ChartCard title="Disk Read">
                <AreaChart
                  series={[
                    {
                      points: usage.charts.diskRead,
                      color: "#34d399",
                      fill: "rgba(52,211,153,0.18)",
                    },
                  ]}
                  formatValue={formatRate}
                />
              </ChartCard>

              <ChartCard title="Disk Write">
                <AreaChart
                  series={[
                    {
                      points: usage.charts.diskWrite,
                      color: "#34d399",
                      fill: "rgba(52,211,153,0.18)",
                    },
                  ]}
                  formatValue={formatRate}
                />
              </ChartCard>
            </div>

            <div className="flex flex-wrap items-center justify-between gap-2 border-t border-white/[0.06] pt-4 text-[11px] text-zinc-600">
              <div>
                <p className="text-zinc-400">Bandwidth usage</p>
                <p>
                  {usage.metrics.find((m) => m.id === "bandwidth")?.usedLabel ??
                    "0 GB"}{" "}
                  /{" "}
                  {usage.metrics.find((m) => m.id === "bandwidth")
                    ?.totalLabel ?? "—"}
                </p>
              </div>
              <p>
                {usage.powerStatus} · {usage.projectCount} projects
                {usage.monthlyEstimate != null
                  ? ` · ~₹${usage.monthlyEstimate}/mo`
                  : ""}
              </p>
            </div>
          </>
        ) : (
          <p className="py-10 text-sm text-zinc-500">
            Runtime host not configured.
          </p>
        )}
      </section>
    );
  }

  return (
    <section id="usage" className="space-y-4">
      <div className="flex items-center justify-between">
        <div>
          <h2 className="text-sm font-medium text-white">Usage</h2>
          <p className="text-xs text-zinc-500">Utho runtime host</p>
        </div>
        {usage?.hourlyCost != null ? (
          <span className="rounded-full border border-white/10 px-2 py-0.5 text-[11px] text-zinc-400">
            ₹{usage.hourlyCost}/hr
          </span>
        ) : null}
      </div>

      <div className="rounded-xl border border-white/[0.08] bg-[#0a0a0a] p-4">
        {loading ? (
          <div className="flex items-center gap-2 py-6 text-sm text-zinc-500">
            <Loader2 className="h-4 w-4 animate-spin" />
            Loading usage…
          </div>
        ) : error ? (
          <p className="py-4 text-sm text-red-300/90">{error}</p>
        ) : usage ? (
          <div className="space-y-4">
            <div className="space-y-1 border-b border-white/[0.06] pb-3">
              <p className="truncate text-xs text-zinc-400">{usage.hostname}</p>
              <p className="text-[11px] text-zinc-600">
                {usage.region} · {usage.powerStatus} · {usage.hostIp}
              </p>
            </div>

            {usage.metrics.map((metric) => (
              <div key={metric.id} className="space-y-1.5">
                <div className="flex items-center justify-between gap-2 text-xs">
                  <span className="text-zinc-400">{metric.label}</span>
                  <span className="tabular-nums text-zinc-500">
                    <span className="text-zinc-300">{metric.usedLabel}</span>
                    {" / "}
                    {metric.totalLabel}
                  </span>
                </div>
                <div className="h-1 overflow-hidden rounded-full bg-white/[0.06]">
                  <div
                    className={cn(
                      "h-full rounded-full transition-all",
                      metric.percent > 85 ? "bg-amber-400" : "bg-zinc-200",
                    )}
                    style={{ width: `${Math.max(2, metric.percent)}%` }}
                  />
                </div>
              </div>
            ))}

            {usage.monthlyEstimate != null ? (
              <p className="pt-1 text-[11px] text-zinc-600">
                Est. ~₹{usage.monthlyEstimate}/mo at current hourly rate
              </p>
            ) : null}
          </div>
        ) : (
          <p className="py-4 text-sm text-zinc-500">
            Runtime host not configured.
          </p>
        )}
      </div>
    </section>
  );
}
