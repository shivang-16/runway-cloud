"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useState, type ReactNode } from "react";
import {
  CheckCircle2,
  ChevronDown,
  Clock,
  ExternalLink,
  Globe,
  Loader2,
  MoreHorizontal,
  Play,
  ScrollText,
  TrainFront,
} from "lucide-react";
import { DashboardSidebar } from "@/components/dashboard/dashboard-sidebar";
import {
  BuildLogsPanel,
  MetaLabel,
  RuntimeLogsPanel,
  SourceRow,
  StatusPill,
  VisitUrl,
  type DeploymentSnapshot,
} from "@/components/dashboard/project-panels";
import {
  SettingsPanel,
  type ProjectSettingsData,
} from "@/components/dashboard/settings-panel";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";

type TabId = "deployment" | "logs" | "source" | "settings";

type ProjectDetailProps = {
  project: {
    _id: string;
    name: string;
    slug: string;
    repoFullName: string;
    repoUrl: string;
    defaultBranch: string;
    containerName?: string | null;
    containerPort?: number | null;
    createdAt?: string;
  };
  initialSettings: ProjectSettingsData;
  initialDeploymentId: string | null;
  latestDeploymentStatus: "queued" | "running" | "success" | "failed" | null;
  initialLiveUrl?: string | null;
  initialDeployment?: DeploymentSnapshot | null;
};

export function ProjectDetailView({
  project,
  initialSettings,
  initialDeploymentId,
  latestDeploymentStatus,
  initialLiveUrl = null,
  initialDeployment = null,
}: ProjectDetailProps) {
  const router = useRouter();
  const [tab, setTab] = useState<TabId>("deployment");
  const [activeDeploymentId, setActiveDeploymentId] = useState(
    initialDeploymentId,
  );
  const [deployment, setDeployment] = useState<DeploymentSnapshot | null>(
    initialDeployment,
  );
  const [currentStatus, setCurrentStatus] = useState(latestDeploymentStatus);
  const [deploying, setDeploying] = useState(false);
  const [deployError, setDeployError] = useState<string | null>(null);
  const [liveUrl, setLiveUrl] = useState<string | null>(initialLiveUrl);
  const [loadingDeploy, setLoadingDeploy] = useState(
    Boolean(initialDeploymentId) && !initialDeployment,
  );
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [summaryOpen, setSummaryOpen] = useState(false);

  const isRunning =
    currentStatus === "running" || currentStatus === "queued";

  const containerName =
    deployment?.containerName ?? project.containerName ?? null;
  const host = liveUrl?.replace(/^https?:\/\//, "") ?? null;
  const duration = formatDurationLabel(
    deployment?.startedAt ?? deployment?.createdAt,
    deployment?.completedAt,
  );
  const createdAgo = formatAgo(deployment?.createdAt ?? project.createdAt);

  useEffect(() => {
    if (!activeDeploymentId) {
      setDeployment(null);
      setLoadingDeploy(false);
      return;
    }

    let active = true;
    let interval: ReturnType<typeof setInterval> | null = null;

    const stop = () => {
      if (interval) {
        clearInterval(interval);
        interval = null;
      }
    };

    const fetchDeployment = async () => {
      try {
        const response = await fetch(`/api/deployments/${activeDeploymentId}`);
        const data = await response.json();
        if (!response.ok || !active) return;

        const d = data.deployment as DeploymentSnapshot;
        setDeployment(d);
        setCurrentStatus(d.status);
        setLiveUrl(d.liveUrl ?? null);
        setLoadingDeploy(false);

        if (d.status === "success" || d.status === "failed") stop();
      } catch {
        if (active) setLoadingDeploy(false);
      }
    };

    void fetchDeployment();
    interval = setInterval(() => void fetchDeployment(), 1500);

    return () => {
      active = false;
      stop();
    };
  }, [activeDeploymentId]);

  const startDeployment = async () => {
    setDeploying(true);
    setDeployError(null);
    setTab("deployment");

    try {
      const response = await fetch(`/api/projects/${project._id}/deploy`, {
        method: "POST",
      });
      const data = await response.json();
      if (!response.ok) {
        throw new Error(data.error ?? "Failed to start deployment");
      }

      setActiveDeploymentId(data.deploymentId);
      setCurrentStatus("queued");
      setDeployment(null);
      setLoadingDeploy(true);
      router.replace(
        `/dashboard/projects/${project.slug}?deploy=${data.deploymentId}`,
      );
    } catch (error) {
      setDeployError(
        error instanceof Error ? error.message : "Failed to start deployment",
      );
    } finally {
      setDeploying(false);
    }
  };

  const shortId = activeDeploymentId ? activeDeploymentId.slice(-8) : "—";

  const tabs: Array<{ id: TabId; label: string }> = [
    { id: "deployment", label: "Deployment" },
    { id: "logs", label: "Logs" },
    { id: "source", label: "Source" },
    { id: "settings", label: "Settings" },
  ];

  return (
    <div className="flex min-h-screen bg-black text-white">
      <DashboardSidebar />

      <main className="min-w-0 flex-1 overflow-y-auto">
        {/* Header */}
        <div className="border-b border-[#1f1f1f] px-6 pt-5 md:px-8">
          <div className="flex flex-wrap items-start justify-between gap-4">
            <div className="min-w-0">
              <div className="flex flex-wrap items-center gap-1.5 text-[13px] text-[#888]">
                <Link
                  href="/dashboard"
                  className="transition-colors hover:text-zinc-200"
                >
                  {project.name}
                </Link>
                <span className="text-[#444]">/</span>
                <span>Deployments</span>
                <span className="text-[#444]">/</span>
                <span className="font-mono text-[#a1a1a1]">{shortId}</span>
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <Button
                variant="outline"
                size="sm"
                className="h-8 gap-1.5"
                onClick={() => void startDeployment()}
                disabled={deploying || isRunning}
              >
                {deploying || isRunning ? (
                  <Loader2 className="h-3.5 w-3.5 animate-spin" />
                ) : (
                  <Play className="h-3.5 w-3.5" />
                )}
                Redeploy
              </Button>
              <Button
                variant="outline"
                size="sm"
                className="h-8 gap-1.5"
                onClick={() => setTab("logs")}
              >
                <ScrollText className="h-3.5 w-3.5" />
                Logs
              </Button>
              {liveUrl ? (
                <a
                  href={liveUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex h-8 items-center gap-1.5 rounded-md bg-white px-3 text-sm font-medium text-black transition-colors hover:bg-zinc-200"
                >
                  Visit
                  <ExternalLink className="h-3.5 w-3.5" />
                </a>
              ) : (
                <Button
                  size="sm"
                  className="h-8 gap-1.5"
                  onClick={() => void startDeployment()}
                  disabled={deploying || isRunning}
                >
                  Visit
                </Button>
              )}
              <button
                type="button"
                className="inline-flex h-8 w-8 items-center justify-center rounded-md border border-[#2a2a2a] text-[#888] hover:bg-white/[0.04] hover:text-white"
                aria-label="More"
              >
                <MoreHorizontal className="h-4 w-4" />
              </button>
            </div>
          </div>

          {/* Tabs — underline style like Vercel */}
          <div className="mt-5 flex gap-5 overflow-x-auto">
            {tabs.map((t) => (
              <button
                key={t.id}
                type="button"
                onClick={() => setTab(t.id)}
                className={cn(
                  "relative pb-3 text-sm transition-colors",
                  tab === t.id
                    ? "text-white"
                    : "text-[#888] hover:text-zinc-300",
                )}
              >
                {t.label}
                {tab === t.id ? (
                  <span className="absolute inset-x-0 -bottom-px h-[2px] rounded-full bg-white" />
                ) : null}
              </button>
            ))}
          </div>
        </div>

        <div className="space-y-3 px-6 py-6 md:px-8">
          {deployError ? (
            <div className="rounded-lg border border-red-500/30 bg-red-500/10 px-4 py-3 text-sm text-red-300">
              {deployError}
            </div>
          ) : null}

          {tab === "deployment" ? (
            <>
              {/* Main deployment card */}
              <div className="overflow-hidden rounded-xl border border-[#2a2a2a] bg-[#0a0a0a]">
                <div className="grid gap-0 lg:grid-cols-[280px_minmax(0,1fr)]">
                  {/* Preview thumbnail */}
                  <div className="border-b border-[#2a2a2a] p-4 lg:border-b-0 lg:border-r">
                    <div className="flex aspect-[16/10] items-center justify-center overflow-hidden rounded-lg border border-[#2a2a2a] bg-[#111]">
                      <div className="text-center">
                        <div className="mx-auto flex h-11 w-11 items-center justify-center rounded-lg bg-white text-black">
                          <TrainFront className="h-5 w-5" />
                        </div>
                        <p className="mt-3 text-xs text-[#666]">Preview</p>
                      </div>
                    </div>
                  </div>

                  {/* Metadata */}
                  <div className="space-y-5 p-5">
                    <div className="grid gap-5 sm:grid-cols-2 xl:grid-cols-4">
                      <MetaLabel label="Created">
                        <span className="text-[#ededed]">
                          {createdAgo ?? "—"}
                        </span>
                      </MetaLabel>
                      <MetaLabel label="Status">
                        <StatusPill status={currentStatus} />
                      </MetaLabel>
                      <MetaLabel label="Duration">
                        <span className="inline-flex items-center gap-1.5 text-[#ededed]">
                          <Clock className="h-3.5 w-3.5 text-[#666]" />
                          {duration ?? (isRunning ? "In progress" : "—")}
                          {createdAgo && duration ? (
                            <span className="text-[#666]">· {createdAgo}</span>
                          ) : null}
                        </span>
                      </MetaLabel>
                      <MetaLabel label="Environment">
                        <span className="inline-flex items-center gap-1.5 text-[#ededed]">
                          <Globe className="h-3.5 w-3.5 text-[#666]" />
                          Production
                          {currentStatus === "success" ? (
                            <span className="rounded-full bg-[#0070f3]/15 px-1.5 py-0.5 text-[10px] font-medium text-[#52a8ff]">
                              Current
                            </span>
                          ) : null}
                        </span>
                      </MetaLabel>
                    </div>

                    <div className="h-px bg-[#1f1f1f]" />

                    <div className="grid gap-5 sm:grid-cols-2">
                      <div>
                        <p className="text-[11px] font-medium uppercase tracking-wide text-[#666]">
                          Domains
                        </p>
                        <div className="mt-2 space-y-2">
                          {liveUrl ? (
                            <>
                              <VisitUrl url={liveUrl} />
                              <a
                                href={liveUrl}
                                target="_blank"
                                rel="noopener noreferrer"
                                className="block truncate text-[13px] text-[#888] hover:text-zinc-300"
                              >
                                {host}
                              </a>
                            </>
                          ) : (
                            <span className="text-sm text-[#666]">
                              No domain yet — deploy to assign a subdomain
                            </span>
                          )}
                          {(deployment?.containerPort ||
                            deployment?.uthoCloudId) && (
                            <p className="text-xs text-[#555]">
                              {deployment.containerPort
                                ? `Internal port ${deployment.containerPort}`
                                : ""}
                              {deployment.uthoCloudId
                                ? `${deployment.containerPort ? " · " : ""}Utho ${deployment.uthoCloudId}`
                                : ""}
                            </p>
                          )}
                        </div>
                      </div>

                      <div>
                        <p className="text-[11px] font-medium uppercase tracking-wide text-[#666]">
                          Source
                        </p>
                        <div className="mt-2">
                          <SourceRow
                            branch={project.defaultBranch}
                            repoFullName={project.repoFullName}
                            repoUrl={project.repoUrl}
                          />
                        </div>
                        <p className="mt-2 text-xs text-[#555]">
                          {deployment?.detectedFramework ||
                            deployment?.detectedLanguage ||
                            "Stack detected on deploy"}
                          {deployment?.buildStrategy
                            ? ` · ${deployment.buildStrategy}`
                            : ""}
                          {deployment?.hasDockerfile
                            ? " · Dockerfile"
                            : deployment
                              ? " · Auto Dockerfile"
                              : ""}
                        </p>
                      </div>
                    </div>
                  </div>
                </div>
              </div>

              {/* Collapsible rows */}
              <CollapsibleRow
                title="Deployment Settings"
                open={settingsOpen}
                onToggle={() => setSettingsOpen((v) => !v)}
                right={
                  <span className="rounded-full bg-[#0070f3]/15 px-2 py-0.5 text-[11px] font-medium text-[#52a8ff]">
                    Shared runtime
                  </span>
                }
              >
                <div className="space-y-2 px-4 py-3 text-sm text-[#a1a1a1]">
                  <p>
                    Apps deploy as Docker containers on your Utho shared host.
                  </p>
                  <p>
                    Public URL uses subdomain routing via nginx on port 80.
                  </p>
                </div>
              </CollapsibleRow>

              {!activeDeploymentId ? (
                <div className="rounded-xl border border-dashed border-[#2a2a2a] px-6 py-12 text-center">
                  <p className="text-sm text-[#888]">
                    No deployment yet for this project
                  </p>
                  <Button
                    onClick={() => void startDeployment()}
                    disabled={deploying}
                    className="mt-5 gap-2"
                  >
                    {deploying ? (
                      <Loader2 className="h-4 w-4 animate-spin" />
                    ) : (
                      <Play className="h-4 w-4" />
                    )}
                    Redeploy now
                  </Button>
                </div>
              ) : (
                <BuildLogsPanel
                  deployment={deployment}
                  loading={loadingDeploy}
                  isActive={isRunning}
                />
              )}

              <CollapsibleRow
                title="Deployment Summary"
                open={summaryOpen}
                onToggle={() => setSummaryOpen((v) => !v)}
                right={
                  currentStatus === "success" ? (
                    <CheckCircle2 className="h-4 w-4 text-[#52a8ff]" />
                  ) : isRunning ? (
                    <Loader2 className="h-4 w-4 animate-spin text-[#888]" />
                  ) : currentStatus === "failed" ? (
                    <span className="text-xs text-red-400">Failed</span>
                  ) : (
                    <Clock className="h-4 w-4 text-[#555]" />
                  )
                }
              >
                <div className="grid gap-3 px-4 py-3 text-sm sm:grid-cols-3">
                  <SummaryItem
                    label="Container"
                    value={containerName ?? "—"}
                  />
                  <SummaryItem
                    label="Port"
                    value={
                      deployment?.containerPort
                        ? String(deployment.containerPort)
                        : "—"
                    }
                  />
                  <SummaryItem
                    label="Cloud ID"
                    value={deployment?.uthoCloudId ?? "—"}
                  />
                </div>
              </CollapsibleRow>

              <CollapsibleRow
                title="Assigning Custom Domains"
                open={false}
                onToggle={() => undefined}
                right={
                  liveUrl ? (
                    <CheckCircle2 className="h-4 w-4 text-[#52a8ff]" />
                  ) : (
                    <Clock className="h-4 w-4 text-[#555]" />
                  )
                }
                static
              />

              {/* Feature cards — 4 like Vercel */}
              <div className="grid gap-3 pt-2 sm:grid-cols-2 xl:grid-cols-4">
                <FeatureCard
                  title="Runtime Logs"
                  description="View and debug runtime logs & errors"
                  onClick={() => setTab("logs")}
                />
                <FeatureCard
                  title="Observability"
                  description="Monitor app health & performance"
                  badge="Soon"
                />
                <FeatureCard
                  title="Speed Insights"
                  description="Performance metrics from real users"
                  badge="Not Enabled"
                />
                <a
                  href={project.repoUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="rounded-xl border border-[#2a2a2a] bg-[#0a0a0a] p-4 transition-colors hover:border-[#3a3a3a] hover:bg-[#0d0d0d]"
                >
                  <p className="text-sm font-medium text-white">Source</p>
                  <p className="mt-1 text-xs leading-relaxed text-[#888]">
                    Open the GitHub repository for this project
                  </p>
                </a>
              </div>
            </>
          ) : null}

          {tab === "logs" ? (
            <RuntimeLogsPanel
              projectId={project._id}
              containerName={containerName}
              host={host}
              enabled={tab === "logs"}
            />
          ) : null}

          {tab === "source" ? (
            <div className="rounded-xl border border-[#2a2a2a] bg-[#0a0a0a] p-6">
              <h2 className="text-sm font-medium text-white">Repository</h2>
              <div className="mt-4">
                <SourceRow
                  branch={project.defaultBranch}
                  repoFullName={project.repoFullName}
                  repoUrl={project.repoUrl}
                />
              </div>
              <a
                href={project.repoUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="mt-6 inline-flex items-center gap-2 text-sm text-[#52a8ff] hover:text-[#79bbff]"
              >
                Open on GitHub
                <ExternalLink className="h-3.5 w-3.5" />
              </a>
            </div>
          ) : null}

          {tab === "settings" ? (
            <SettingsPanel
              projectId={project._id}
              initialSettings={initialSettings}
              onRedeployRequest={() => void startDeployment()}
            />
          ) : null}
        </div>
      </main>
    </div>
  );
}

function CollapsibleRow({
  title,
  open,
  onToggle,
  right,
  children,
  static: isStatic = false,
}: {
  title: string;
  open: boolean;
  onToggle: () => void;
  right?: ReactNode;
  children?: ReactNode;
  static?: boolean;
}) {
  return (
    <div className="overflow-hidden rounded-xl border border-[#2a2a2a] bg-[#0a0a0a]">
      <button
        type="button"
        onClick={isStatic ? undefined : onToggle}
        className={cn(
          "flex w-full items-center justify-between gap-3 px-4 py-3.5 text-left",
          !isStatic && "hover:bg-white/[0.02]",
        )}
      >
        <div className="flex items-center gap-2">
          {!isStatic ? (
            <ChevronDown
              className={cn(
                "h-4 w-4 text-[#666] transition-transform",
                !open && "-rotate-90",
              )}
            />
          ) : (
            <span className="w-4" />
          )}
          <span className="text-sm font-medium text-white">{title}</span>
        </div>
        <div className="flex items-center gap-2">{right}</div>
      </button>
      {open && children ? (
        <div className="border-t border-[#1f1f1f]">{children}</div>
      ) : null}
    </div>
  );
}

function FeatureCard({
  title,
  description,
  onClick,
  badge,
}: {
  title: string;
  description: string;
  onClick?: () => void;
  badge?: string;
}) {
  const className =
    "rounded-xl border border-[#2a2a2a] bg-[#0a0a0a] p-4 text-left transition-colors hover:border-[#3a3a3a] hover:bg-[#0d0d0d]";

  const content = (
    <>
      <div className="flex items-start justify-between gap-2">
        <p className="text-sm font-medium text-white">{title}</p>
        {badge ? (
          <span className="shrink-0 rounded-full border border-[#2a2a2a] px-1.5 py-0.5 text-[10px] text-[#888]">
            {badge}
          </span>
        ) : null}
      </div>
      <p className="mt-1 text-xs leading-relaxed text-[#888]">{description}</p>
    </>
  );

  if (onClick) {
    return (
      <button type="button" onClick={onClick} className={className}>
        {content}
      </button>
    );
  }

  return <div className={className}>{content}</div>;
}

function SummaryItem({ label, value }: { label: string; value: string }) {
  return (
    <div>
      <p className="text-[11px] uppercase tracking-wide text-[#666]">{label}</p>
      <p className="mt-1 truncate font-mono text-xs text-[#ccc]">{value}</p>
    </div>
  );
}

function formatAgo(iso?: string) {
  if (!iso) return null;
  const diff = Date.now() - new Date(iso).getTime();
  const mins = Math.floor(diff / 60000);
  if (mins < 1) return "just now";
  if (mins < 60) return `${mins}m ago`;
  const hours = Math.floor(mins / 60);
  if (hours < 24) return `${hours}h ago`;
  const days = Math.floor(hours / 24);
  return `${days}d ago`;
}

function formatDurationLabel(start?: string, end?: string) {
  if (!start) return null;
  const s = new Date(start).getTime();
  const e = end ? new Date(end).getTime() : Date.now();
  if (!Number.isFinite(s) || !Number.isFinite(e) || e < s) return null;
  const sec = Math.round((e - s) / 1000);
  if (sec < 60) return `${sec}s`;
  return `${Math.floor(sec / 60)}m ${sec % 60}s`;
}
