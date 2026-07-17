"use client";

import { useEffect, useRef, useState } from "react";
import { ExternalLink, Loader2, Play } from "lucide-react";
import { cn } from "@/lib/utils";
import { Button } from "@/components/ui/button";

export type DeploymentLogEntry = {
  timestamp: string;
  level: "info" | "success" | "warn" | "error";
  message: string;
};

type DeploymentLogViewerProps = {
  deploymentId: string | null;
  onStartDeploy?: () => void;
  onStatusChange?: (
    status: "queued" | "running" | "success" | "failed" | null,
  ) => void;
  onLiveUrlChange?: (liveUrl: string | null) => void;
  deploying?: boolean;
};

type DeploymentResponse = {
  deployment: {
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
  };
};

export function DeploymentLogViewer({
  deploymentId,
  onStartDeploy,
  onStatusChange,
  onLiveUrlChange,
  deploying = false,
}: DeploymentLogViewerProps) {
  const [deployment, setDeployment] = useState<
    DeploymentResponse["deployment"] | null
  >(null);
  const [loading, setLoading] = useState(Boolean(deploymentId));
  const bottomRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!deploymentId) {
      setDeployment(null);
      setLoading(false);
      return;
    }

    let active = true;
    let interval: ReturnType<typeof setInterval> | null = null;
    setLoading(true);

    const stopPolling = () => {
      if (interval) {
        clearInterval(interval);
        interval = null;
      }
    };

    const fetchDeployment = async () => {
      try {
        const response = await fetch(`/api/deployments/${deploymentId}`);
        const data = (await response.json()) as DeploymentResponse;

        if (!response.ok || !active) return;

        setDeployment(data.deployment);
        onStatusChange?.(data.deployment.status);
        onLiveUrlChange?.(data.deployment.liveUrl ?? null);
        setLoading(false);

        // Stop once deploy is finished — no need to keep hitting the API
        if (
          data.deployment.status === "success" ||
          data.deployment.status === "failed"
        ) {
          stopPolling();
        }
      } catch {
        if (active) setLoading(false);
      }
    };

    void fetchDeployment();
    interval = setInterval(() => {
      void fetchDeployment();
    }, 1500);

    return () => {
      active = false;
      stopPolling();
    };
  }, [deploymentId, onStatusChange, onLiveUrlChange]);

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [deployment?.logs.length]);

  if (!deploymentId) {
    return (
      <div className="rounded-xl border border-dashed border-white/10 bg-[#13151a] p-8 text-center">
        <p className="text-sm text-zinc-400">
          No deployment has been started for this project yet.
        </p>
        <p className="mt-2 text-xs text-zinc-500">
          Click deploy to analyze your repo, detect Dockerfile or buildpacks,
          and provision on Utho Cloud.
        </p>
        {onStartDeploy ? (
          <Button
            onClick={onStartDeploy}
            disabled={deploying}
            className="mt-6 gap-2"
          >
            {deploying ? (
              <Loader2 className="h-4 w-4 animate-spin" />
            ) : (
              <Play className="h-4 w-4" />
            )}
            Start deployment
          </Button>
        ) : null}
      </div>
    );
  }

  if (loading && !deployment) {
    return (
      <div className="flex items-center gap-2 rounded-xl border border-white/10 bg-[#13151a] p-6 text-sm text-zinc-400">
        <Loader2 className="h-4 w-4 animate-spin" />
        Loading deployment logs...
      </div>
    );
  }

  const isActive =
    deployment?.status === "running" || deployment?.status === "queued";

  return (
    <div className="overflow-hidden rounded-xl border border-white/10 bg-[#13151a]">
      {deployment?.liveUrl ? (
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-emerald-500/20 bg-emerald-500/10 px-4 py-3">
          <div>
            <p className="text-xs font-medium uppercase tracking-wide text-emerald-300">
              Server URL
            </p>
            <p className="mt-1 text-sm text-zinc-300">
              Container deployed on shared Utho runtime host.
              {deployment.containerPort
                ? ` Port ${deployment.containerPort}.`
                : ""}
            </p>
          </div>
          <a
            href={deployment.liveUrl}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex items-center gap-2 rounded-md bg-emerald-500 px-3 py-2 text-sm font-medium text-black transition-colors hover:bg-emerald-400"
          >
            {deployment.liveUrl.replace(/^https?:\/\//, "")}
            <ExternalLink className="h-4 w-4" />
          </a>
        </div>
      ) : null}

      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-white/10 px-4 py-3">
        <div>
          <h2 className="text-sm font-medium text-white">Deployment logs</h2>
          {deployment ? (
            <p className="mt-1 text-xs text-zinc-500">
              {deployment.detectedFramework
                ? `${deployment.detectedFramework} · `
                : ""}
              {deployment.detectedLanguage ?? "Analyzing..."} ·{" "}
              {deployment.buildStrategy ?? "pending"} ·{" "}
              {deployment.hasDockerfile ? "Dockerfile" : "No Dockerfile"}
              {isActive ? " · live" : ""}
            </p>
          ) : null}
        </div>
        {deployment ? (
          <StatusBadge status={deployment.status} />
        ) : null}
      </div>

      <div className="max-h-[420px] overflow-y-auto font-mono text-xs">
        {(deployment?.logs ?? []).length === 0 ? (
          <div className="px-4 py-8 text-center text-zinc-500">
            Waiting for deployment logs...
          </div>
        ) : (
          (deployment?.logs ?? []).map((log, index) => (
            <div
              key={`${log.timestamp}-${index}`}
              className="border-b border-white/[0.03] px-4 py-2.5"
            >
              <span className="text-orange-400/80">
                {new Date(log.timestamp).toLocaleTimeString()}
              </span>{" "}
              <span
                className={cn(
                  log.level === "success" && "text-emerald-300",
                  log.level === "warn" && "text-amber-300",
                  log.level === "error" && "text-red-300",
                  log.level === "info" && "text-zinc-300",
                )}
              >
                {log.message}
              </span>
            </div>
          ))
        )}
        <div ref={bottomRef} />
      </div>

      {deployment?.uthoCloudId ? (
        <div className="border-t border-white/10 px-4 py-3 text-xs text-zinc-400">
          Utho Cloud ID:{" "}
          <span className="text-violet-300">{deployment.uthoCloudId}</span>
        </div>
      ) : null}

      {deployment?.error ? (
        <div className="border-t border-white/10 px-4 py-3 text-xs text-red-300">
          {deployment.error}
        </div>
      ) : null}
    </div>
  );
}

function StatusBadge({
  status,
}: {
  status: "queued" | "running" | "success" | "failed";
}) {
  const styles = {
    queued: "bg-zinc-500/20 text-zinc-300",
    running: "bg-violet-500/20 text-violet-200",
    success: "bg-emerald-500/20 text-emerald-200",
    failed: "bg-red-500/20 text-red-200",
  } as const;

  return (
    <span
      className={cn(
        "rounded-full px-2.5 py-1 text-xs font-medium capitalize",
        styles[status],
      )}
    >
      {status}
      {status === "running" ? (
        <Loader2 className="ml-1 inline h-3 w-3 animate-spin" />
      ) : null}
    </span>
  );
}
