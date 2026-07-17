"use client";

import { useEffect, useState, type ReactNode } from "react";
import { useRouter } from "next/navigation";
import {
  Check,
  ChevronDown,
  Copy,
  Eye,
  EyeOff,
  Loader2,
  Plus,
  Trash2,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import {
  FRAMEWORK_PRESETS,
  isFrameworkPreset,
  type FrameworkPreset,
} from "@/lib/projects/framework-presets";
import { parseEnvText } from "@/lib/projects/parse-env";
import { cn } from "@/lib/utils";

export type ProjectSettingsData = {
  name: string;
  slug: string;
  rootDirectory: string;
  frameworkPreset: string;
  buildCommand: string;
  installCommand: string;
  outputDirectory: string;
  /** null = auto-detect from Dockerfile EXPOSE / PORT env */
  appPort: number | null;
  envVars: Array<{ key: string; value: string }>;
  updatedAt?: string | null;
  baseDomain?: string | null;
};

type EnvRow = {
  id: string;
  key: string;
  value: string;
};

type SettingsPanelProps = {
  projectId: string;
  initialSettings: ProjectSettingsData;
  onRedeployRequest: () => void;
};

function newRow(key = "", value = ""): EnvRow {
  return {
    id: `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
    key,
    value,
  };
}

function normalizePreset(value: string): FrameworkPreset {
  return isFrameworkPreset(value) ? value : "Auto";
}

function formatAgo(iso?: string | null) {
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

export function SettingsPanel({
  projectId,
  initialSettings,
  onRedeployRequest,
}: SettingsPanelProps) {
  const router = useRouter();
  const [envOpen, setEnvOpen] = useState(true);
  const [buildOpen, setBuildOpen] = useState(false);
  const [editingEnv, setEditingEnv] = useState(false);
  const [revealing, setRevealing] = useState(false);
  const [saving, setSaving] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState<string | null>(null);
  const [showRedeployPrompt, setShowRedeployPrompt] = useState(false);
  const [envPaste, setEnvPaste] = useState("");
  const [showEnvPaste, setShowEnvPaste] = useState(false);
  const [deleteOpen, setDeleteOpen] = useState(false);
  const [confirmName, setConfirmName] = useState("");
  const [confirmPhrase, setConfirmPhrase] = useState("");
  const [copiedId, setCopiedId] = useState(false);

  const [projectName, setProjectName] = useState(initialSettings.name);
  const [savedName, setSavedName] = useState(initialSettings.name);
  const [rootDirectory, setRootDirectory] = useState(
    initialSettings.rootDirectory,
  );
  const [frameworkPreset, setFrameworkPreset] = useState<FrameworkPreset>(
    normalizePreset(initialSettings.frameworkPreset),
  );
  const [presetOpen, setPresetOpen] = useState(false);
  const [buildCommand, setBuildCommand] = useState(
    initialSettings.buildCommand,
  );
  const [installCommand, setInstallCommand] = useState(
    initialSettings.installCommand,
  );
  const [outputDirectory, setOutputDirectory] = useState(
    initialSettings.outputDirectory,
  );
  const [appPort, setAppPort] = useState(
    initialSettings.appPort != null ? String(initialSettings.appPort) : "",
  );
  const [overrideBuild, setOverrideBuild] = useState(
    Boolean(initialSettings.buildCommand),
  );
  const [overrideInstall, setOverrideInstall] = useState(
    Boolean(initialSettings.installCommand),
  );
  const [overrideOutput, setOverrideOutput] = useState(
    Boolean(initialSettings.outputDirectory),
  );
  const [envRows, setEnvRows] = useState<EnvRow[]>(() =>
    initialSettings.envVars.length > 0
      ? initialSettings.envVars.map((e) => newRow(e.key, e.value))
      : [newRow()],
  );
  const [savedEnvVars, setSavedEnvVars] = useState(initialSettings.envVars);

  useEffect(() => {
    setProjectName(initialSettings.name);
    setSavedName(initialSettings.name);
    setRootDirectory(initialSettings.rootDirectory);
    setFrameworkPreset(normalizePreset(initialSettings.frameworkPreset));
    setBuildCommand(initialSettings.buildCommand);
    setInstallCommand(initialSettings.installCommand);
    setOutputDirectory(initialSettings.outputDirectory);
    setAppPort(
      initialSettings.appPort != null ? String(initialSettings.appPort) : "",
    );
    setOverrideBuild(Boolean(initialSettings.buildCommand));
    setOverrideInstall(Boolean(initialSettings.installCommand));
    setOverrideOutput(Boolean(initialSettings.outputDirectory));
    setSavedEnvVars(initialSettings.envVars);
    if (!editingEnv) {
      setEnvRows(
        initialSettings.envVars.length > 0
          ? initialSettings.envVars.map((e) => newRow(e.key, e.value))
          : [newRow()],
      );
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [projectId]);

  const canDelete =
    confirmName.trim() === savedName &&
    confirmPhrase.trim().toLowerCase() === "delete my project";

  const startEditEnv = async () => {
    setError(null);
    setRevealing(true);
    try {
      const res = await fetch(`/api/projects/${projectId}?revealEnv=1`);
      const data = await res.json();
      if (!res.ok) throw new Error(data.error ?? "Failed to load env vars");
      const vars = (data.project.envVars ?? []) as Array<{
        key: string;
        value: string;
      }>;
      setEnvRows(
        vars.length > 0 ? vars.map((e) => newRow(e.key, e.value)) : [newRow()],
      );
      setEditingEnv(true);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to reveal env vars");
    } finally {
      setRevealing(false);
    }
  };

  const cancelEditEnv = () => {
    setEditingEnv(false);
    setShowEnvPaste(false);
    setEnvPaste("");
    setEnvRows(
      savedEnvVars.length > 0
        ? savedEnvVars.map((e) => newRow(e.key, e.value))
        : [newRow()],
    );
  };

  const applyEnvPaste = (text: string) => {
    const parsed = parseEnvText(text);
    if (parsed.length === 0) {
      setError("No valid KEY=value lines found in pasted env");
      return false;
    }

    const byKey = new Map(
      envRows
        .filter((r) => r.key.trim())
        .map((r) => [r.key.trim(), r] as const),
    );
    for (const item of parsed) {
      const existing = byKey.get(item.key);
      if (existing) {
        byKey.set(item.key, { ...existing, value: item.value });
      } else {
        byKey.set(item.key, newRow(item.key, item.value));
      }
    }

    setEnvRows(Array.from(byKey.values()));
    setEnvPaste("");
    setShowEnvPaste(false);
    setError(null);
    return true;
  };

  const saveName = async () => {
    setSaving(true);
    setError(null);
    setSuccess(null);
    try {
      const res = await fetch(`/api/projects/${projectId}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ name: projectName.trim() }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error ?? "Failed to save name");
      const next = data.project?.name ?? projectName.trim();
      setSavedName(next);
      setProjectName(next);
      setSuccess("Project name saved");
      router.refresh();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to save");
    } finally {
      setSaving(false);
    }
  };

  const saveEnv = async () => {
    setSaving(true);
    setError(null);
    setSuccess(null);
    try {
      const envVars = envRows
        .map((r) => ({ key: r.key.trim(), value: r.value }))
        .filter((r) => r.key);

      if (envVars.length === 0) {
        throw new Error("Add at least one KEY before saving");
      }

      const res = await fetch(`/api/projects/${projectId}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ envVars }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error ?? "Failed to save env vars");

      let stored = (data.project?.envVars ?? []) as Array<{
        key: string;
        value: string;
      }>;

      if (stored.length === 0) {
        const verify = await fetch(`/api/projects/${projectId}`);
        const verified = await verify.json();
        if (!verify.ok) {
          throw new Error(
            verified.error ?? "Saved but failed to reload env vars",
          );
        }
        stored = (verified.project?.envVars ?? []) as Array<{
          key: string;
          value: string;
        }>;
      }

      if (stored.length === 0) {
        throw new Error(
          `Save did not persist (${envVars.length} key(s) sent). Restart the Next.js server and try again.`,
        );
      }

      setSavedEnvVars(stored);
      setEnvRows(stored.map((e) => newRow(e.key, e.value)));
      setEditingEnv(false);
      setShowEnvPaste(false);
      setEnvPaste("");
      setSuccess(
        `Saved ${stored.length} environment variable${stored.length === 1 ? "" : "s"}`,
      );
      if (data.redeployRequired) setShowRedeployPrompt(true);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to save");
    } finally {
      setSaving(false);
    }
  };

  const saveBuild = async () => {
    setSaving(true);
    setError(null);
    setSuccess(null);
    try {
      const trimmedPort = appPort.trim();
      let parsedAppPort: number | null = null;
      if (trimmedPort !== "") {
        const n = Number(trimmedPort);
        if (!Number.isInteger(n) || n < 1 || n > 65535) {
          throw new Error("Application port must be 1–65535 (or leave blank for auto)");
        }
        parsedAppPort = n;
      }

      const res = await fetch(`/api/projects/${projectId}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          rootDirectory,
          frameworkPreset,
          buildCommand: overrideBuild ? buildCommand : "",
          installCommand: overrideInstall ? installCommand : "",
          outputDirectory: overrideOutput ? outputDirectory : "",
          appPort: parsedAppPort,
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error ?? "Failed to save settings");
      setSuccess("Build settings saved");
      setShowRedeployPrompt(true);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to save");
    } finally {
      setSaving(false);
    }
  };

  const deleteProject = async () => {
    if (!canDelete) return;
    setDeleting(true);
    setError(null);
    try {
      const res = await fetch(`/api/projects/${projectId}`, {
        method: "DELETE",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          projectName: confirmName,
          phrase: confirmPhrase,
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error ?? "Failed to delete project");
      router.push("/dashboard");
      router.refresh();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to delete");
      setDeleting(false);
    }
  };

  const updatedAgo = formatAgo(initialSettings.updatedAt);

  return (
    <div className="space-y-4">
      {error ? (
        <div className="rounded-lg border border-red-500/30 bg-red-500/10 px-4 py-3 text-sm text-red-300">
          {error}
        </div>
      ) : null}
      {success ? (
        <div className="rounded-lg border border-emerald-500/30 bg-emerald-500/10 px-4 py-3 text-sm text-emerald-300">
          {success}
        </div>
      ) : null}

      {showRedeployPrompt ? (
        <div className="rounded-xl border border-[#2a2a2a] bg-[#0a0a0a] p-4">
          <p className="text-sm font-medium text-white">Redeploy required</p>
          <p className="mt-1 text-xs text-[#888]">
            Environment or build settings changed. Redeploy to apply them to the
            running container.
          </p>
          <div className="mt-3 flex flex-wrap gap-2">
            <Button
              size="sm"
              className="h-8"
              onClick={() => {
                setShowRedeployPrompt(false);
                onRedeployRequest();
              }}
            >
              Redeploy
            </Button>
            <Button
              size="sm"
              variant="outline"
              className="h-8"
              onClick={() => setShowRedeployPrompt(false)}
            >
              Later
            </Button>
          </div>
        </div>
      ) : null}

      {/* Project Name */}
      <SettingsCard
        title="Project Name"
        description="Used to identify your Project on the Dashboard and in deployment URLs."
        footer={
          <Button
            size="sm"
            className="h-8"
            disabled={saving || !projectName.trim() || projectName === savedName}
            onClick={() => void saveName()}
          >
            {saving ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : "Save"}
          </Button>
        }
      >
        <div className="flex overflow-hidden rounded-lg border border-[#2a2a2a] bg-black">
          <span className="flex items-center border-r border-[#2a2a2a] px-3 text-xs text-[#666]">
            {(initialSettings.baseDomain || "twospoon.xyz").replace(/^www\./, "")}
            /
          </span>
          <input
            value={projectName}
            onChange={(e) => setProjectName(e.target.value)}
            className="h-10 min-w-0 flex-1 bg-transparent px-3 text-sm text-white outline-none"
          />
        </div>
        <p className="mt-2 text-[11px] text-[#555]">
          Slug (URL): <code className="text-[#888]">{initialSettings.slug}</code>
        </p>
      </SettingsCard>

      {/* Project ID */}
      <SettingsCard
        title="Project ID"
        description="Used when interacting with the Runway API."
      >
        <div className="flex overflow-hidden rounded-lg border border-[#2a2a2a] bg-black">
          <input
            readOnly
            value={projectId}
            className="h-10 min-w-0 flex-1 bg-transparent px-3 font-mono text-xs text-[#ccc] outline-none"
          />
          <button
            type="button"
            className="inline-flex h-10 w-10 items-center justify-center border-l border-[#2a2a2a] text-[#666] hover:text-white"
            onClick={async () => {
              await navigator.clipboard.writeText(projectId);
              setCopiedId(true);
              setTimeout(() => setCopiedId(false), 1200);
            }}
            aria-label="Copy project id"
          >
            {copiedId ? (
              <Check className="h-3.5 w-3.5 text-emerald-400" />
            ) : (
              <Copy className="h-3.5 w-3.5" />
            )}
          </button>
        </div>
      </SettingsCard>

      {/* Environment Variables */}
      <div className="overflow-hidden rounded-xl border border-[#2a2a2a] bg-[#0a0a0a]">
        <button
          type="button"
          onClick={() => setEnvOpen((v) => !v)}
          className="flex w-full items-center justify-between gap-3 px-4 py-3.5 text-left hover:bg-white/[0.02]"
        >
          <div className="flex items-center gap-2">
            <ChevronDown
              className={cn(
                "h-4 w-4 text-[#666] transition-transform",
                !envOpen && "-rotate-90",
              )}
            />
            <span className="text-sm font-medium text-white">
              Environment Variables
            </span>
            <span className="rounded-full border border-[#2a2a2a] px-2 py-0.5 text-[11px] text-[#888]">
              {editingEnv
                ? envRows.filter((r) => r.key).length
                : savedEnvVars.length}
            </span>
          </div>
          {!editingEnv ? (
            <Button
              type="button"
              size="sm"
              variant="outline"
              className="h-7 gap-1.5"
              disabled={revealing}
              onClick={(e) => {
                e.stopPropagation();
                void startEditEnv();
              }}
            >
              {revealing ? (
                <Loader2 className="h-3.5 w-3.5 animate-spin" />
              ) : (
                <Eye className="h-3.5 w-3.5" />
              )}
              Edit
            </Button>
          ) : (
            <span className="inline-flex items-center gap-1 text-[11px] text-amber-300">
              <EyeOff className="h-3 w-3" />
              Values visible
            </span>
          )}
        </button>

        {envOpen ? (
          <div className="border-t border-[#1f1f1f] px-4 py-4">
            <p className="mb-3 text-[11px] text-[#555]">
              Encrypted at rest. Click Edit to add or change values.
            </p>
            <div className="space-y-2">
              {envRows.map((row) => (
                <div key={row.id} className="flex gap-2">
                  <input
                    value={row.key}
                    disabled={!editingEnv}
                    onChange={(e) =>
                      setEnvRows((rows) =>
                        rows.map((r) =>
                          r.id === row.id ? { ...r, key: e.target.value } : r,
                        ),
                      )
                    }
                    placeholder="KEY"
                    className="h-9 w-[40%] rounded-md border border-[#2a2a2a] bg-black px-3 font-mono text-xs text-white outline-none disabled:text-[#888] focus:border-[#444]"
                  />
                  <input
                    value={row.value}
                    disabled={!editingEnv}
                    type={editingEnv ? "text" : "password"}
                    onChange={(e) =>
                      setEnvRows((rows) =>
                        rows.map((r) =>
                          r.id === row.id
                            ? { ...r, value: e.target.value }
                            : r,
                        ),
                      )
                    }
                    placeholder="value"
                    className="h-9 min-w-0 flex-1 rounded-md border border-[#2a2a2a] bg-black px-3 font-mono text-xs text-white outline-none disabled:text-[#888] focus:border-[#444]"
                  />
                  {editingEnv ? (
                    <button
                      type="button"
                      className="inline-flex h-9 w-9 items-center justify-center rounded-md border border-[#2a2a2a] text-[#666] hover:text-red-300"
                      onClick={() =>
                        setEnvRows((rows) =>
                          rows.length <= 1
                            ? [newRow()]
                            : rows.filter((r) => r.id !== row.id),
                        )
                      }
                      aria-label="Remove"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  ) : null}
                </div>
              ))}
            </div>

            {editingEnv ? (
              <div className="mt-3 space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <button
                    type="button"
                    onClick={() => setShowEnvPaste((v) => !v)}
                    className="rounded-md border border-[#2a2a2a] px-3 py-1.5 text-xs text-[#ccc] hover:bg-white/[0.04]"
                  >
                    {showEnvPaste ? "Hide paste" : "Import / Paste .env"}
                  </button>
                  <Button
                    type="button"
                    size="sm"
                    variant="outline"
                    className="h-8 gap-1.5"
                    onClick={() => setEnvRows((rows) => [...rows, newRow()])}
                  >
                    <Plus className="h-3.5 w-3.5" />
                    Add
                  </Button>
                </div>

                {showEnvPaste ? (
                  <div className="space-y-2 rounded-lg border border-[#2a2a2a] bg-black p-3">
                    <p className="text-[11px] text-[#888]">
                      Paste your .env — each{" "}
                      <code className="text-[#aaa]">KEY=value</code> line maps
                      to a field.
                    </p>
                    <textarea
                      value={envPaste}
                      onChange={(e) => setEnvPaste(e.target.value)}
                      onPaste={(e) => {
                        const pasted = e.clipboardData.getData("text");
                        if (!pasted.includes("=")) return;
                        window.setTimeout(() => {
                          applyEnvPaste(pasted || envPaste);
                        }, 0);
                      }}
                      placeholder={`NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY=pk_test_...\nCLERK_SECRET_KEY=sk_test_...`}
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
                        onClick={() => applyEnvPaste(envPaste)}
                      >
                        Map to {parseEnvText(envPaste).length || 0} fields
                      </Button>
                    </div>
                  </div>
                ) : null}

                <div className="flex flex-wrap gap-2">
                  <div className="flex-1" />
                  <Button
                    type="button"
                    size="sm"
                    variant="outline"
                    className="h-8"
                    onClick={cancelEditEnv}
                    disabled={saving}
                  >
                    Cancel
                  </Button>
                  <Button
                    type="button"
                    size="sm"
                    className="h-8"
                    onClick={() => void saveEnv()}
                    disabled={saving}
                  >
                    {saving ? (
                      <Loader2 className="h-3.5 w-3.5 animate-spin" />
                    ) : (
                      "Save"
                    )}
                  </Button>
                </div>
              </div>
            ) : null}
          </div>
        ) : null}
      </div>

      {/* Build settings */}
      <div className="overflow-hidden rounded-xl border border-[#2a2a2a] bg-[#0a0a0a]">
        <button
          type="button"
          onClick={() => setBuildOpen((v) => !v)}
          className="flex w-full items-center justify-between gap-3 px-4 py-3.5 text-left hover:bg-white/[0.02]"
        >
          <div className="flex items-center gap-2">
            <ChevronDown
              className={cn(
                "h-4 w-4 text-[#666] transition-transform",
                !buildOpen && "-rotate-90",
              )}
            />
            <span className="text-sm font-medium text-white">Build Settings</span>
          </div>
        </button>

        {buildOpen ? (
          <div className="space-y-4 border-t border-[#1f1f1f] px-4 py-4">
            <div>
              <label className="text-xs text-[#888]">Root Directory</label>
              <input
                value={rootDirectory}
                onChange={(e) => setRootDirectory(e.target.value)}
                placeholder="apps/web"
                className="mt-1.5 h-10 w-full rounded-lg border border-[#2a2a2a] bg-black px-3 text-sm text-white outline-none focus:border-[#444]"
              />
            </div>

            <div className="relative">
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

            <div>
              <label className="text-xs text-[#888]">Application port</label>
              <input
                value={appPort}
                onChange={(e) => setAppPort(e.target.value.replace(/[^\d]/g, ""))}
                placeholder="Auto (EXPOSE / PORT / 3000)"
                inputMode="numeric"
                className="mt-1.5 h-10 w-full rounded-lg border border-[#2a2a2a] bg-black px-3 text-sm text-white outline-none focus:border-[#444]"
              />
              <p className="mt-1.5 text-[11px] leading-relaxed text-[#666]">
                Port your process listens on inside the container. Leave blank to
                auto-detect from Dockerfile{" "}
                <code className="text-[#888]">EXPOSE</code>, then{" "}
                <code className="text-[#888]">PORT</code> env, then 3000.
              </p>
            </div>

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

            <div className="flex justify-end pt-1">
              <Button
                size="sm"
                className="h-8"
                onClick={() => void saveBuild()}
                disabled={saving}
              >
                {saving ? (
                  <Loader2 className="h-3.5 w-3.5 animate-spin" />
                ) : (
                  "Save build settings"
                )}
              </Button>
            </div>
          </div>
        ) : null}
      </div>

      {/* Delete Project */}
      <div className="overflow-hidden rounded-xl border border-[#2a2a2a] bg-[#0a0a0a]">
        <div className="px-5 py-5">
          <h3 className="text-base font-semibold text-white">Delete Project</h3>
          <p className="mt-1.5 text-sm leading-relaxed text-[#888]">
            Permanently delete this project and all deployments, domains,
            environment variables, and settings.
          </p>
        </div>
        <div className="border-t border-[#2a2a2a] px-5 py-4">
          <div className="flex items-center gap-3">
            <div className="flex h-12 w-16 shrink-0 items-center justify-center overflow-hidden rounded-md border border-[#2a2a2a] bg-[#111] text-[10px] text-[#555]">
              Preview
            </div>
            <div className="min-w-0">
              <p className="truncate text-sm font-medium text-white">
                {savedName}
              </p>
              <p className="text-xs text-[#666]">
                {updatedAgo ? `Last updated ${updatedAgo}` : "Runway project"}
              </p>
            </div>
          </div>
        </div>
        <div className="flex justify-end border-t border-red-500/20 bg-red-500/[0.04] px-5 py-3">
          <Button
            type="button"
            size="sm"
            className="h-8 bg-red-600 text-white hover:bg-red-500"
            onClick={() => {
              setConfirmName("");
              setConfirmPhrase("");
              setDeleteOpen(true);
              setError(null);
            }}
          >
            Delete Project
          </Button>
        </div>
      </div>

      {deleteOpen ? (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-4">
          <div className="w-full max-w-md overflow-hidden rounded-xl border border-[#2a2a2a] bg-[#0a0a0a] shadow-2xl">
            <div className="px-5 pt-5">
              <h3 className="text-lg font-semibold text-white">Delete Project</h3>
              <p className="mt-2 text-sm text-[#888]">
                This will permanently delete the project and related resources
                like Deployments, Domains and Environment Variables.
              </p>

              <div className="mt-5 space-y-4">
                <div>
                  <label className="text-sm text-[#ccc]">
                    To confirm, type{" "}
                    <span className="font-medium text-white">
                      &quot;{savedName}&quot;
                    </span>
                  </label>
                  <input
                    value={confirmName}
                    onChange={(e) => setConfirmName(e.target.value)}
                    className="mt-1.5 h-10 w-full rounded-lg border border-[#2a2a2a] bg-black px-3 text-sm text-white outline-none focus:border-[#444]"
                  />
                </div>
                <div>
                  <label className="text-sm text-[#ccc]">
                    To confirm, type{" "}
                    <span className="font-medium text-white">
                      &quot;delete my project&quot;
                    </span>
                  </label>
                  <input
                    value={confirmPhrase}
                    onChange={(e) => setConfirmPhrase(e.target.value)}
                    className="mt-1.5 h-10 w-full rounded-lg border border-[#2a2a2a] bg-black px-3 text-sm text-white outline-none focus:border-[#444]"
                  />
                </div>
              </div>

              <div className="mt-5 flex items-start gap-2 rounded-lg border border-red-500/30 bg-red-500/10 px-3 py-2.5 text-sm text-red-300">
                <span className="mt-0.5 inline-flex h-4 w-4 shrink-0 items-center justify-center rounded-full border border-red-400/50 text-[10px]">
                  !
                </span>
                <span>Deleting {savedName} cannot be undone.</span>
              </div>
            </div>

            <div className="mt-5 flex items-center justify-between border-t border-[#1f1f1f] px-5 py-3">
              <Button
                type="button"
                size="sm"
                variant="outline"
                className="h-8"
                disabled={deleting}
                onClick={() => setDeleteOpen(false)}
              >
                Cancel
              </Button>
              <Button
                type="button"
                size="sm"
                className="h-8 bg-red-600 text-white hover:bg-red-500 disabled:opacity-40"
                disabled={!canDelete || deleting}
                onClick={() => void deleteProject()}
              >
                {deleting ? (
                  <Loader2 className="h-3.5 w-3.5 animate-spin" />
                ) : (
                  "Delete Project"
                )}
              </Button>
            </div>
          </div>
        </div>
      ) : null}
    </div>
  );
}

function SettingsCard({
  title,
  description,
  children,
  footer,
}: {
  title: string;
  description: string;
  children: ReactNode;
  footer?: ReactNode;
}) {
  return (
    <div className="overflow-hidden rounded-xl border border-[#2a2a2a] bg-[#0a0a0a]">
      <div className="px-5 py-5">
        <h3 className="text-base font-semibold text-white">{title}</h3>
        <p className="mt-1.5 text-sm leading-relaxed text-[#888]">
          {description}
        </p>
        <div className="mt-4">{children}</div>
      </div>
      {footer ? (
        <div className="flex justify-end border-t border-[#1f1f1f] px-5 py-3">
          {footer}
        </div>
      ) : null}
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
