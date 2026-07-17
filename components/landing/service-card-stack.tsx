"use client";

import { Database, Server } from "lucide-react";
import { cn } from "@/lib/utils";

type ServiceCardStackProps = {
  variant: "network" | "scale";
};

export function ServiceCardStack({ variant }: ServiceCardStackProps) {
  if (variant === "network") {
    return (
      <div className="relative mx-auto max-w-sm space-y-4 py-8">
        <div className="glass-panel rounded-xl p-4">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2">
              <Server className="h-4 w-4 text-zinc-400" />
              <span className="text-sm font-medium text-zinc-200">
                ackee analytics
              </span>
            </div>
            <span className="flex items-center gap-1.5 text-xs text-emerald-400">
              <span className="h-1.5 w-1.5 rounded-full bg-emerald-400" />
              Online
            </span>
          </div>
          <p className="mt-2 font-mono text-xs text-zinc-500">
            ackee-analytics.up.railway.app
          </p>
          <div className="mt-3 flex flex-wrap gap-2">
            {["TCP: 5432", "Private", "Encrypted", "<1ms"].map((tag) => (
              <span
                key={tag}
                className="rounded-full border border-white/10 bg-white/5 px-2 py-0.5 text-[10px] text-zinc-400"
              >
                {tag}
              </span>
            ))}
          </div>
        </div>

        <div className="glass-panel ml-8 rounded-xl p-4">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2">
              <Database className="h-4 w-4 text-red-400/80" />
              <span className="text-sm font-medium text-zinc-200">postgres</span>
            </div>
            <span className="flex items-center gap-1.5 text-xs text-emerald-400">
              <span className="h-1.5 w-1.5 rounded-full bg-emerald-400" />
              Online
            </span>
          </div>
          <p className="mt-2 font-mono text-xs text-zinc-500">
            postgres.internal
          </p>
        </div>
      </div>
    );
  }

  return (
    <div className="relative mx-auto max-w-xs py-8">
      {[0, 1, 2].map((i) => (
        <div
          key={i}
          className={cn(
            "glass-panel rounded-xl p-4",
            i > 0 && "-mt-2",
            i === 1 && "ml-4 opacity-90",
            i === 2 && "ml-8 opacity-80",
          )}
          style={{ zIndex: 3 - i }}
        >
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2">
              <Server className="h-4 w-4 text-zinc-400" />
              <span className="text-sm font-medium text-zinc-200">backend</span>
            </div>
            <span className="flex items-center gap-1.5 text-xs text-emerald-400">
              <span className="h-1.5 w-1.5 rounded-full bg-emerald-400" />
              Online
            </span>
          </div>
          <p className="mt-1 text-[10px] text-zinc-500">
            Replica {i + 1} · 512 MB · us-west
          </p>
        </div>
      ))}
    </div>
  );
}
