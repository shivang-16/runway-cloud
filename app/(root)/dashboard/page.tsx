import { getGitHubContextForUser } from "@/lib/github/server";
import { getAuthenticatedProjects } from "@/lib/projects/server";
import { ProjectsDashboard } from "@/components/dashboard/projects-dashboard";
import type { DashboardProject } from "@/components/dashboard/projects-section";

export default async function DashboardPage() {
  const [authProjects, github] = await Promise.all([
    getAuthenticatedProjects(),
    getGitHubContextForUser(),
  ]);

  const projects: DashboardProject[] = (authProjects?.projects ?? []).map(
    (project) => ({
      _id: String(project._id),
      name: project.name,
      slug: project.slug,
      repoFullName: project.repoFullName,
      repoUrl: project.repoUrl,
      defaultBranch: project.defaultBranch,
      createdAt: project.createdAt.toISOString(),
    }),
  );

  return (
    <ProjectsDashboard
      projects={projects}
      githubConnected={github.connected && !github.scopeError}
    />
  );
}
