import { auth } from "@clerk/nextjs/server";
import { connectDB } from "@/lib/db";
import { Project, type ProjectDocument } from "@/models/project";

export async function getProjectsForUser(clerkId: string) {
  await connectDB();

  return Project.find({ clerkId, status: "active" })
    .sort({ updatedAt: -1 })
    .lean<ProjectDocument[]>();
}

export async function createProject(input: {
  clerkId: string;
  name: string;
  githubRepoId: number;
  repoFullName: string;
  repoUrl: string;
  defaultBranch: string;
}) {
  await connectDB();

  const slug = input.repoFullName
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-|-$/g, "");

  const existing = await Project.findOne({
    clerkId: input.clerkId,
    githubRepoId: input.githubRepoId,
    status: "active",
  });

  if (existing) {
    return existing;
  }

  const uniqueSlug = await ensureUniqueSlug(input.clerkId, slug);

  return Project.create({
    clerkId: input.clerkId,
    name: input.name,
    slug: uniqueSlug,
    githubRepoId: input.githubRepoId,
    repoFullName: input.repoFullName,
    repoUrl: input.repoUrl,
    defaultBranch: input.defaultBranch,
  });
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
