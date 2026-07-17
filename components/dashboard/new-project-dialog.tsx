"use client";

import { useClerk } from "@clerk/nextjs";
import {
  ArrowLeft,
  ChevronRight,
  Loader2,
  RefreshCw,
  Search,
  Settings,
} from "lucide-react";
import { useCallback, useEffect, useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import { GitHubIcon } from "@/components/icons/github-icon";
import { Button } from "@/components/ui/button";
import type { GitHubRepo } from "@/lib/github/server";

type NewProjectDialogProps = {
  open: boolean;
  onClose: () => void;
  githubConnected: boolean;
};

type ReposResponse =
  | { connected: true; repos: GitHubRepo[] }
  | { connected: false; message?: string }
  | { connected: true; error?: string; hint?: string };

export function NewProjectDialog({
  open,
  onClose,
  githubConnected: initialConnected,
}: NewProjectDialogProps) {
  const router = useRouter();
  const { openUserProfile } = useClerk();
  const [query, setQuery] = useState("");
  const [loading, setLoading] = useState(false);
  const [creating, setCreating] = useState<number | null>(null);
  const [repos, setRepos] = useState<GitHubRepo[]>([]);
  const [connected, setConnected] = useState(initialConnected);
  const [error, setError] = useState<string | null>(null);

  const fetchRepos = useCallback(async () => {
    setLoading(true);
    setError(null);

    try {
      const response = await fetch("/api/github/repos");
      const data = (await response.json()) as ReposResponse;

      if (!response.ok || !("connected" in data) || !data.connected) {
        setConnected(false);
        setRepos([]);
        setError(
          "message" in data && data.message
            ? data.message
            : "Connect GitHub to list repositories.",
        );
        return;
      }

      if ("error" in data && data.error) {
        setConnected(true);
        setRepos([]);
        setError(data.hint ?? data.error);
        return;
      }

      if ("repos" in data) {
        setConnected(true);
        setRepos(data.repos ?? []);
      }
    } catch {
      setError("Failed to load repositories.");
      setConnected(false);
      setRepos([]);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    if (open) {
      void fetchRepos();
    } else {
      setQuery("");
      setError(null);
    }
  }, [open, fetchRepos]);

  const filteredRepos = useMemo(() => {
    const term = query.trim().toLowerCase();
    if (!term) return repos;
    return repos.filter(
      (repo) =>
        repo.full_name.toLowerCase().includes(term) ||
        repo.description?.toLowerCase().includes(term),
    );
  }, [query, repos]);

  const handleCreateProject = async (repo: GitHubRepo) => {
    setCreating(repo.id);
    setError(null);

    try {
      const response = await fetch("/api/projects", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          name: repo.name,
          githubRepoId: repo.id,
          repoFullName: repo.full_name,
          repoUrl: repo.html_url,
          defaultBranch: repo.default_branch,
        }),
      });

      const data = await response.json();

      if (!response.ok) {
        throw new Error(data.error ?? "Failed to create project");
      }

      const project = data.project;

      if (!project?._id || !project?.slug) {
        throw new Error("Project created but response was invalid");
      }

      const deployResponse = await fetch(`/api/projects/${project._id}/deploy`, {
        method: "POST",
      });

      const deployData = await deployResponse.json();

      if (!deployResponse.ok) {
        throw new Error(deployData.error ?? "Failed to start deployment");
      }

      onClose();
      router.push(
        `/dashboard/projects/${project.slug}?deploy=${deployData.deploymentId}`,
      );
    } catch (createError) {
      setError(
        createError instanceof Error
          ? createError.message
          : "Failed to create project",
      );
    } finally {
      setCreating(null);
    }
  };

  if (!open) return null;

  return (
    <div className="fixed inset-0 z-50 flex items-start justify-center bg-black/70 px-4 py-16 backdrop-blur-sm">
      <div className="w-full max-w-xl overflow-hidden rounded-xl border border-violet-500/30 bg-[#13151a] shadow-2xl shadow-black/50">
        <div className="border-b border-white/10 p-4">
          <div className="flex items-center gap-3 rounded-lg border border-violet-500/40 bg-[#1a1d24] px-3 py-2.5">
            <button
              type="button"
              onClick={onClose}
              className="text-zinc-400 hover:text-white"
              aria-label="Close"
            >
              <ArrowLeft className="h-4 w-4" />
            </button>
            <Search className="h-4 w-4 text-zinc-500" />
            <input
              value={query}
              onChange={(event) => setQuery(event.target.value)}
              placeholder="What would you like to create?"
              className="flex-1 bg-transparent text-sm text-white outline-none placeholder:text-zinc-500"
              autoFocus
            />
          </div>
        </div>

        <div className="max-h-[420px] overflow-y-auto">
          {!connected ? (
            <div className="space-y-4 p-6 text-center">
              <GitHubIcon className="mx-auto h-10 w-10 text-zinc-400" />
              <div>
                <p className="text-lg font-medium text-white">
                  Connect GitHub
                </p>
                <p className="mt-2 text-sm text-zinc-400">
                  Link your GitHub account to browse repositories and deploy
                  them on Runway.
                </p>
              </div>
              <Button
                onClick={() => openUserProfile()}
                className="gap-2"
              >
                <GitHubIcon className="h-4 w-4" />
                Connect GitHub
              </Button>
            </div>
          ) : (
            <>
              <div className="flex items-center justify-between border-b border-white/5 px-4 py-3 text-sm">
                <button className="flex items-center gap-2 text-zinc-400 hover:text-white">
                  <Settings className="h-4 w-4" />
                  Configure GitHub App
                </button>
                <button
                  type="button"
                  onClick={() => void fetchRepos()}
                  className="flex items-center gap-2 rounded-md border border-white/10 px-3 py-1.5 text-zinc-300 hover:bg-white/5"
                >
                  <RefreshCw className={`h-3.5 w-3.5 ${loading ? "animate-spin" : ""}`} />
                  Refresh
                </button>
              </div>

              {loading ? (
                <div className="flex items-center justify-center gap-2 py-16 text-sm text-zinc-400">
                  <Loader2 className="h-4 w-4 animate-spin" />
                  Loading repositories...
                </div>
              ) : filteredRepos.length === 0 ? (
                <div className="px-6 py-12 text-center text-sm text-zinc-500">
                  {query ? "No repositories match your search." : "No repositories found."}
                </div>
              ) : (
                <ul className="divide-y divide-white/5">
                  {filteredRepos.map((repo) => (
                    <li key={repo.id}>
                      <button
                        type="button"
                        disabled={creating === repo.id}
                        onClick={() => void handleCreateProject(repo)}
                        className="flex w-full items-center gap-3 px-4 py-3 text-left transition-colors hover:bg-white/5 disabled:opacity-60"
                      >
                        <GitHubIcon className="h-4 w-4 shrink-0 text-zinc-400" />
                        <div className="min-w-0 flex-1">
                          <p className="truncate text-sm font-medium text-white">
                            {repo.full_name}
                          </p>
                          {repo.description ? (
                            <p className="truncate text-xs text-zinc-500">
                              {repo.description}
                            </p>
                          ) : null}
                        </div>
                        {creating === repo.id ? (
                          <Loader2 className="h-4 w-4 animate-spin text-violet-400" />
                        ) : (
                          <ChevronRight className="h-4 w-4 text-zinc-600" />
                        )}
                      </button>
                    </li>
                  ))}
                </ul>
              )}
            </>
          )}

          {error ? (
            <div className="border-t border-white/5 px-4 py-3 text-sm text-amber-300">
              {error}
            </div>
          ) : null}
        </div>
      </div>
    </div>
  );
}
