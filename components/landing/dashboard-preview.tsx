"use client";

import {
  Activity,
  AlertTriangle,
  Box,
  Database,
  Globe,
  Layers,
  Network,
  Rocket,
  Server,
} from "lucide-react";
import { cn } from "@/lib/utils";

const toolbarItems = [
  { icon: Rocket, label: "Deploy" },
  { icon: Network, label: "Network" },
  { icon: Layers, label: "Scale" },
  { icon: Activity, label: "Monitor" },
  { icon: Globe, label: "Evolve" },
];

const nodes = [
  {
    id: "backend",
    label: "backend",
    icon: Server,
    status: "warning" as const,
    message: "High CPU usage",
    x: "left-[8%] top-[28%]",
  },
  {
    id: "postgres",
    label: "postgres",
    icon: Database,
    status: "success" as const,
    message: "Just deployed",
    x: "right-[8%] top-[32%]",
  },
  {
    id: "frontend",
    label: "frontend",
    icon: Box,
    status: "success" as const,
    message: "Online",
    x: "left-[32%] bottom-[28%]",
  },
];

export function DashboardPreview() {
  return (
    <div className="glass-panel overflow-hidden rounded-xl shadow-2xl shadow-violet-950/50">
      <div className="flex items-center justify-between border-b border-white/5 px-4 py-3">
        <div className="flex items-center gap-2 text-xs text-zinc-500">
          <span className="text-zinc-300">glorious-hippo</span>
          <span>/</span>
          <span>production</span>
        </div>
        <div className="flex gap-1.5">
          <div className="h-2.5 w-2.5 rounded-full bg-red-500/60" />
          <div className="h-2.5 w-2.5 rounded-full bg-yellow-500/60" />
          <div className="h-2.5 w-2.5 rounded-full bg-green-500/60" />
        </div>
      </div>

      <div className="landing-grid relative aspect-[16/10] min-h-[220px] sm:min-h-[320px] md:min-h-[400px]">
        <svg className="absolute inset-0 h-full w-full" aria-hidden>
          <line
            x1="20%"
            y1="40%"
            x2="45%"
            y2="65%"
            stroke="rgba(255,255,255,0.15)"
            strokeDasharray="4 4"
          />
          <line
            x1="55%"
            y1="65%"
            x2="80%"
            y2="42%"
            stroke="rgba(255,255,255,0.15)"
            strokeDasharray="4 4"
          />
        </svg>

        {nodes.map((node) => (
          <div
            key={node.id}
            className={cn(
              "absolute w-[120px] rounded-lg border border-white/10 bg-[#1a1d24] p-3 shadow-lg sm:w-[140px]",
              node.x,
            )}
          >
            <div className="flex items-center gap-2">
              <node.icon className="h-4 w-4 text-zinc-400" />
              <span className="text-xs font-medium text-zinc-200">
                {node.label}
              </span>
            </div>
            <div className="mt-2 flex items-center gap-1.5">
              {node.status === "warning" ? (
                <AlertTriangle className="h-3 w-3 text-amber-400" />
              ) : (
                <span className="h-2 w-2 rounded-full bg-emerald-400" />
              )}
              <span
                className={cn(
                  "text-[10px]",
                  node.status === "warning"
                    ? "text-amber-300"
                    : "text-emerald-300",
                )}
              >
                {node.message}
              </span>
            </div>
          </div>
        ))}
      </div>

      <div className="flex flex-wrap items-center justify-center gap-4 border-t border-white/5 px-4 py-3 sm:gap-8">
        {toolbarItems.map((item) => (
          <div
            key={item.label}
            className="flex items-center gap-1.5 text-xs text-zinc-500"
          >
            <item.icon className="h-3.5 w-3.5" />
            <span>{item.label}</span>
          </div>
        ))}
      </div>
    </div>
  );
}
