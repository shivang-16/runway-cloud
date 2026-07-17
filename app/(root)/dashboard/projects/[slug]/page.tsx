import { auth } from "@clerk/nextjs/server";
import { notFound } from "next/navigation";
import { connectDB } from "@/lib/db";
import { getLatestDeploymentForProject } from "@/lib/deploy/pipeline";
import { serializeProjectSettings } from "@/lib/projects/server";
import { Project } from "@/models/project";
import { ProjectDetailView } from "@/components/dashboard/project-detail-view";
import type { DeploymentSnapshot } from "@/components/dashboard/project-panels";

type ProjectPageProps = {
  params: Promise<{ slug: string }>;
  searchParams: Promise<{ deploy?: string }>;
};

export default async function ProjectPage({
  params,
  searchParams,
}: ProjectPageProps) {
  const { userId } = await auth();

  if (!userId) {
    notFound();
  }

  const { slug } = await params;
  const { deploy } = await searchParams;

  await connectDB();
  const project = await Project.findOne({ slug, clerkId: userId }).lean();

  if (!project) {
    notFound();
  }

  const settings = serializeProjectSettings(project, { revealEnv: false });

  const latestDeployment = await getLatestDeploymentForProject(
    String(project._id),
  );

  const initialDeploymentId =
    deploy ?? (latestDeployment ? String(latestDeployment._id) : null);

  const initialDeployment: DeploymentSnapshot | null = latestDeployment
    ? {
        _id: String(latestDeployment._id),
        status: latestDeployment.status,
        buildStrategy: latestDeployment.buildStrategy,
        detectedLanguage: latestDeployment.detectedLanguage,
        detectedFramework: latestDeployment.detectedFramework,
        hasDockerfile: latestDeployment.hasDockerfile,
        uthoCloudId: latestDeployment.uthoCloudId,
        containerPort: latestDeployment.containerPort,
        containerName: latestDeployment.containerName,
        liveUrl: latestDeployment.liveUrl,
        error: latestDeployment.error,
        logs: (latestDeployment.logs ?? []).map(
          (log: {
            timestamp?: Date | string;
            level: "info" | "success" | "warn" | "error";
            message: string;
          }) => ({
            timestamp:
              log.timestamp instanceof Date
                ? log.timestamp.toISOString()
                : String(log.timestamp ?? ""),
            level: log.level,
            message: log.message,
          }),
        ),
        createdAt:
          latestDeployment.createdAt instanceof Date
            ? latestDeployment.createdAt.toISOString()
            : undefined,
        startedAt:
          latestDeployment.startedAt instanceof Date
            ? latestDeployment.startedAt.toISOString()
            : undefined,
        completedAt:
          latestDeployment.completedAt instanceof Date
            ? latestDeployment.completedAt.toISOString()
            : undefined,
      }
    : null;

  return (
    <ProjectDetailView
      project={{
        _id: String(project._id),
        name: project.name,
        slug: project.slug,
        repoFullName: project.repoFullName,
        repoUrl: project.repoUrl,
        defaultBranch: project.defaultBranch,
        containerName: project.containerName ?? null,
        containerPort: project.containerPort ?? null,
        createdAt:
          project.createdAt instanceof Date
            ? project.createdAt.toISOString()
            : undefined,
      }}
      initialSettings={{
        name: project.name,
        slug: project.slug,
        rootDirectory: settings.rootDirectory,
        frameworkPreset: settings.frameworkPreset,
        buildCommand: settings.buildCommand,
        installCommand: settings.installCommand,
        outputDirectory: settings.outputDirectory,
        appPort: settings.appPort ?? null,
        envVars: settings.envVars.map((e) => ({
          key: e.key,
          value: e.value,
        })),
        updatedAt:
          project.updatedAt instanceof Date
            ? project.updatedAt.toISOString()
            : null,
        baseDomain: process.env.RUNWAY_BASE_DOMAIN ?? "twospoon.xyz",
      }}
      initialDeploymentId={initialDeploymentId}
      latestDeploymentStatus={latestDeployment?.status ?? null}
      initialLiveUrl={
        latestDeployment?.liveUrl ?? project.liveUrl ?? null
      }
      initialDeployment={
        initialDeploymentId &&
        latestDeployment &&
        String(latestDeployment._id) === initialDeploymentId
          ? initialDeployment
          : null
      }
    />
  );
}
