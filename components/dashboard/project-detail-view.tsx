"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { ArrowLeft, ExternalLink, Loader2, Play, RefreshCw, Rocket } from "lucide-react";
import { useState } from "react";
import { DashboardSidebar } from "@/components/dashboard/dashboard-sidebar";
import { DeploymentLogViewer } from "@/components/dashboard/deployment-log-viewer";
import { Button } from "@/components/ui/button";

type ProjectDetailProps = {
  project: {
    _id: string;
    name: string;
    slug: string;
    repoFullName: string;
    repoUrl: string;
    defaultBranch: string;
  };
  initialDeploymentId: string | null;
  latestDeploymentStatus: "queued" | "running" | "success" | "failed" | null;
  initialLiveUrl?: string | null;
};

export function ProjectDetailView({
  project,
  initialDeploymentId,
  latestDeploymentStatus,
  initialLiveUrl = null,
}: ProjectDetailProps) {
  const router = useRouter();
  const [activeDeploymentId, setActiveDeploymentId] = useState(
    initialDeploymentId,
  );
  const [currentStatus, setCurrentStatus] = useState(
    latestDeploymentStatus,
  );
  const [deploying, setDeploying] = useState(false);
  const [deployError, setDeployError] = useState<string | null>(null);
  const [liveUrl, setLiveUrl] = useState<string | null>(initialLiveUrl);

  const isRunning =
    currentStatus === "running" || currentStatus === "queued";

  const startDeployment = async () => {
    setDeploying(true);
    setDeployError(null);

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

  return (
    <div className="flex min-h-screen bg-[#0b0c10] text-white">
      <DashboardSidebar />

      <main className="flex-1 overflow-y-auto px-8 py-8">
        <Link
          href="/dashboard"
          className="inline-flex items-center gap-2 text-sm text-zinc-500 hover:text-zinc-300"
        >
          <ArrowLeft className="h-4 w-4" />
          Back to projects
        </Link>

        <div className="mt-6 flex flex-wrap items-start justify-between gap-4">
          <div>
            <div className="flex items-center gap-2 text-violet-400">
              <Rocket className="h-4 w-4" />
              <span className="text-sm">Project</span>
            </div>
            <h1 className="mt-2 text-3xl font-semibold">{project.name}</h1>
            <p className="mt-2 text-sm text-zinc-400">
              {project.repoFullName} · branch{" "}
              <span className="text-zinc-300">{project.defaultBranch}</span>
            </p>
            {liveUrl ? (
              <a
                href={liveUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="mt-3 inline-flex items-center gap-2 text-sm text-emerald-400 hover:text-emerald-300"
              >
                {liveUrl.replace(/^https?:\/\//, "")}
                <ExternalLink className="h-3.5 w-3.5" />
              </a>
            ) : null}
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <Button
              onClick={() => void startDeployment()}
              disabled={deploying || isRunning}
              className="gap-2"
            >
              {deploying ? (
                <Loader2 className="h-4 w-4 animate-spin" />
              ) : (
                <Play className="h-4 w-4" />
              )}
              {activeDeploymentId ? "Deploy" : "Deploy now"}
            </Button>

            <Button
              variant="outline"
              onClick={() => void startDeployment()}
              disabled={deploying || isRunning || !activeDeploymentId}
              className="gap-2 border-white/15 bg-transparent text-white hover:bg-white/5"
            >
                {deploying ? (
                  <Loader2 className="h-4 w-4 animate-spin" />
                ) : (
                  <RefreshCw className="h-4 w-4" />
                )}
              Redeploy
            </Button>

            <a
              href={project.repoUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="rounded-md border border-white/10 px-4 py-2 text-sm text-zinc-300 hover:bg-white/5"
            >
              View on GitHub
            </a>
          </div>
        </div>

        {deployError ? (
          <div className="mt-4 rounded-lg border border-red-500/30 bg-red-500/10 px-4 py-3 text-sm text-red-300">
            {deployError}
          </div>
        ) : null}

        <div className="mt-8">
          <DeploymentLogViewer
            deploymentId={activeDeploymentId}
            onStartDeploy={() => void startDeployment()}
            onStatusChange={setCurrentStatus}
            onLiveUrlChange={setLiveUrl}
            deploying={deploying}
          />
        </div>
      </main>
    </div>
  );
}
