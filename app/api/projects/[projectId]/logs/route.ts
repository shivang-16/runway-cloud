import { auth } from "@clerk/nextjs/server";
import { NextResponse } from "next/server";
import { connectDB } from "@/lib/db";
import { fetchContainerRuntimeLogs } from "@/lib/runtime/logs";
import { Project } from "@/models/project";

type RouteContext = {
  params: Promise<{ projectId: string }>;
};

export async function GET(request: Request, context: RouteContext) {
  const { userId } = await auth();

  if (!userId) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const { projectId } = await context.params;
  const { searchParams } = new URL(request.url);
  const tail = Number(searchParams.get("tail") ?? 200);

  await connectDB();
  const project = await Project.findOne({
    _id: projectId,
    clerkId: userId,
  }).lean();

  if (!project) {
    return NextResponse.json({ error: "Project not found" }, { status: 404 });
  }

  if (!project.containerName) {
    return NextResponse.json(
      {
        error: "No container yet. Deploy the project first.",
        lines: [],
        containerName: null,
      },
      { status: 404 },
    );
  }

  try {
    const result = await fetchContainerRuntimeLogs({
      containerName: project.containerName,
      tail,
    });

    return NextResponse.json({
      containerName: project.containerName,
      liveUrl: project.liveUrl ?? null,
      lines: result.lines,
    });
  } catch (error) {
    const message =
      error instanceof Error ? error.message : "Failed to fetch runtime logs";
    return NextResponse.json({ error: message, lines: [] }, { status: 500 });
  }
}
