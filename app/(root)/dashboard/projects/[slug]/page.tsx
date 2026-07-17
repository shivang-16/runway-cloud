import { auth } from "@clerk/nextjs/server";
import { notFound } from "next/navigation";
import { connectDB } from "@/lib/db";
import { getLatestDeploymentForProject } from "@/lib/deploy/pipeline";
import { Project } from "@/models/project";
import { ProjectDetailView } from "@/components/dashboard/project-detail-view";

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

  const latestDeployment = await getLatestDeploymentForProject(
    String(project._id),
  );

  const initialDeploymentId =
    deploy ?? (latestDeployment ? String(latestDeployment._id) : null);

  return (
    <ProjectDetailView
      project={{
        _id: String(project._id),
        name: project.name,
        slug: project.slug,
        repoFullName: project.repoFullName,
        repoUrl: project.repoUrl,
        defaultBranch: project.defaultBranch,
      }}
      initialDeploymentId={initialDeploymentId}
      latestDeploymentStatus={latestDeployment?.status ?? null}
      initialLiveUrl={
        latestDeployment?.liveUrl ?? project.liveUrl ?? null
      }
    />
  );
}
