import Link from "next/link";
import { Activity, MoreHorizontal } from "lucide-react";
import { GitHubIcon } from "@/components/icons/github-icon";
import { cn } from "@/lib/utils";

export type ProjectCardData = {
  name: string;
  slug: string;
  repoFullName?: string;
  repoUrl?: string;
  defaultBranch?: string;
  liveUrl?: string | null;
  updatedAt?: string;
  status?: "success" | "failed" | "running" | "queued" | null;
};

function timeAgo(iso?: string) {
  if (!iso) return null;
  const diff = Date.now() - new Date(iso).getTime();
  const mins = Math.floor(diff / 60000);
  if (mins < 1) return "just now";
  if (mins < 60) return `${mins}m ago`;
  const hours = Math.floor(mins / 60);
  if (hours < 24) return `${hours}h ago`;
  const days = Math.floor(hours / 24);
  if (days < 30) return `${days}d ago`;
  return `${Math.floor(days / 30)}mo ago`;
}

function displayHost(liveUrl?: string | null) {
  if (!liveUrl) return null;
  return liveUrl.replace(/^https?:\/\//, "");
}

export function ProjectCard({
  name,
  slug,
  repoFullName,
  defaultBranch = "main",
  liveUrl,
  updatedAt,
  status,
}: ProjectCardData) {
  const host = displayHost(liveUrl);
  const ago = timeAgo(updatedAt);
  const online = status === "success" || Boolean(liveUrl);

  return (
    <Link
      href={`/dashboard/projects/${slug}`}
      className="group block rounded-xl border border-[#2a2a2a] bg-[#0a0a0a] p-4 transition-colors hover:border-[#3a3a3a] hover:bg-[#0d0d0d]"
    >
      <div className="flex items-start justify-between gap-3">
        <div className="flex min-w-0 items-start gap-3">
          <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg border border-[#2a2a2a] bg-[#111] text-sm font-semibold text-zinc-300">
            {name.slice(0, 1).toUpperCase()}
          </div>
          <div className="min-w-0">
            <p className="truncate text-sm font-medium text-white">{name}</p>
            <p className="mt-0.5 truncate text-xs text-zinc-500">
              {host ?? `${slug} · not deployed`}
            </p>
          </div>
        </div>
        <div className="flex shrink-0 items-center gap-1.5 text-zinc-600">
          <Activity
            className={cn(
              "h-3.5 w-3.5",
              online ? "text-emerald-400" : "text-zinc-600",
            )}
          />
          <MoreHorizontal className="h-4 w-4 opacity-0 transition-opacity group-hover:opacity-100" />
        </div>
      </div>

      {repoFullName ? (
        <div className="mt-4 flex items-center gap-1.5 text-xs text-zinc-500">
          <GitHubIcon className="h-3.5 w-3.5" />
          <span className="truncate">{repoFullName}</span>
        </div>
      ) : null}

      <div className="mt-3 flex items-center gap-1.5 text-xs text-zinc-600">
        {ago ? <span>{ago}</span> : <span>No deploys yet</span>}
        <span>on</span>
        <span className="text-zinc-500">{defaultBranch}</span>
      </div>
    </Link>
  );
}

export function EmptyProjectsIllustration() {
  return (
    <div className="grid grid-cols-2 gap-2 rounded-xl border border-white/[0.08] bg-[#111] p-3">
      {["gh", "db", "—", "+"].map((label, index) => (
        <div
          key={index}
          className="flex h-14 w-14 items-center justify-center rounded-lg border border-white/[0.08] bg-black text-xs uppercase text-zinc-500"
        >
          {label === "gh" ? <GitHubIcon className="h-5 w-5" /> : label}
        </div>
      ))}
    </div>
  );
}
