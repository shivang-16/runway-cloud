"use client";

import { useEffect, useState } from "react";
import { Loader2 } from "lucide-react";
import { cn } from "@/lib/utils";
import type { RuntimeUsageSummary } from "@/lib/utho/usage";

type UsagePanelProps = {
  initialUsage?: RuntimeUsageSummary | null;
};

export function UsagePanel({ initialUsage = null }: UsagePanelProps) {
  const [usage, setUsage] = useState<RuntimeUsageSummary | null>(initialUsage);
  const [loading, setLoading] = useState(!initialUsage);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (initialUsage) return;

    let active = true;

    void (async () => {
      try {
        const res = await fetch("/api/runtime/usage");
        const data = await res.json();
        if (!active) return;
        if (!res.ok) throw new Error(data.error ?? "Failed to load usage");
        setUsage(data.usage);
      } catch (err) {
        if (active) {
          setError(err instanceof Error ? err.message : "Failed to load usage");
        }
      } finally {
        if (active) setLoading(false);
      }
    })();

    return () => {
      active = false;
    };
  }, [initialUsage]);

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
