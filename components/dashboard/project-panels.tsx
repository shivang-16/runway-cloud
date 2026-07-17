"use client";

import type { ReactNode } from "react";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  CheckCircle2,
  ChevronDown,
  Copy,
  ExternalLink,
  GitBranch,
  Loader2,
  Play,
  RefreshCw,
  Search,
  XCircle,
} from "lucide-react";
import { cn } from "@/lib/utils";
import { Button } from "@/components/ui/button";
import { GitHubIcon } from "@/components/icons/github-icon";

export type DeploymentLogEntry = {
  timestamp: string;
  level: "info" | "success" | "warn" | "error";
  message: string;
};

export type DeploymentSnapshot = {
  _id: string;
  status: "queued" | "running" | "success" | "failed";
  buildStrategy?: string;
  detectedLanguage?: string;
  detectedFramework?: string;
  hasDockerfile?: boolean;
  uthoCloudId?: string;
  containerPort?: number;
  containerName?: string;
  liveUrl?: string;
  error?: string;
  logs: DeploymentLogEntry[];
  createdAt?: string;
  startedAt?: string;
  completedAt?: string;
};

type BuildLogsPanelProps = {
  deployment: DeploymentSnapshot | null;
  loading: boolean;
  isActive: boolean;
};

export function BuildLogsPanel({
  deployment,
  loading,
  isActive,
}: BuildLogsPanelProps) {
  const [open, setOpen] = useState(true);
  const [query, setQuery] = useState("");
  const bottomRef = useRef<HTMLDivElement>(null);

  const logs = deployment?.logs ?? [];
  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return logs;
    return logs.filter((l) => l.message.toLowerCase().includes(q));
  }, [logs, query]);

  const warnCount = logs.filter(
    (l) => l.level === "warn" || l.level === "error",
  ).length;

  useEffect(() => {
    if (isActive) bottomRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [logs.length, isActive]);

  useEffect(() => {
    // Keep build logs open while deploying
    if (isActive) setOpen(true);
  }, [isActive]);

  const durationLabel = formatDuration(
    deployment?.startedAt ?? deployment?.createdAt,
    deployment?.completedAt,
  );

  return (
    <div className="overflow-hidden rounded-xl border border-[#2a2a2a] bg-[#0a0a0a]">
      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        className="flex w-full items-center justify-between gap-3 px-4 py-3.5 text-left hover:bg-white/[0.02]"
      >
        <div className="flex items-center gap-2">
          <ChevronDown
            className={cn(
              "h-4 w-4 text-[#666] transition-transform",
              !open && "-rotate-90",
            )}
          />
          <span className="text-sm font-medium text-white">Build Logs</span>
          {warnCount > 0 ? (
            <span className="rounded-full bg-amber-500/15 px-2 py-0.5 text-[11px] text-amber-300">
              {warnCount}
            </span>
          ) : null}
        </div>
        <div className="flex items-center gap-2 text-xs text-[#888]">
          {logs.length > 0 ? (
            <span className="rounded-md border border-[#2a2a2a] px-2 py-0.5 text-[11px] text-[#a1a1a1]">
              Run Summary
            </span>
          ) : null}
          {durationLabel ? <span>{durationLabel}</span> : null}
          {deployment?.status === "success" ? (
            <CheckCircle2 className="h-4 w-4 text-[#52a8ff]" />
          ) : deployment?.status === "failed" ? (
            <XCircle className="h-4 w-4 text-red-400" />
          ) : isActive ? (
            <Loader2 className="h-4 w-4 animate-spin text-[#888]" />
          ) : null}
        </div>
      </button>

      {open ? (
        <div className="border-t border-[#1f1f1f]">
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#1f1f1f] px-4 py-2 text-xs text-[#888]">
            <span>{logs.length} lines</span>
            <div className="relative">
              <Search className="pointer-events-none absolute left-2 top-1/2 h-3 w-3 -translate-y-1/2 text-[#666]" />
              <input
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder="Find in logs"
                className="h-7 w-44 rounded-md border border-[#2a2a2a] bg-black pl-7 pr-2 text-xs text-zinc-200 outline-none placeholder:text-[#555] focus:border-[#444]"
              />
            </div>
          </div>

          <div className="max-h-[480px] overflow-y-auto font-mono text-[12px]">
            {loading && logs.length === 0 ? (
              <div className="flex items-center gap-2 px-4 py-8 text-[#888]">
                <Loader2 className="h-4 w-4 animate-spin" />
                Loading build logs…
              </div>
            ) : filtered.length === 0 ? (
              <div className="px-4 py-8 text-center text-[#555]">
                {logs.length === 0
                  ? "Waiting for deployment logs…"
                  : "No matching lines"}
              </div>
            ) : (
              filtered.map((log, index) => (
                <div
                  key={`${log.timestamp}-${index}`}
                  className="flex gap-3 border-b border-white/[0.03] px-4 py-1.5"
                >
                  <span className="shrink-0 tabular-nums text-[#555]">
                    {formatLogTime(log.timestamp)}
                  </span>
                  <span
                    className={cn(
                      "min-w-0 break-all",
                      log.level === "success" && "text-emerald-300",
                      log.level === "warn" && "text-amber-300",
                      log.level === "error" && "text-red-300",
                      log.level === "info" && "text-[#d4d4d4]",
                    )}
                  >
                    {log.message}
                  </span>
                </div>
              ))
            )}
            <div ref={bottomRef} />
          </div>

          {deployment?.error ? (
            <div className="border-t border-red-500/20 bg-red-500/5 px-4 py-3 text-xs text-red-300">
              {deployment.error}
            </div>
          ) : null}
        </div>
      ) : null}
    </div>
  );
}

type RuntimeLogLine = {
  timestamp: string | null;
  message: string;
};

type RuntimeLogsPanelProps = {
  projectId: string;
  containerName?: string | null;
  host?: string | null;
  enabled: boolean;
};

export function RuntimeLogsPanel({
  projectId,
  containerName,
  host,
  enabled,
}: RuntimeLogsPanelProps) {
  const [lines, setLines] = useState<RuntimeLogLine[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [query, setQuery] = useState("");
  const [live, setLive] = useState(true);

  const load = useCallback(async () => {
    if (!enabled) return;
    setLoading(true);
    setError(null);
    try {
      const res = await fetch(`/api/projects/${projectId}/logs?tail=300`);
      const data = await res.json();
      if (!res.ok) throw new Error(data.error ?? "Failed to load logs");
      setLines(data.lines ?? []);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to load logs");
    } finally {
      setLoading(false);
    }
  }, [enabled, projectId]);

  useEffect(() => {
    if (!enabled) return;
    void load();
  }, [enabled, load]);

  useEffect(() => {
    if (!enabled || !live) return;
    const id = setInterval(() => void load(), 4000);
    return () => clearInterval(id);
  }, [enabled, live, load]);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return lines;
    return lines.filter((l) => l.message.toLowerCase().includes(q));
  }, [lines, query]);

  if (!containerName) {
    return (
      <div className="rounded-xl border border-dashed border-[#2a2a2a] px-6 py-16 text-center">
        <p className="text-sm text-[#888]">No running container yet</p>
        <p className="mt-2 text-xs text-[#555]">
          Deploy the project to stream Docker runtime logs from Utho.
        </p>
      </div>
    );
  }

  return (
    <div className="overflow-hidden rounded-xl border border-[#2a2a2a] bg-[#0a0a0a]">
      <div className="flex flex-wrap items-center gap-2 border-b border-[#1f1f1f] px-3 py-2">
        <div className="relative min-w-[200px] flex-1">
          <Search className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-[#666]" />
          <input
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Search logs…"
            className="h-8 w-full rounded-md border border-[#2a2a2a] bg-black pl-8 pr-3 text-sm text-zinc-200 outline-none placeholder:text-[#555] focus:border-[#444]"
          />
        </div>
        <Button
          type="button"
          size="sm"
          variant={live ? "default" : "outline"}
          className="h-8 gap-1.5"
          onClick={() => setLive((v) => !v)}
        >
          <Play className="h-3.5 w-3.5" />
          Live
        </Button>
        <Button
          type="button"
          size="sm"
          variant="outline"
          className="h-8 gap-1.5"
          onClick={() => void load()}
          disabled={loading}
        >
          {loading ? (
            <Loader2 className="h-3.5 w-3.5 animate-spin" />
          ) : (
            <RefreshCw className="h-3.5 w-3.5" />
          )}
        </Button>
      </div>

      <div className="border-b border-[#1f1f1f] px-4 py-2 text-[11px] text-[#666]">
        Container <span className="text-[#a1a1a1]">{containerName}</span>
        {host ? (
          <>
            {" · "}
            <span className="text-[#a1a1a1]">{host}</span>
          </>
        ) : null}
        {" · "}
        {lines.length} lines
      </div>

      {error ? (
        <div className="border-b border-red-500/20 bg-red-500/5 px-4 py-3 text-xs text-red-300">
          {error}
        </div>
      ) : null}

      <div className="overflow-x-auto">
        <table className="w-full min-w-[720px] border-collapse text-left font-mono text-[12px]">
          <thead className="sticky top-0 bg-[#0a0a0a] text-[11px] uppercase tracking-wide text-[#666]">
            <tr className="border-b border-[#1f1f1f]">
              <th className="px-4 py-2 font-medium">Time</th>
              <th className="px-4 py-2 font-medium">Host</th>
              <th className="px-4 py-2 font-medium">Message</th>
            </tr>
          </thead>
          <tbody>
            {loading && filtered.length === 0 ? (
              <tr>
                <td colSpan={3} className="px-4 py-10 text-center text-zinc-500">
                  <Loader2 className="mr-2 inline h-4 w-4 animate-spin" />
                  Fetching container logs…
                </td>
              </tr>
            ) : filtered.length === 0 ? (
              <tr>
                <td colSpan={3} className="px-4 py-10 text-center text-zinc-600">
                  No log output yet
                </td>
              </tr>
            ) : (
              filtered.map((line, index) => (
                <tr
                  key={`${line.timestamp}-${index}`}
                  className="border-b border-white/[0.04] align-top hover:bg-white/[0.02]"
                >
                  <td className="whitespace-nowrap px-4 py-2 tabular-nums text-zinc-500">
                    {line.timestamp
                      ? formatRuntimeTime(line.timestamp)
                      : "—"}
                  </td>
                  <td className="max-w-[180px] truncate px-4 py-2 text-zinc-500">
                    {host ?? "—"}
                  </td>
                  <td className="px-4 py-2 break-all text-zinc-200">
                    {line.message}
                  </td>
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>
    </div>
  );
}

function formatLogTime(iso: string) {
  try {
    return new Date(iso).toLocaleTimeString(undefined, {
      hour12: false,
      hour: "2-digit",
      minute: "2-digit",
      second: "2-digit",
    });
  } catch {
    return "";
  }
}

function formatRuntimeTime(iso: string) {
  try {
    const d = new Date(iso);
    const mon = d.toLocaleString("en-US", { month: "short" }).toUpperCase();
    const day = d.getDate();
    const time = d.toLocaleTimeString(undefined, {
      hour12: false,
      hour: "2-digit",
      minute: "2-digit",
      second: "2-digit",
    });
    const ms = String(d.getMilliseconds()).padStart(2, "0").slice(0, 2);
    return `${mon} ${day} ${time}.${ms}`;
  } catch {
    return iso;
  }
}

function formatDuration(start?: string, end?: string) {
  if (!start) return null;
  const s = new Date(start).getTime();
  const e = end ? new Date(end).getTime() : Date.now();
  if (!Number.isFinite(s) || !Number.isFinite(e) || e < s) return null;
  const sec = Math.round((e - s) / 1000);
  if (sec < 60) return `${sec}s`;
  const m = Math.floor(sec / 60);
  const r = sec % 60;
  return `${m}m ${r}s`;
}

export function CopyableUrl({ url }: { url: string }) {
  const [copied, setCopied] = useState(false);
  return (
    <button
      type="button"
      className="group flex max-w-full items-center gap-2 rounded-md border border-[#2a2a2a] bg-black px-2.5 py-1.5 text-left text-sm text-[#52a8ff] hover:border-[#3a3a3a]"
      onClick={async () => {
        await navigator.clipboard.writeText(url);
        setCopied(true);
        setTimeout(() => setCopied(false), 1200);
      }}
    >
      <span className="truncate">{url.replace(/^https?:\/\//, "")}</span>
      {copied ? (
        <CheckCircle2 className="h-3.5 w-3.5 shrink-0 text-emerald-400" />
      ) : (
        <Copy className="h-3.5 w-3.5 shrink-0 text-[#555] group-hover:text-[#888]" />
      )}
    </button>
  );
}

export function StatusPill({
  status,
}: {
  status: "queued" | "running" | "success" | "failed" | null;
}) {
  if (!status) {
    return (
      <span className="inline-flex items-center gap-1.5 text-sm text-zinc-500">
        <span className="h-2 w-2 rounded-full bg-zinc-600" />
        Not deployed
      </span>
    );
  }

  const map = {
    queued: { label: "Queued", dot: "bg-zinc-400", text: "text-zinc-300" },
    running: { label: "Building", dot: "bg-amber-400", text: "text-amber-200" },
    success: { label: "Ready", dot: "bg-emerald-400", text: "text-emerald-300" },
    failed: { label: "Error", dot: "bg-red-400", text: "text-red-300" },
  } as const;

  const s = map[status];
  return (
    <span className={cn("inline-flex items-center gap-1.5 text-sm", s.text)}>
      <span className={cn("h-2 w-2 rounded-full", s.dot)} />
      {s.label}
      {status === "success" ? (
        <span className="ml-1 rounded-full bg-white/[0.06] px-1.5 py-0.5 text-[10px] font-medium uppercase tracking-wide text-[#a1a1a1]">
          Latest
        </span>
      ) : null}
      {status === "running" ? (
        <Loader2 className="h-3 w-3 animate-spin" />
      ) : null}
    </span>
  );
}

export function MetaLabel({
  label,
  children,
}: {
  label: string;
  children: ReactNode;
}) {
  return (
    <div>
      <p className="text-[11px] font-medium uppercase tracking-wide text-[#666]">
        {label}
      </p>
      <div className="mt-1.5 text-sm text-[#ededed]">{children}</div>
    </div>
  );
}

export function SourceRow({
  branch,
  repoFullName,
  repoUrl,
}: {
  branch: string;
  repoFullName: string;
  repoUrl: string;
}) {
  return (
    <div className="flex flex-wrap items-center gap-2 text-sm text-zinc-400">
      <GitBranch className="h-3.5 w-3.5" />
      <span className="text-zinc-200">{branch}</span>
      <span className="text-zinc-600">·</span>
      <a
        href={repoUrl}
        target="_blank"
        rel="noopener noreferrer"
        className="inline-flex items-center gap-1.5 text-zinc-400 hover:text-zinc-200"
      >
        <GitHubIcon className="h-3.5 w-3.5" />
        {repoFullName}
        <ExternalLink className="h-3 w-3" />
      </a>
    </div>
  );
}
