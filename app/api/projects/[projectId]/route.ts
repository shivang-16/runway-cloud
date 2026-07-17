import { auth } from "@clerk/nextjs/server";
import { NextResponse } from "next/server";
import {
  deleteProjectPermanently,
  getProjectForUser,
  serializeProjectSettings,
  updateProjectSettings,
} from "@/lib/projects/server";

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
  const revealEnv = searchParams.get("revealEnv") === "1";

  const project = await getProjectForUser(userId, projectId);
  if (!project) {
    return NextResponse.json({ error: "Project not found" }, { status: 404 });
  }

  return NextResponse.json({
    project: serializeProjectSettings(project, { revealEnv }),
  });
}

export async function PATCH(request: Request, context: RouteContext) {
  const { userId } = await auth();
  if (!userId) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const { projectId } = await context.params;
  const body = await request.json();

  try {
    const project = await updateProjectSettings(userId, projectId, {
      name: body.name,
      rootDirectory: body.rootDirectory,
      frameworkPreset: body.frameworkPreset,
      buildCommand: body.buildCommand,
      installCommand: body.installCommand,
      outputDirectory: body.outputDirectory,
      appPort: body.appPort,
      envVars: body.envVars,
    });

    const redeployRequired =
      body.envVars !== undefined ||
      body.rootDirectory !== undefined ||
      body.frameworkPreset !== undefined ||
      body.buildCommand !== undefined ||
      body.installCommand !== undefined ||
      body.outputDirectory !== undefined ||
      body.appPort !== undefined;

    return NextResponse.json({
      project: serializeProjectSettings(project, { revealEnv: false }),
      redeployRequired,
    });
  } catch (error) {
    const message =
      error instanceof Error ? error.message : "Failed to update project";
    return NextResponse.json({ error: message }, { status: 400 });
  }
}

export async function DELETE(request: Request, context: RouteContext) {
  const { userId } = await auth();
  if (!userId) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const { projectId } = await context.params;
  const body = await request.json().catch(() => ({}));

  try {
    const result = await deleteProjectPermanently(userId, projectId, {
      projectName: String(body.projectName ?? ""),
      phrase: String(body.phrase ?? ""),
    });
    return NextResponse.json(result);
  } catch (error) {
    const message =
      error instanceof Error ? error.message : "Failed to delete project";
    return NextResponse.json({ error: message }, { status: 400 });
  }
}
