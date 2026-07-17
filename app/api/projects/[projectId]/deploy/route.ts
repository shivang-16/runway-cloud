import { auth } from "@clerk/nextjs/server";
import { NextResponse } from "next/server";
import { startProjectDeployment } from "@/lib/deploy/pipeline";
import { connectDB } from "@/lib/db";
import { Project } from "@/models/project";

type RouteContext = {
  params: Promise<{ projectId: string }>;
};

export async function POST(_request: Request, context: RouteContext) {
  const { userId } = await auth();

  if (!userId) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const { projectId } = await context.params;

  await connectDB();
  const project = await Project.findOne({ _id: projectId, clerkId: userId });

  if (!project) {
    return NextResponse.json({ error: "Project not found" }, { status: 404 });
  }

  try {
    const deployment = await startProjectDeployment(projectId, userId);

    return NextResponse.json(
      {
        deploymentId: String(deployment._id),
        status: deployment.status,
      },
      { status: 201 },
    );
  } catch (error) {
    const message =
      error instanceof Error ? error.message : "Failed to start deployment";

    const status =
      message === "A deployment is already in progress for this project"
        ? 409
        : 500;

    return NextResponse.json({ error: message }, { status });
  }
}
