import { getGitHubContextForUser } from "@/lib/github/server";
import { getAuthenticatedProjects } from "@/lib/projects/server";
import { getRuntimeUsageSummary } from "@/lib/utho/usage";
import { ProjectsDashboard } from "@/components/dashboard/projects-dashboard";
import type { DashboardProject } from "@/components/dashboard/projects-section";
import { connectDB } from "@/lib/db";
import { Deployment } from "@/models/deployment";

export default async function DashboardPage() {
  const [authProjects, github] = await Promise.all([
    getAuthenticatedProjects(),
    getGitHubContextForUser(),
  ]);

  const projectsRaw = authProjects?.projects ?? [];
  const projectIds = projectsRaw.map((p) => p._id);

  await connectDB();
  const latestByProject = new Map<
    string,
    "success" | "failed" | "running" | "queued"
  >();

  if (projectIds.length > 0) {
    const deployments = await Deployment.find({
      projectId: { $in: projectIds },
    })
      .sort({ createdAt: -1 })
      .select({ projectId: 1, status: 1 })
      .lean();

    for (const d of deployments) {
      const key = String(d.projectId);
      if (!latestByProject.has(key)) {
        latestByProject.set(key, d.status);
      }
    }
  }

  const projects: DashboardProject[] = projectsRaw.map((project) => ({
    _id: String(project._id),
    name: project.name,
    slug: project.slug,
    repoFullName: project.repoFullName,
    repoUrl: project.repoUrl,
    defaultBranch: project.defaultBranch,
    createdAt: project.createdAt.toISOString(),
    updatedAt:
      project.updatedAt?.toISOString?.() ?? project.createdAt.toISOString(),
    liveUrl: project.liveUrl ?? null,
    status: latestByProject.get(String(project._id)) ?? null,
  }));

  const usage = await getRuntimeUsageSummary(projects.length).catch(() => null);

  return (
    <ProjectsDashboard
      projects={projects}
      githubConnected={github.connected && !github.scopeError}
      initialUsage={usage}
    />
  );
}
