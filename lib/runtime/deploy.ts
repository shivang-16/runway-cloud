import { buildAutoDockerfileGeneratorScript } from "@/lib/runtime/dockerfile";
import { getRuntimeHostConfig } from "@/lib/runtime/config";
import {
  buildPublicAppUrl,
  ensureAppProxyRoute,
} from "@/lib/runtime/proxy";
import { execSshCommand, execSshScript, type SshLineHandler } from "@/lib/runtime/ssh";

export type RuntimeDeployParams = {
  slug: string;
  repoFullName: string;
  branch: string;
  githubToken: string;
  port: number;
  deploymentId: string;
  hasDockerfile: boolean;
  rootFiles: string[];
  onLine: SshLineHandler;
};

export type RuntimeDeployResult = {
  containerName: string;
  port: number;
  hostIp: string;
  liveUrl: string;
  hostname: string | null;
};

function shellEscape(value: string) {
  return `'${value.replace(/'/g, `'\\''`)}'`;
}

export async function ensureRuntimeHostReady(onLine: SshLineHandler) {
  const script = `
set -euo pipefail
if ! command -v docker >/dev/null 2>&1; then
  echo "Installing Docker..."
  # Prefer apt packages — get.docker.com may fail on older Ubuntu
  if apt-get update -qq && DEBIAN_FRONTEND=noninteractive apt-get install -y -qq docker.io docker-compose-v2 2>/dev/null; then
    systemctl enable docker || true
    systemctl start docker || true
  else
    curl -fsSL https://get.docker.com | sh
    systemctl enable docker
    systemctl start docker
  fi
else
  echo "Docker already installed"
fi
if ! command -v git >/dev/null 2>&1; then
  echo "Installing git..."
  apt-get update -qq && apt-get install -y git
fi
if ! command -v python3 >/dev/null 2>&1; then
  apt-get update -qq && apt-get install -y python3
fi
mkdir -p /var/runway/apps
docker info >/dev/null
echo "Runtime host ready"
`;

  const code = await execSshScript(script, { onLine });
  if (code !== 0) {
    throw new Error("Failed to prepare runtime host");
  }
}

function buildDockerfileWriteBlock(hasDockerfile: boolean): string {
  if (hasDockerfile) {
    return 'echo "Using repository Dockerfile"';
  }

  return `
echo "Auto-detecting stack and writing Dockerfile..."
${buildAutoDockerfileGeneratorScript()}
`.trim();
}

export function buildRuntimeDeployScript(params: RuntimeDeployParams): {
  script: string;
  env: Record<string, string>;
} {
  const containerName = `runway-${params.slug}`.replace(/[^a-zA-Z0-9-]/g, "-");
  const imageTag = `runway-${params.slug}:${params.deploymentId.slice(-8)}`;
  const appDir = `/var/runway/apps/${params.slug}`;

  const script = `
set -euo pipefail
APP_DIR=${shellEscape(appDir)}
CONTAINER=${shellEscape(containerName)}
IMAGE=${shellEscape(imageTag)}
PORT=${params.port}
BRANCH=${shellEscape(params.branch)}

echo "Stopping old container if present..."
docker stop "$CONTAINER" 2>/dev/null || true
docker rm "$CONTAINER" 2>/dev/null || true

echo "Preparing app directory $APP_DIR"
rm -rf "$APP_DIR"
mkdir -p "$APP_DIR"

REPO_URL="https://x-access-token:\${GITHUB_TOKEN}@github.com/\${REPO_FULL_NAME}.git"
echo "Cloning ${params.repoFullName}@${params.branch}"
git clone --depth 1 --branch "$BRANCH" "$REPO_URL" "$APP_DIR"
cd "$APP_DIR"

${buildDockerfileWriteBlock(params.hasDockerfile)}

echo "Building Docker image $IMAGE"
docker build -t "$IMAGE" .

echo "Starting container on port $PORT"
docker run -d \\
  --name "$CONTAINER" \\
  --restart unless-stopped \\
  -p "$PORT:3000" \\
  -e PORT=3000 \\
  -e HOSTNAME=0.0.0.0 \\
  "$IMAGE"

echo "Waiting for container to stay healthy..."
for i in 1 2 3 4 5 6; do
  STATUS=$(docker inspect -f '{{.State.Status}}' "$CONTAINER" 2>/dev/null || echo missing)
  EXIT=$(docker inspect -f '{{.State.ExitCode}}' "$CONTAINER" 2>/dev/null || echo 1)
  if [ "$STATUS" = "running" ]; then
    echo "Container is running"
    break
  fi
  if [ "$STATUS" = "exited" ] || [ "$STATUS" = "dead" ]; then
    echo "Container failed (status=$STATUS exit=$EXIT). Logs:"
    docker logs "$CONTAINER" 2>&1 | tail -n 40 || true
    exit 1
  fi
  # restarting loop — give it a moment, then fail with logs
  if [ "$i" -eq 6 ]; then
    echo "Container did not become healthy (status=$STATUS). Logs:"
    docker logs "$CONTAINER" 2>&1 | tail -n 40 || true
    exit 1
  fi
  sleep 2
done

docker ps --filter "name=$CONTAINER"
`;

  return {
    script,
    env: {
      GITHUB_TOKEN: params.githubToken,
      REPO_FULL_NAME: params.repoFullName,
    },
  };
}

export async function deployProjectToRuntimeHost(
  params: RuntimeDeployParams,
): Promise<RuntimeDeployResult> {
  const config = getRuntimeHostConfig();

  await ensureRuntimeHostReady(params.onLine);

  const { script, env } = buildRuntimeDeployScript(params);
  const code = await execSshScript(script, {
    env,
    onLine: params.onLine,
  });

  if (code !== 0) {
    throw new Error(`Remote deploy failed with exit code ${code}`);
  }

  const containerName = `runway-${params.slug}`.replace(/[^a-zA-Z0-9-]/g, "-");

  const verifyCode = await execSshCommand(
    `docker ps --filter name=${shellEscape(containerName)} --format '{{.Names}} {{.Status}}'`,
    params.onLine,
  );

  if (verifyCode !== 0) {
    throw new Error("Deployed container verification failed");
  }

  let liveUrl = `http://${config.hostIp}:${params.port}`;
  let hostname: string | null = null;

  if (config.baseDomain) {
    await params.onLine?.(
      `Configuring subdomain on ${config.baseDomain}...`,
      "stdout",
    );
    const route = await ensureAppProxyRoute({
      slug: params.slug,
      port: params.port,
      baseDomain: config.baseDomain,
      onLine: params.onLine,
    });
    hostname = route.hostname;
    liveUrl =
      buildPublicAppUrl(params.slug, config.baseDomain) ??
      `http://${route.hostname}`;
  }

  return {
    containerName,
    port: params.port,
    hostIp: config.hostIp,
    liveUrl,
    hostname,
  };
}
