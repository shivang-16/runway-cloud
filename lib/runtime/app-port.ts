const DEFAULT_APP_PORT = 3000;

/** Parse EXPOSE lines from a Dockerfile (TCP ports only). */
export function parseExposePorts(dockerfile: string | null | undefined): number[] {
  if (!dockerfile) return [];

  const ports: number[] = [];
  for (const line of dockerfile.split(/\r?\n/)) {
    const trimmed = line.trim();
    if (!trimmed || trimmed.startsWith("#")) continue;
    // EXPOSE 4000 | EXPOSE 4000/tcp | EXPOSE 80 443
    const match = /^EXPOSE\s+(.+)$/i.exec(trimmed);
    if (!match) continue;
    for (const part of match[1].split(/\s+/)) {
      const portStr = part.split("/")[0];
      const port = Number(portStr);
      if (Number.isInteger(port) && port >= 1 && port <= 65535) {
        ports.push(port);
      }
    }
  }
  return ports;
}

export function parsePortFromEnvVars(
  envVars?: Array<{ key: string; value?: string }> | null,
): number | null {
  if (!envVars?.length) return null;
  const hit = envVars.find((e) => e.key === "PORT");
  if (!hit?.value) return null;
  const port = Number(String(hit.value).trim());
  if (!Number.isInteger(port) || port < 1 || port > 65535) return null;
  return port;
}

/**
 * Resolve the port the process listens on *inside* the container.
 * Priority (Railway-style):
 * 1. Explicit project setting (appPort)
 * 2. Dockerfile EXPOSE (last exposed port)
 * 3. PORT env var on the project
 * 4. Default 3000
 */
export function resolveAppPort(input: {
  appPort?: number | null;
  dockerfilePreview?: string | null;
  envVars?: Array<{ key: string; value?: string }> | null;
}): { port: number; source: "settings" | "expose" | "env" | "default" } {
  if (
    input.appPort != null &&
    Number.isInteger(input.appPort) &&
    input.appPort >= 1 &&
    input.appPort <= 65535
  ) {
    return { port: input.appPort, source: "settings" };
  }

  const exposed = parseExposePorts(input.dockerfilePreview);
  if (exposed.length > 0) {
    return { port: exposed[exposed.length - 1]!, source: "expose" };
  }

  const fromEnv = parsePortFromEnvVars(input.envVars);
  if (fromEnv != null) {
    return { port: fromEnv, source: "env" };
  }

  return { port: DEFAULT_APP_PORT, source: "default" };
}

export { DEFAULT_APP_PORT };
