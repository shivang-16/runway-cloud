import { auth } from "@clerk/nextjs/server";
import { connectDB } from "@/lib/db";
import {
  decryptEnvVars,
  encryptEnvVars,
  maskEnvVars,
} from "@/lib/crypto/env-secrets";
import {
  getGitHubAccessToken,
  resolveGitHubDefaultBranch,
} from "@/lib/github/server";
import { removeAppFromRuntimeHost } from "@/lib/runtime/teardown";
import { Deployment } from "@/models/deployment";
import { Project, type ProjectDocument } from "@/models/project";

export type ProjectEnvVar = {
  key: string;
  value: string;
};

export type CreateProjectInput = {
  clerkId: string;
  name: string;
  githubRepoId: number;
  repoFullName: string;
  repoUrl: string;
  defaultBranch?: string;
  rootDirectory?: string;
  frameworkPreset?: string;
  buildCommand?: string;
  installCommand?: string;
  outputDirectory?: string;
  envVars?: ProjectEnvVar[];
};

export type UpdateProjectSettingsInput = {
  name?: string;
  rootDirectory?: string;
  frameworkPreset?: string;
  buildCommand?: string;
  installCommand?: string;
  outputDirectory?: string;
  /** Port the app listens on inside the container; null clears to auto */
  appPort?: number | null;
  envVars?: ProjectEnvVar[];
};

function normalizeRootDirectory(value?: string) {
  const raw = (value ?? "./").trim() || "./";
  const cleaned = raw
    .replace(/\\/g, "/")
    .replace(/^\.\//, "")
    .replace(/^\/+/, "")
    .replace(/\/+$/, "");

  if (!cleaned || cleaned === ".") return "./";
  if (cleaned.includes("..")) {
    throw new Error("Root directory cannot contain '..'");
  }
  return cleaned;
}

function sanitizeEnvVars(envVars?: ProjectEnvVar[]) {
  if (!Array.isArray(envVars)) return [];

  return envVars
    .map((item) => ({
      key: String(item.key ?? "").trim(),
      value: String(item.value ?? ""),
    }))
    .filter((item) => /^[A-Za-z_][A-Za-z0-9_]*$/.test(item.key));
}

export async function getProjectsForUser(clerkId: string) {
  await connectDB();

  return Project.find({ clerkId, status: "active" })
    .sort({ updatedAt: -1 })
    .lean<ProjectDocument[]>();
}

export async function getProjectForUser(clerkId: string, projectId: string) {
  await connectDB();
  return Project.findOne({
    _id: projectId,
    clerkId,
    status: "active",
  }).lean<ProjectDocument>();
}

export function serializeProjectSettings(
  project: {
    _id: unknown;
    name: string;
    slug: string;
    repoFullName: string;
    repoUrl: string;
    defaultBranch: string;
    rootDirectory?: string | null;
    frameworkPreset?: string | null;
    buildCommand?: string | null;
    installCommand?: string | null;
    outputDirectory?: string | null;
    containerName?: string | null;
    containerPort?: number | null;
    appPort?: number | null;
    liveUrl?: string | null;
    envVars?: Array<{ key: string; value?: string }> | null;
  },
  options?: { revealEnv?: boolean },
) {
  // Normalize mongoose subdocs / lean docs to plain { key, value }
  const rawEnv = (project.envVars ?? [])
    .map((item) => {
      if (!item || typeof item !== "object") return { key: "", value: "" };
      const record = item as {
        key?: unknown;
        value?: unknown;
        toObject?: () => { key?: unknown; value?: unknown };
      };
      const plain =
        typeof record.toObject === "function" ? record.toObject() : record;
      return {
        key: String(plain?.key ?? "").trim(),
        value: String(plain?.value ?? ""),
      };
    })
    .filter((item) => item.key.length > 0);

  return {
    _id: String(project._id),
    name: project.name,
    slug: project.slug,
    repoFullName: project.repoFullName,
    repoUrl: project.repoUrl,
    defaultBranch: project.defaultBranch,
    rootDirectory: project.rootDirectory ?? "./",
    frameworkPreset: project.frameworkPreset ?? "Auto",
    buildCommand: project.buildCommand ?? "",
    installCommand: project.installCommand ?? "",
    outputDirectory: project.outputDirectory ?? "",
    containerName: project.containerName ?? null,
    containerPort: project.containerPort ?? null,
    appPort: project.appPort ?? null,
    liveUrl: project.liveUrl ?? null,
    envVars: options?.revealEnv
      ? decryptEnvVars(rawEnv)
      : maskEnvVars(rawEnv),
  };
}

export async function createProject(input: CreateProjectInput) {
  await connectDB();

  const rootDirectory = normalizeRootDirectory(input.rootDirectory);
  const envVars = encryptEnvVars(sanitizeEnvVars(input.envVars));

  let defaultBranch = input.defaultBranch?.trim() || "";
  if (!defaultBranch) {
    const token = await getGitHubAccessToken(input.clerkId);
    if (!token) {
      throw new Error(
        "GitHub token missing. Reconnect GitHub to create a project.",
      );
    }
    defaultBranch = await resolveGitHubDefaultBranch(
      token,
      input.repoFullName,
    );
  }

  const slugBase = input.name
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-|-$/g, "");

  const existing = await Project.findOne({
    clerkId: input.clerkId,
    githubRepoId: input.githubRepoId,
    status: "active",
  });

  if (existing) {
    existing.name = input.name;
    existing.rootDirectory = rootDirectory;
    existing.frameworkPreset =
      input.frameworkPreset ?? existing.frameworkPreset ?? "Auto";
    existing.buildCommand = input.buildCommand ?? existing.buildCommand ?? "";
    existing.installCommand =
      input.installCommand ?? existing.installCommand ?? "";
    existing.outputDirectory =
      input.outputDirectory ?? existing.outputDirectory ?? "";
    existing.set("envVars", envVars);
    existing.markModified("envVars");
    existing.defaultBranch = defaultBranch;
    await existing.save();
    return existing;
  }

  const uniqueSlug = await ensureUniqueSlug(input.clerkId, slugBase || "project");

  return Project.create({
    clerkId: input.clerkId,
    name: input.name,
    slug: uniqueSlug,
    githubRepoId: input.githubRepoId,
    repoFullName: input.repoFullName,
    repoUrl: input.repoUrl,
    defaultBranch,
    rootDirectory,
    frameworkPreset: input.frameworkPreset ?? "Auto",
    buildCommand: input.buildCommand ?? "",
    installCommand: input.installCommand ?? "",
    outputDirectory: input.outputDirectory ?? "",
    envVars,
  });
}

export async function updateProjectSettings(
  clerkId: string,
  projectId: string,
  input: UpdateProjectSettingsInput,
) {
  await connectDB();

  const project = await Project.findOne({
    _id: projectId,
    clerkId,
    status: "active",
  });

  if (!project) {
    throw new Error("Project not found");
  }

  const $set: Record<string, unknown> = {};

  if (input.name !== undefined) {
    const name = input.name.trim();
    if (!name) throw new Error("Project name cannot be empty");
    $set.name = name;
  }
  if (input.rootDirectory !== undefined) {
    $set.rootDirectory = normalizeRootDirectory(input.rootDirectory);
  }
  if (input.frameworkPreset !== undefined) {
    $set.frameworkPreset = input.frameworkPreset;
  }
  if (input.buildCommand !== undefined) {
    $set.buildCommand = input.buildCommand;
  }
  if (input.installCommand !== undefined) {
    $set.installCommand = input.installCommand;
  }
  if (input.outputDirectory !== undefined) {
    $set.outputDirectory = input.outputDirectory;
  }
  if (input.appPort !== undefined) {
    if (input.appPort === null) {
      $set.appPort = null;
    } else {
      const port = Number(input.appPort);
      if (!Number.isInteger(port) || port < 1 || port > 65535) {
        throw new Error("Application port must be an integer between 1 and 65535");
      }
      $set.appPort = port;
    }
  }
  if (input.envVars !== undefined) {
    const incoming = Array.isArray(input.envVars) ? input.envVars : [];
    const sanitized = sanitizeEnvVars(incoming);

    if (incoming.length > 0 && sanitized.length === 0) {
      throw new Error(
        "No valid environment variable keys. Keys must start with a letter or underscore and only contain A-Z, 0-9, _ (e.g. NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY).",
      );
    }

    const existing = decryptEnvVars(
      ((project.envVars ?? []) as Array<{ key?: string; value?: string }>).map(
        (item) => ({
          key: String(item?.key ?? ""),
          value: String(item?.value ?? ""),
        }),
      ),
    );
    const existingByKey = new Map(existing.map((e) => [e.key, e.value]));
    const next = sanitized.map((item) => {
      const isMasked =
        item.value === "••••••••" ||
        item.value === "********" ||
        /^\u2022+$/.test(item.value);
      if (isMasked && existingByKey.has(item.key)) {
        return { key: item.key, value: existingByKey.get(item.key)! };
      }
      return item;
    });
    $set.envVars = encryptEnvVars(next);
  }

  if (Object.keys($set).length === 0) {
    return project.toObject ? project.toObject() : project;
  }

  const updated = await Project.findOneAndUpdate(
    { _id: projectId, clerkId, status: "active" },
    { $set },
    { new: true, runValidators: true },
  ).lean();

  if (!updated) {
    throw new Error("Project not found");
  }

  // Belt-and-suspenders: if schema somehow still strips envVars, write via collection
  if (
    input.envVars !== undefined &&
    Array.isArray($set.envVars) &&
    ($set.envVars as unknown[]).length > 0 &&
    (!(updated as { envVars?: unknown[] }).envVars ||
      (updated as { envVars?: unknown[] }).envVars!.length === 0)
  ) {
    await Project.collection.updateOne(
      { _id: project._id },
      { $set: { envVars: $set.envVars } },
    );
    const again = await Project.findOne({
      _id: projectId,
      clerkId,
      status: "active",
    }).lean();
    if (!again) throw new Error("Project not found");
    return again;
  }

  return updated;
}

export async function deleteProjectPermanently(
  clerkId: string,
  projectId: string,
  confirmation: { projectName: string; phrase: string },
) {
  await connectDB();

  const project = await Project.findOne({
    _id: projectId,
    clerkId,
    status: "active",
  });

  if (!project) {
    throw new Error("Project not found");
  }

  if (confirmation.projectName.trim() !== project.name) {
    throw new Error("Project name confirmation does not match");
  }
  if (confirmation.phrase.trim().toLowerCase() !== "delete my project") {
    throw new Error('Type "delete my project" to confirm');
  }

  // Remove runtime resources first (container, nginx, files).
  // Fail the delete if cleanup fails so we don't leave orphans while wiping DB.
  let runtimeError: string | null = null;
  try {
    await removeAppFromRuntimeHost({
      slug: project.slug,
      containerName: project.containerName,
    });
  } catch (error) {
    runtimeError =
      error instanceof Error ? error.message : "Runtime cleanup failed";
    console.error("[deleteProject] runtime cleanup:", runtimeError);
  }

  if (runtimeError) {
    throw new Error(
      `Could not remove cloud resources (${runtimeError}). Project was NOT deleted from the database — fix SSH/runtime access and try again.`,
    );
  }

  await Deployment.deleteMany({ projectId: project._id, clerkId });
  await Project.deleteOne({ _id: project._id, clerkId });

  return { deleted: true, slug: project.slug, name: project.name };
}

async function ensureUniqueSlug(clerkId: string, baseSlug: string) {
  let slug = baseSlug || "project";
  let suffix = 1;

  while (await Project.exists({ clerkId, slug })) {
    slug = `${baseSlug}-${suffix}`;
    suffix += 1;
  }

  return slug;
}

export async function getAuthenticatedProjects() {
  const { userId } = await auth();

  if (!userId) {
    return null;
  }

  const projects = await getProjectsForUser(userId);
  return { userId, projects };
}

export { normalizeRootDirectory, sanitizeEnvVars };
