import { Project } from "@/models/project";

const BASE_PORT = Number(process.env.RUNWAY_RUNTIME_BASE_PORT ?? 3001);

export async function resolveProjectPort(
  projectId: string,
  existingPort?: number | null,
): Promise<number> {
  if (existingPort && existingPort >= BASE_PORT) {
    return existingPort;
  }

  const projects = await Project.find({
    containerPort: { $gte: BASE_PORT },
  })
    .sort({ containerPort: -1 })
    .limit(1)
    .lean();

  const highest = projects[0]?.containerPort ?? BASE_PORT - 1;
  return highest + 1;
}
