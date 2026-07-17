import { connectDB } from "@/lib/db";
import { decryptEnvVars } from "@/lib/crypto/env-secrets";
import { analyzeRepository } from "@/lib/deploy/analyzer";
import {
  getGitHubAccessToken,
  resolveGitHubDefaultBranch,
} from "@/lib/github/server";
import { resolveAppPort } from "@/lib/runtime/app-port";
import { deployProjectToRuntimeHost } from "@/lib/runtime/deploy";
import { hasRuntimeHostConfig, getRuntimeHostConfig } from "@/lib/runtime/config";
import { resolveProjectPort } from "@/lib/runtime/ports";
import { Project } from "@/models/project";
import { Deployment } from "@/models/deployment";
import type { Types } from "mongoose";

export async function appendDeploymentLog(
  deploymentId: string,
  message: string,
  level: "info" | "success" | "warn" | "error" = "info",
) {
  await connectDB();

  await Deployment.findByIdAndUpdate(deploymentId, {
    $push: {
      logs: {
        timestamp: new Date(),
        level,
        message,
      },
    },
  });
}

export async function createDeployment(projectId: string, clerkId: string) {
  await connectDB();

  return Deployment.create({
    projectId,
    clerkId,
    status: "queued",
    logs: [
      {
        timestamp: new Date(),
        level: "info",
        message: "Deployment queued",
      },
    ],
  });
}

export async function runDeploymentPipeline(deploymentId: string) {
  await connectDB();

  const deployment = await Deployment.findById(deploymentId);

  if (!deployment) {
    throw new Error("Deployment not found");
  }

  const project = await Project.findById(deployment.projectId);

  if (!project) {
    await Deployment.findByIdAndUpdate(deploymentId, {
      status: "failed",
      error: "Project not found",
      completedAt: new Date(),
    });
    return;
  }

  if (!hasRuntimeHostConfig()) {
    await Deployment.findByIdAndUpdate(deploymentId, {
      status: "failed",
      error:
        "Shared runtime host is not configured. Set RUNWAY_RUNTIME_HOST_IP in .env.local",
      completedAt: new Date(),
    });
    return;
  }

  await Deployment.findByIdAndUpdate(deploymentId, {
    status: "running",
    startedAt: new Date(),
  });

  const runtime = getRuntimeHostConfig();

  try {
    const githubToken = await getGitHubAccessToken(deployment.clerkId);

    if (!githubToken) {
      throw new Error(
        "GitHub token missing. Reconnect GitHub in Clerk with repo scope.",
      );
    }

    // Always resolve the live default branch from GitHub (not a stale "main").
    const branch = await resolveGitHubDefaultBranch(
      githubToken,
      project.repoFullName,
      project.defaultBranch,
    );

    if (branch !== project.defaultBranch) {
      await Project.findByIdAndUpdate(project._id, { defaultBranch: branch });
      await appendDeploymentLog(
        deploymentId,
        `Updated default branch from "${project.defaultBranch || "unset"}" → "${branch}" (from GitHub)`,
      );
    }

    await appendDeploymentLog(
      deploymentId,
      `Fetching repository ${project.repoFullName}@${branch}`,
    );

    const analysis = await analyzeRepository({
      repoFullName: project.repoFullName,
      defaultBranch: branch,
      clerkId: deployment.clerkId,
      rootDirectory: project.rootDirectory ?? "./",
    });

    await appendDeploymentLog(
      deploymentId,
      `Root directory: ${project.rootDirectory || "./"}`,
    );

    const decryptedEnv = decryptEnvVars(
      (project.envVars ?? []) as Array<{ key: string; value?: string }>,
    );
    await appendDeploymentLog(
      deploymentId,
      decryptedEnv.length > 0
        ? `Environment variables: ${decryptedEnv.length} configured (${decryptedEnv.map((e) => e.key).join(", ")})`
        : "Environment variables: none configured",
    );

    await appendDeploymentLog(
      deploymentId,
      `Root files: ${analysis.rootFiles.slice(0, 12).join(", ") || "none"}`,
    );

    const frameworkLabel = analysis.framework
      ? `${analysis.framework} (${analysis.language})`
      : analysis.language;

    await appendDeploymentLog(
      deploymentId,
      `Detected stack: ${frameworkLabel}`,
      "success",
    );

    const buildStrategy = analysis.hasDockerfile ? "docker" : "buildpack";

    await Deployment.findByIdAndUpdate(deploymentId, {
      detectedLanguage: analysis.language,
      detectedFramework: analysis.framework,
      hasDockerfile: analysis.hasDockerfile,
      buildStrategy,
    });

    if (analysis.hasDockerfile) {
      await appendDeploymentLog(deploymentId, "Dockerfile found", "success");
    } else {
      await appendDeploymentLog(
        deploymentId,
        `No Dockerfile found — generating ${analysis.language} Dockerfile on runtime host`,
        "warn",
      );
    }

    const port = await resolveProjectPort(
      String(project._id),
      project.containerPort,
    );

    const { port: appPort, source: appPortSource } = resolveAppPort({
      appPort: project.appPort,
      dockerfilePreview: analysis.dockerfilePreview,
      envVars: decryptedEnv,
    });

    const sourceLabel =
      appPortSource === "settings"
        ? "project settings"
        : appPortSource === "expose"
          ? "Dockerfile EXPOSE"
          : appPortSource === "env"
            ? "PORT env var"
            : "default";

    await appendDeploymentLog(
      deploymentId,
      `Deploying to shared runtime host ${runtime.hostIp} (${runtime.region}) — host :${port} → app :${appPort} (${sourceLabel})`,
    );

    const result = await deployProjectToRuntimeHost({
      slug: project.slug,
      repoFullName: project.repoFullName,
      branch,
      githubToken,
      port,
      appPort,
      appPortSource,
      deploymentId: String(deployment._id),
      hasDockerfile: analysis.hasDockerfile,
      rootFiles: analysis.rootFiles,
      rootDirectory: project.rootDirectory ?? "./",
      envVars: decryptedEnv,
      buildCommand: project.buildCommand ?? "",
      installCommand: project.installCommand ?? "",
      onLine: async (line, stream) => {
        const level = stream === "stderr" ? "warn" : "info";
        await appendDeploymentLog(deploymentId, line, level);
      },
    });

    const liveUrl = result.liveUrl;

    await appendDeploymentLog(
      deploymentId,
      `App is live at ${liveUrl}`,
      "success",
    );

    await Deployment.findByIdAndUpdate(deploymentId, {
      status: "success",
      uthoCloudId: runtime.cloudId,
      uthoHostname: runtime.hostname,
      containerPort: result.port,
      containerName: result.containerName,
      liveUrl,
      completedAt: new Date(),
      $push: {
        logs: {
          timestamp: new Date(),
          level: "success",
          message: `Deployment complete — ${liveUrl}`,
        },
      },
    });

    await Project.findByIdAndUpdate(project._id, {
      liveUrl,
      containerPort: result.port,
      containerName: result.containerName,
      runtimeCloudId: runtime.cloudId,
      uthoCloudId: runtime.cloudId,
      uthoHostname: runtime.hostname,
    });
  } catch (error) {
    const message =
      error instanceof Error ? error.message : "Deployment failed unexpectedly";

    await appendDeploymentLog(deploymentId, message, "error");

    await Deployment.findByIdAndUpdate(deploymentId, {
      status: "failed",
      error: message,
      completedAt: new Date(),
    });
  }
}

export async function getLatestDeploymentForProject(projectId: string) {
  await connectDB();

  return Deployment.findOne({ projectId })
    .sort({ createdAt: -1 })
    .lean();
}

export async function getDeploymentById(
  deploymentId: string,
  clerkId: string,
) {
  await connectDB();

  return Deployment.findOne({ _id: deploymentId, clerkId }).lean();
}

export async function getActiveDeploymentForProject(projectId: string) {
  await connectDB();

  return Deployment.findOne({
    projectId,
    status: { $in: ["queued", "running"] },
  }).lean();
}

export async function startProjectDeployment(
  projectId: string,
  clerkId: string,
) {
  await connectDB();

  const project = await Project.findOne({ _id: projectId, clerkId });

  if (!project) {
    throw new Error("Project not found");
  }

  const activeDeployment = await getActiveDeploymentForProject(
    String(project._id),
  );

  if (activeDeployment) {
    throw new Error("A deployment is already in progress for this project");
  }

  const deployment = await createDeployment(String(project._id), clerkId);

  void runDeploymentPipeline(String(deployment._id));

  return deployment;
}

export type DeploymentId = Types.ObjectId;
