import { execSshCommandCapture } from "@/lib/runtime/ssh";

export type RuntimeLogLine = {
  timestamp: string | null;
  message: string;
  stream: "stdout" | "stderr";
};

function shellEscape(value: string) {
  return `'${value.replace(/'/g, `'\\''`)}'`;
}

/**
 * Fetch recent Docker container logs from the shared runtime host.
 * Uses `docker logs --timestamps` so we can show Vercel-style time columns.
 */
export async function fetchContainerRuntimeLogs(params: {
  containerName: string;
  tail?: number;
}): Promise<{ lines: RuntimeLogLine[]; raw: string }> {
  const tail = Math.min(Math.max(params.tail ?? 200, 20), 1000);
  const name = shellEscape(params.containerName);

  const { code, stdout, stderr } = await execSshCommandCapture(
    `docker logs --timestamps --tail ${tail} ${name} 2>&1`,
  );

  const raw = [stdout, stderr].filter(Boolean).join("\n").trim();

  if (code !== 0 && !raw) {
    throw new Error(
      `Failed to read container logs (exit ${code}). Is the container running?`,
    );
  }

  const lines: RuntimeLogLine[] = raw
    .split("\n")
    .filter((line) => line.trim().length > 0)
    .map((line) => {
      // docker --timestamps: 2026-07-17T06:28:23.123456789Z message
      const match = line.match(
        /^(\d{4}-\d{2}-\d{2}T[0-9:.+-]+Z)\s+(.*)$/,
      );
      if (match) {
        return {
          timestamp: match[1],
          message: match[2],
          stream: "stdout" as const,
        };
      }
      return {
        timestamp: null,
        message: line,
        stream: "stdout" as const,
      };
    });

  return { lines, raw };
}
