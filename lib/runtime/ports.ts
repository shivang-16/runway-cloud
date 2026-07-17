import { Project } from "@/models/project";

const BASE_PORT = Number(process.env.RUNWAY_RUNTIME_BASE_PORT ?? 3001);
const MAX_PORT = Number(process.env.RUNWAY_RUNTIME_MAX_PORT ?? 3999);

/**
 * Pick a host port for a project.
 * Reuses the project's existing port when still free in the DB; otherwise
 * allocates the lowest free port in [BASE_PORT, MAX_PORT].
 * The remote deploy script also re-checks the live host and may bump further
 * if something outside Mongo is holding the port.
 */
export async function resolveProjectPort(
  projectId: string,
  existingPort?: number | null,
): Promise<number> {
  const used = await Project.find({
    _id: { $ne: projectId },
    containerPort: { $gte: BASE_PORT, $lte: MAX_PORT },
  })
    .select("containerPort")
    .lean();

  const taken = new Set(
    used
      .map((p) => p.containerPort)
      .filter((p): p is number => typeof p === "number"),
  );

  if (
    existingPort &&
    existingPort >= BASE_PORT &&
    existingPort <= MAX_PORT &&
    !taken.has(existingPort)
  ) {
    return existingPort;
  }

  for (let port = BASE_PORT; port <= MAX_PORT; port++) {
    if (!taken.has(port)) return port;
  }

  throw new Error(
    `No free host ports left between ${BASE_PORT} and ${MAX_PORT}`,
  );
}
