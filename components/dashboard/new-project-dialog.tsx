"use client";

import { useClerk, useUser } from "@clerk/nextjs";
import {
  ArrowLeft,
  ChevronDown,
  ChevronRight,
  Eye,
  EyeOff,
  GitBranch,
  Loader2,
  Minus,
  Plus,
  RefreshCw,
  Search,
  Settings,
} from "lucide-react";
import { useCallback, useEffect, useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import { GitHubIcon } from "@/components/icons/github-icon";
import { Button } from "@/components/ui/button";
import { clerkAuthAppearance, githubOAuthScopes } from "@/lib/clerk-appearance";
import type { GitHubRepo } from "@/lib/github/server";
import {
  FRAMEWORK_PRESETS,
  type FrameworkPreset,
} from "@/lib/projects/framework-presets";
import { parseEnvText } from "@/lib/projects/parse-env";
import { cn } from "@/lib/utils";

type NewProjectDialogProps = {
  open: boolean;
  onClose: () => void;
  githubConnected: boolean;
};

type ReposResponse =
  | { connected: true; repos: GitHubRepo[] }
  | { connected: false; message?: string }
  | { connected: true; error?: string; hint?: string };

type EnvRow = {
  id: string;
  key: string;
  value: string;
  hidden: boolean;
};

function toProjectName(repoName: string) {
  return repoName
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-|-$/g, "");
}

function newEnvRow(): EnvRow {
  return {
    id: `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
    key: "",
    value: "",
    hidden: true,
  };
}

function envRowsFromPaste(text: string): EnvRow[] {
  return parseEnvText(text).map((item, index) => ({
    id: `${Date.now()}-${Math.random().toString(36).slice(2, 8)}-${index}`,
    key: item.key,
    value: item.value,
    hidden: true,
  }));
}

export function NewProjectDialog({
  open,
  onClose,
  githubConnected: initialConnected,
}: NewProjectDialogProps) {
  const router = useRouter();
  const { openUserProfile } = useClerk();
  const { user } = useUser();
  const [step, setStep] = useState<"repos" | "configure">("repos");
  const [query, setQuery] = useState("");
  const [loading, setLoading] = useState(false);
  const [deploying, setDeploying] = useState(false);
  const [repos, setRepos] = useState<GitHubRepo[]>([]);
  const [connected, setConnected] = useState(initialConnected);
  const [error, setError] = useState<string | null>(null);
  const [selectedRepo, setSelectedRepo] = useState<GitHubRepo | null>(null);

  const [projectName, setProjectName] = useState("");
  const [rootDirectory, setRootDirectory] = useState("./");
  const [frameworkPreset, setFrameworkPreset] =
    useState<FrameworkPreset>("Auto");
  const [presetOpen, setPresetOpen] = useState(false);
  const [buildOpen, setBuildOpen] = useState(false);
  const [envOpen, setEnvOpen] = useState(true);
  const [buildCommand, setBuildCommand] = useState("");
  const [installCommand, setInstallCommand] = useState("");
  const [outputDirectory, setOutputDirectory] = useState("");
  const [overrideBuild, setOverrideBuild] = useState(false);
  const [overrideInstall, setOverrideInstall] = useState(false);
  const [overrideOutput, setOverrideOutput] = useState(false);
  const [envRows, setEnvRows] = useState<EnvRow[]>([newEnvRow()]);
  const [envPaste, setEnvPaste] = useState("");
  const [showEnvPaste, setShowEnvPaste] = useState(false);

  const resetConfigure = () => {
    setSelectedRepo(null);
    setProjectName("");
    setRootDirectory("./");
    setFrameworkPreset("Auto");
    setPresetOpen(false);
    setBuildOpen(false);
    setEnvOpen(true);
    setBuildCommand("");
    setInstallCommand("");
    setOutputDirectory("");
    setOverrideBuild(false);
    setOverrideInstall(false);
    setOverrideOutput(false);
    setEnvRows([newEnvRow()]);
    setEnvPaste("");
    setShowEnvPaste(false);
  };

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
      setStep("repos");
      resetConfigure();
      void fetchRepos();
    } else {
      setQuery("");
      setError(null);
      setStep("repos");
      resetConfigure();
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

  const selectRepo = (repo: GitHubRepo) => {
    setSelectedRepo(repo);
    setProjectName(toProjectName(repo.name));
    setRootDirectory("./");
    setFrameworkPreset("Auto");
    setEnvRows([newEnvRow()]);
    setEnvPaste("");
    setShowEnvPaste(false);
    setError(null);
    setStep("configure");
  };

  const updateEnvRow = (id: string, patch: Partial<EnvRow>) => {
    setEnvRows((rows) =>
      rows.map((row) => (row.id === id ? { ...row, ...patch } : row)),
    );
  };

  const removeEnvRow = (id: string) => {
    setEnvRows((rows) => {
      const next = rows.filter((row) => row.id !== id);
      return next.length > 0 ? next : [newEnvRow()];
    });
  };

  const handleDeploy = async () => {
    if (!selectedRepo) return;

    setDeploying(true);
    setError(null);

    try {
      const envVars = envRows
        .map((row) => ({
          key: row.key.trim(),
          value: row.value,
        }))
        .filter((row) => row.key.length > 0);

      const response = await fetch("/api/projects", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          name: projectName.trim() || selectedRepo.name,
          githubRepoId: selectedRepo.id,
          repoFullName: selectedRepo.full_name,
          repoUrl: selectedRepo.html_url,
          defaultBranch: selectedRepo.default_branch,
          rootDirectory,
          frameworkPreset,
          buildCommand: overrideBuild ? buildCommand : "",
          installCommand: overrideInstall ? installCommand : "",
          outputDirectory: overrideOutput ? outputDirectory : "",
          envVars,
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
      setDeploying(false);
    }
  };

  if (!open) return null;

  return (
    <div className="fixed inset-0 z-50 flex items-start justify-center overflow-y-auto bg-black/75 px-4 py-10 backdrop-blur-sm">
      <div className="w-full max-w-[560px] overflow-hidden rounded-xl border border-[#2a2a2a] bg-[#0a0a0a] shadow-2xl shadow-black/60">
        {step === "repos" ? (
          <>
            <div className="border-b border-[#1f1f1f] p-4">
              <div className="flex items-center gap-3 rounded-lg border border-[#2a2a2a] bg-black px-3 py-2.5">
                <button
                  type="button"
                  onClick={onClose}
                  className="text-[#888] hover:text-white"
                  aria-label="Close"
                >
                  <ArrowLeft className="h-4 w-4" />
                </button>
                <Search className="h-4 w-4 text-[#666]" />
                <input
                  value={query}
                  onChange={(event) => setQuery(event.target.value)}
                  placeholder="Search GitHub repositories…"
                  className="flex-1 bg-transparent text-sm text-white outline-none placeholder:text-[#555]"
                  autoFocus
                />
              </div>
            </div>

            <div className="max-h-[480px] overflow-y-auto">
              {!connected ? (
                <div className="space-y-4 p-6 text-center">
                  <GitHubIcon className="mx-auto h-10 w-10 text-[#888]" />
                  <div>
                    <p className="text-lg font-medium text-white">
                      Connect GitHub
                    </p>
                    <p className="mt-2 text-sm text-[#888]">
                      Link your GitHub account to browse repositories and deploy
                      them on Runway.
                    </p>
                  </div>
                  <Button
                    onClick={() =>
                      openUserProfile({
                        appearance: clerkAuthAppearance,
                        additionalOAuthScopes: {
                          github: [...githubOAuthScopes],
                        },
                      })
                    }
                    className="gap-2"
                  >
                    <GitHubIcon className="h-4 w-4" />
                    Connect GitHub
                  </Button>
                </div>
              ) : (
                <>
                  <div className="flex items-center justify-between border-b border-[#1f1f1f] px-4 py-3 text-sm">
                    <button
                      type="button"
                      className="flex items-center gap-2 text-[#888] hover:text-white"
                    >
                      <Settings className="h-4 w-4" />
                      Configure GitHub App
                    </button>
                    <button
                      type="button"
                      onClick={() => void fetchRepos()}
                      className="flex items-center gap-2 rounded-md border border-[#2a2a2a] px-3 py-1.5 text-[#ccc] hover:bg-white/[0.04]"
                    >
                      <RefreshCw
                        className={`h-3.5 w-3.5 ${loading ? "animate-spin" : ""}`}
                      />
                      Refresh
                    </button>
                  </div>

                  {loading ? (
                    <div className="flex items-center justify-center gap-2 py-16 text-sm text-[#888]">
                      <Loader2 className="h-4 w-4 animate-spin" />
                      Loading repositories...
                    </div>
                  ) : filteredRepos.length === 0 ? (
                    <div className="px-6 py-12 text-center text-sm text-[#666]">
                      {query
                        ? "No repositories match your search."
                        : "No repositories found."}
                    </div>
                  ) : (
                    <ul className="divide-y divide-[#1f1f1f]">
                      {filteredRepos.map((repo) => (
                        <li key={repo.id}>
                          <button
                            type="button"
                            onClick={() => selectRepo(repo)}
                            className="flex w-full items-center gap-3 px-4 py-3 text-left transition-colors hover:bg-white/[0.03]"
                          >
                            <GitHubIcon className="h-4 w-4 shrink-0 text-[#888]" />
                            <div className="min-w-0 flex-1">
                              <p className="truncate text-sm font-medium text-white">
                                {repo.full_name}
                              </p>
                              {repo.description ? (
                                <p className="truncate text-xs text-[#666]">
                                  {repo.description}
                                </p>
                              ) : null}
                            </div>
                            <ChevronRight className="h-4 w-4 text-[#555]" />
                          </button>
                        </li>
                      ))}
                    </ul>
                  )}
                </>
              )}

              {error ? (
                <div className="border-t border-[#1f1f1f] px-4 py-3 text-sm text-amber-300">
                  {error}
                </div>
              ) : null}
            </div>
          </>
        ) : (
          <div className="max-h-[85vh] overflow-y-auto p-5">
            <div className="flex items-center gap-3">
              <button
                type="button"
                onClick={() => {
                  setStep("repos");
                  setSelectedRepo(null);
                  setError(null);
                }}
                className="text-[#888] hover:text-white"
                aria-label="Back"
              >
                <ArrowLeft className="h-4 w-4" />
              </button>
              <h2 className="text-lg font-semibold text-white">New Project</h2>
            </div>

            {/* Import source */}
            <div className="mt-5 rounded-xl border border-[#2a2a2a] bg-black px-4 py-3">
              <p className="text-xs text-[#888]">Importing from GitHub</p>
              <div className="mt-2 flex flex-wrap items-center gap-2 text-sm text-[#ddd]">
                <GitHubIcon className="h-4 w-4 text-[#888]" />
                <span className="font-medium">{selectedRepo?.full_name}</span>
                <span className="text-[#555]">·</span>
                <GitBranch className="h-3.5 w-3.5 text-[#666]" />
                <span className="text-[#a1a1a1]">
                  {selectedRepo?.default_branch}
                </span>
              </div>
            </div>

            <p className="mt-5 text-sm text-[#888]">
              Choose where you want to create the project and give it a name.
            </p>

            <div className="mt-3 grid gap-3 sm:grid-cols-[1fr_auto_1fr] sm:items-end">
              <div>
                <label className="text-xs text-[#888]">Team</label>
                <div className="mt-1.5 flex h-10 items-center gap-2 rounded-lg border border-[#2a2a2a] bg-black px-3 text-sm text-white">
                  <span className="flex h-5 w-5 items-center justify-center rounded-full bg-[#333] text-[10px]">
                    {(user?.firstName?.[0] || "R").toUpperCase()}
                  </span>
                  <span className="truncate">
                    {user?.firstName
                      ? `${user.firstName}'s projects`
                      : "Runway"}
                  </span>
                  <span className="rounded-full border border-[#2a2a2a] px-1.5 py-0.5 text-[10px] text-[#888]">
                    Hobby
                  </span>
                </div>
              </div>
              <div className="hidden pb-2 text-[#555] sm:block">/</div>
              <div>
                <label className="text-xs text-[#888]">Project Name</label>
                <input
                  value={projectName}
                  onChange={(e) => setProjectName(e.target.value)}
                  className="mt-1.5 h-10 w-full rounded-lg border border-[#2a2a2a] bg-black px-3 text-sm text-white outline-none focus:border-[#444]"
                />
              </div>
            </div>

            {/* Framework preset */}
            <div className="relative mt-5">
              <label className="text-xs text-[#888]">Application Preset</label>
              <button
                type="button"
                onClick={() => setPresetOpen((v) => !v)}
                className="mt-1.5 flex h-10 w-full items-center justify-between rounded-lg border border-[#2a2a2a] bg-black px-3 text-sm text-white"
              >
                <span>{frameworkPreset}</span>
                <ChevronDown
                  className={cn(
                    "h-4 w-4 text-[#666] transition-transform",
                    presetOpen && "rotate-180",
                  )}
                />
              </button>
              {presetOpen ? (
                <div className="absolute z-20 mt-1 max-h-56 w-full overflow-y-auto rounded-lg border border-[#2a2a2a] bg-[#111] shadow-xl">
                  {FRAMEWORK_PRESETS.map((preset) => (
                    <button
                      key={preset}
                      type="button"
                      onClick={() => {
                        setFrameworkPreset(preset);
                        setPresetOpen(false);
                      }}
                      className={cn(
                        "flex w-full px-3 py-2 text-left text-sm hover:bg-white/[0.05]",
                        frameworkPreset === preset
                          ? "bg-white/[0.06] text-white"
                          : "text-[#ccc]",
                      )}
                    >
                      {preset}
                    </button>
                  ))}
                </div>
              ) : null}
            </div>

            {/* Root directory */}
            <div className="mt-5">
              <label className="text-xs text-[#888]">Root Directory</label>
              <input
                value={rootDirectory}
                onChange={(e) => setRootDirectory(e.target.value)}
                placeholder="apps/web"
                className="mt-1.5 h-10 w-full rounded-lg border border-[#2a2a2a] bg-black px-3 text-sm text-white outline-none focus:border-[#444]"
              />
              <p className="mt-1.5 text-[11px] text-[#555]">
                Path inside the repo to build from (e.g. <code>apps/web</code>).
                For turbo/pnpm monorepos this selects the package filter.
              </p>
            </div>

            {/* Build settings */}
            <div className="mt-5 overflow-hidden rounded-xl border border-[#2a2a2a]">
              <button
                type="button"
                onClick={() => setBuildOpen((v) => !v)}
                className="flex w-full items-center justify-between px-4 py-3 text-left hover:bg-white/[0.02]"
              >
                <span className="text-sm text-white">
                  Build and Output Settings
                </span>
                <ChevronRight
                  className={cn(
                    "h-4 w-4 text-[#666] transition-transform",
                    buildOpen && "rotate-90",
                  )}
                />
              </button>
              {buildOpen ? (
                <div className="space-y-4 border-t border-[#1f1f1f] px-4 py-4">
                  <OverrideField
                    label="Build Command"
                    enabled={overrideBuild}
                    onToggle={() => setOverrideBuild((v) => !v)}
                    value={buildCommand}
                    onChange={setBuildCommand}
                    placeholder="npm run build"
                  />
                  <OverrideField
                    label="Output Directory"
                    enabled={overrideOutput}
                    onToggle={() => setOverrideOutput((v) => !v)}
                    value={outputDirectory}
                    onChange={setOutputDirectory}
                    placeholder="dist / .next"
                  />
                  <OverrideField
                    label="Install Command"
                    enabled={overrideInstall}
                    onToggle={() => setOverrideInstall((v) => !v)}
                    value={installCommand}
                    onChange={setInstallCommand}
                    placeholder="npm install / pnpm install"
                  />
                </div>
              ) : null}
            </div>

            {/* Environment variables */}
            <div className="mt-3 overflow-hidden rounded-xl border border-[#2a2a2a]">
              <button
                type="button"
                onClick={() => setEnvOpen((v) => !v)}
                className="flex w-full items-center justify-between px-4 py-3 text-left hover:bg-white/[0.02]"
              >
                <span className="text-sm text-white">Environment Variables</span>
                <ChevronRight
                  className={cn(
                    "h-4 w-4 text-[#666] transition-transform",
                    envOpen && "rotate-90",
                  )}
                />
              </button>
              {envOpen ? (
                <div className="space-y-4 border-t border-[#1f1f1f] px-4 py-4">
                  {envRows.map((row) => (
                    <div
                      key={row.id}
                      className="grid gap-3 sm:grid-cols-[1fr_1fr_auto]"
                    >
                      <div>
                        <label className="text-xs text-[#888]">Key</label>
                        <input
                          value={row.key}
                          onChange={(e) =>
                            updateEnvRow(row.id, { key: e.target.value })
                          }
                          placeholder="EXAMPLE_NAME"
                          className="mt-1.5 h-10 w-full rounded-lg border border-[#2a2a2a] bg-black px-3 text-sm text-white outline-none focus:border-[#444]"
                        />
                      </div>
                      <div>
                        <label className="text-xs text-[#888]">Value</label>
                        <div className="relative mt-1.5">
                          <input
                            type={row.hidden ? "password" : "text"}
                            value={row.value}
                            onChange={(e) =>
                              updateEnvRow(row.id, { value: e.target.value })
                            }
                            placeholder="Value"
                            className="h-10 w-full rounded-lg border border-[#2a2a2a] bg-black px-3 pr-10 text-sm text-white outline-none focus:border-[#444]"
                          />
                          <button
                            type="button"
                            className="absolute right-2 top-1/2 -translate-y-1/2 text-[#666] hover:text-[#ccc]"
                            onClick={() =>
                              updateEnvRow(row.id, { hidden: !row.hidden })
                            }
                          >
                            {row.hidden ? (
                              <Eye className="h-4 w-4" />
                            ) : (
                              <EyeOff className="h-4 w-4" />
                            )}
                          </button>
                        </div>
                      </div>
                      <div className="flex items-end">
                        <button
                          type="button"
                          onClick={() => removeEnvRow(row.id)}
                          className="inline-flex h-10 w-10 items-center justify-center rounded-full border border-[#2a2a2a] text-[#888] hover:text-white"
                          aria-label="Remove env"
                        >
                          <Minus className="h-4 w-4" />
                        </button>
                      </div>
                    </div>
                  ))}

                  <div className="space-y-3">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <button
                        type="button"
                        onClick={() => setShowEnvPaste((v) => !v)}
                        className="rounded-md border border-[#2a2a2a] px-3 py-1.5 text-xs text-[#ccc] hover:bg-white/[0.04]"
                      >
                        {showEnvPaste ? "Hide paste" : "Import / Paste .env"}
                      </button>
                      <button
                        type="button"
                        onClick={() =>
                          setEnvRows((rows) => [...rows, newEnvRow()])
                        }
                        className="inline-flex items-center gap-1 rounded-md border border-[#2a2a2a] px-3 py-1.5 text-xs text-[#ccc] hover:bg-white/[0.04]"
                      >
                        <Plus className="h-3.5 w-3.5" />
                        Add More
                      </button>
                    </div>

                    {showEnvPaste ? (
                      <div className="space-y-2 rounded-lg border border-[#2a2a2a] bg-black p-3">
                        <p className="text-[11px] text-[#888]">
                          Paste your .env here — each{" "}
                          <code className="text-[#aaa]">KEY=value</code> line
                          becomes its own key/value field.
                        </p>
                        <textarea
                          value={envPaste}
                          onChange={(e) => setEnvPaste(e.target.value)}
                          onPaste={(e) => {
                            // After paste settles, auto-parse into fields
                            const pasted = e.clipboardData.getData("text");
                            if (!pasted.includes("=")) return;
                            // Let the paste apply, then parse on next tick
                            window.setTimeout(() => {
                              const text = pasted || envPaste;
                              const parsed = envRowsFromPaste(text);
                              if (parsed.length === 0) return;
                              setEnvRows(parsed);
                              setEnvPaste("");
                              setShowEnvPaste(false);
                            }, 0);
                          }}
                          placeholder={`NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY=pk_test_...\nCLERK_SECRET_KEY=sk_test_...\nNEXT_PUBLIC_API_URL=http://localhost:4000`}
                          rows={5}
                          className="w-full resize-y rounded-md border border-[#2a2a2a] bg-[#0a0a0a] px-3 py-2 font-mono text-xs text-white outline-none placeholder:text-[#555] focus:border-[#444]"
                        />
                        <div className="flex justify-end gap-2">
                          <button
                            type="button"
                            onClick={() => {
                              setEnvPaste("");
                              setShowEnvPaste(false);
                            }}
                            className="rounded-md px-3 py-1.5 text-xs text-[#888] hover:text-white"
                          >
                            Cancel
                          </button>
                          <Button
                            type="button"
                            size="sm"
                            className="h-8"
                            disabled={!envPaste.trim()}
                            onClick={() => {
                              const parsed = envRowsFromPaste(envPaste);
                              if (parsed.length === 0) {
                                setError(
                                  "No valid KEY=value lines found in pasted env",
                                );
                                return;
                              }
                              setEnvRows(parsed);
                              setEnvPaste("");
                              setShowEnvPaste(false);
                              setError(null);
                            }}
                          >
                            Map to {parseEnvText(envPaste).length || 0} fields
                          </Button>
                        </div>
                      </div>
                    ) : null}
                  </div>
                </div>
              ) : null}
            </div>

            {error ? (
              <div className="mt-4 rounded-lg border border-red-500/30 bg-red-500/10 px-3 py-2 text-sm text-red-300">
                {error}
              </div>
            ) : null}

            <Button
              type="button"
              onClick={() => void handleDeploy()}
              disabled={deploying || !projectName.trim()}
              className="mt-5 h-11 w-full text-sm font-medium"
            >
              {deploying ? (
                <>
                  <Loader2 className="h-4 w-4 animate-spin" />
                  Deploying…
                </>
              ) : (
                "Deploy"
              )}
            </Button>
          </div>
        )}
      </div>
    </div>
  );
}

function OverrideField({
  label,
  enabled,
  onToggle,
  value,
  onChange,
  placeholder,
}: {
  label: string;
  enabled: boolean;
  onToggle: () => void;
  value: string;
  onChange: (value: string) => void;
  placeholder: string;
}) {
  return (
    <div>
      <div className="flex items-center justify-between gap-2">
        <label className="text-xs text-[#888]">{label}</label>
        <button
          type="button"
          onClick={onToggle}
          className={cn(
            "relative h-5 w-9 rounded-full transition-colors",
            enabled ? "bg-white" : "bg-[#333]",
          )}
          aria-label={`Override ${label}`}
        >
          <span
            className={cn(
              "absolute top-0.5 h-4 w-4 rounded-full transition-all",
              enabled ? "left-4 bg-black" : "left-0.5 bg-[#888]",
            )}
          />
        </button>
      </div>
      <input
        value={value}
        onChange={(e) => onChange(e.target.value)}
        disabled={!enabled}
        placeholder={placeholder}
        className={cn(
          "mt-1.5 h-10 w-full rounded-lg border border-[#2a2a2a] bg-black px-3 text-sm outline-none",
          enabled ? "text-white focus:border-[#444]" : "text-[#555]",
        )}
      />
    </div>
  );
}
