import { auth } from "@clerk/nextjs/server";
import { NextResponse } from "next/server";
import { getDeploymentById } from "@/lib/deploy/pipeline";

type RouteContext = {
  params: Promise<{ deploymentId: string }>;
};

export async function GET(_request: Request, context: RouteContext) {
  const { userId } = await auth();

  if (!userId) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const { deploymentId } = await context.params;
  const deployment = await getDeploymentById(deploymentId, userId);

  if (!deployment) {
    return NextResponse.json({ error: "Deployment not found" }, { status: 404 });
  }

  return NextResponse.json({ deployment });
}
