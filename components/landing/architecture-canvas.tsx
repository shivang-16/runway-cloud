"use client";

import {
  BarChart3,
  Box,
  Database,
  Layers,
  Server,
} from "lucide-react";
import { cn } from "@/lib/utils";

const services = [
  {
    id: "frontend",
    label: "frontend",
    icon: Box,
    status: "Deployed just now",
    x: "left-[5%] top-[12%]",
  },
  {
    id: "backend",
    label: "backend",
    icon: Server,
    status: "Deployed just now",
    x: "left-[38%] top-[8%]",
  },
  {
    id: "redis",
    label: "redis",
    icon: Layers,
    status: "Deployed just now",
    x: "right-[8%] top-[15%]",
  },
  {
    id: "metabase",
    label: "Metabase",
    icon: BarChart3,
    status: "Deployed just now",
    x: "left-[12%] bottom-[18%]",
    inGroup: true,
  },
  {
    id: "postgres",
    label: "postgres",
    icon: Database,
    status: "Deployed just now",
    x: "left-[12%] bottom-[38%]",
    inGroup: true,
  },
];

export function ArchitectureCanvas() {
  return (
    <div className="glass-panel overflow-hidden rounded-xl">
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-white/5 px-4 py-3">
        <div className="flex items-center gap-2 text-xs text-zinc-500">
          <span className="text-zinc-300">project_name</span>
          <span>/</span>
          <span>production</span>
        </div>
        <div className="flex gap-2">
          <button className="rounded-md border border-white/10 px-2 py-1 text-xs text-zinc-400">
            Sync
          </button>
          <button className="rounded-md border border-white/10 px-2 py-1 text-xs text-zinc-400">
            + Create
          </button>
        </div>
      </div>

      <div className="landing-grid relative aspect-[16/9] min-h-[280px] sm:min-h-[360px]">
        <svg className="absolute inset-0 h-full w-full" aria-hidden>
          <line x1="18%" y1="22%" x2="42%" y2="18%" stroke="rgba(255,255,255,0.12)" strokeDasharray="4 4" />
          <line x1="52%" y1="18%" x2="78%" y2="24%" stroke="rgba(255,255,255,0.12)" strokeDasharray="4 4" />
          <line x1="42%" y1="22%" x2="22%" y2="55%" stroke="rgba(255,255,255,0.12)" strokeDasharray="4 4" />
        </svg>

        <div className="absolute left-[8%] bottom-[12%] rounded-lg border border-dashed border-white/10 bg-[#1a1d24]/60 p-3">
          <span className="text-[10px] uppercase tracking-wider text-zinc-500">
            Database
          </span>
        </div>

        {services.map((service) => (
          <div
            key={service.id}
            className={cn(
              "absolute w-[110px] rounded-lg border border-white/10 bg-[#1a1d24] p-2.5 sm:w-[130px]",
              service.x,
            )}
          >
            <div className="flex items-center gap-2">
              <service.icon className="h-3.5 w-3.5 text-zinc-400" />
              <span className="text-xs font-medium text-zinc-200">
                {service.label}
              </span>
            </div>
            <div className="mt-1.5 flex items-center gap-1.5">
              <span className="h-1.5 w-1.5 rounded-full bg-emerald-400" />
              <span className="text-[10px] text-emerald-300/80">
                {service.status}
              </span>
            </div>
          </div>
        ))}
      </div>

      <div className="flex flex-wrap gap-4 border-t border-white/5 px-4 py-3 text-xs text-zinc-500">
        {["Architecture", "Observability", "Logs", "Settings", "Share"].map(
          (tab) => (
            <span
              key={tab}
              className={cn(tab === "Architecture" && "text-white")}
            >
              {tab}
            </span>
          ),
        )}
      </div>
    </div>
  );
}
