import { auth } from "@clerk/nextjs/server";
import { NextResponse } from "next/server";
import { getAuthenticatedProjects } from "@/lib/projects/server";
import { getRuntimeUsageSummary } from "@/lib/utho/usage";

export async function GET() {
  const { userId } = await auth();

  if (!userId) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  try {
    const authProjects = await getAuthenticatedProjects();
    const projectCount = authProjects?.projects.length ?? 0;
    const usage = await getRuntimeUsageSummary(projectCount);

    if (!usage) {
      return NextResponse.json(
        { error: "Runtime host not configured" },
        { status: 404 },
      );
    }

    return NextResponse.json({ usage });
  } catch (error) {
    const message =
      error instanceof Error ? error.message : "Failed to load usage";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
