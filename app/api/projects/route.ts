import { auth } from "@clerk/nextjs/server";
import { NextResponse } from "next/server";
import {
  createProject,
  getProjectsForUser,
} from "@/lib/projects/server";

export async function GET() {
  const { userId } = await auth();

  if (!userId) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const projects = await getProjectsForUser(userId);

  return NextResponse.json({ projects });
}

export async function POST(request: Request) {
  const { userId } = await auth();

  if (!userId) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const body = await request.json();
  const {
    name,
    githubRepoId,
    repoFullName,
    repoUrl,
    defaultBranch,
    rootDirectory,
    frameworkPreset,
    buildCommand,
    installCommand,
    outputDirectory,
    envVars,
  } = body;

  if (!name || !githubRepoId || !repoFullName || !repoUrl) {
    return NextResponse.json(
      { error: "Missing required project fields" },
      { status: 400 },
    );
  }

  try {
    const project = await createProject({
      clerkId: userId,
      name,
      githubRepoId: Number(githubRepoId),
      repoFullName,
      repoUrl,
      defaultBranch: typeof defaultBranch === "string" && defaultBranch.trim()
        ? defaultBranch.trim()
        : undefined,
      rootDirectory,
      frameworkPreset,
      buildCommand,
      installCommand,
      outputDirectory,
      envVars,
    });

    return NextResponse.json({ project }, { status: 201 });
  } catch (error) {
    const message =
      error instanceof Error ? error.message : "Failed to create project";
    return NextResponse.json({ error: message }, { status: 400 });
  }
}
