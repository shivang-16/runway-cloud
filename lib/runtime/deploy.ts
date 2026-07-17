import { buildGeneratedDockerfile } from "@/lib/runtime/dockerfile";
import { getRuntimeHostConfig } from "@/lib/runtime/config";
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

function shellEscape(value: string) {
  return `'${value.replace(/'/g, `'\\''`)}'`;
}

export async function ensureRuntimeHostReady(onLine: SshLineHandler) {
  const script = `
set -euo pipefail
if ! command -v docker >/dev/null 2>&1; then
  echo "Installing Docker..."
  curl -fsSL https://get.docker.com | sh
  systemctl enable docker
  systemctl start docker
else
  echo "Docker already installed"
fi
if ! command -v git >/dev/null 2>&1; then
  echo "Installing git..."
  apt-get update -qq && apt-get install -y git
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

export function buildRuntimeDeployScript(params: RuntimeDeployParams): {
  script: string;
  env: Record<string, string>;
} {
  const containerName = `runway-${params.slug}`.replace(/[^a-zA-Z0-9-]/g, "-");
  const imageTag = `runway-${params.slug}:${params.deploymentId.slice(-8)}`;
  const appDir = `/var/runway/apps/${params.slug}`;
  const generatedDockerfile = params.hasDockerfile
    ? ""
    : buildGeneratedDockerfile(params.rootFiles);

  const dockerfileBlock = params.hasDockerfile
    ? 'echo "Using repository Dockerfile"'
    : `cat > Dockerfile <<'RUNWAY_DOCKERFILE'\n${generatedDockerfile}\nRUNWAY_DOCKERFILE`;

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

${dockerfileBlock}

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

echo "Container $CONTAINER is running"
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
): Promise<{ containerName: string; port: number; hostIp: string }> {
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
    `docker ps --filter name=${shellEscape(containerName)} --format '{{.Names}}'`,
    params.onLine,
  );

  if (verifyCode !== 0) {
    throw new Error("Deployed container verification failed");
  }

  return {
    containerName,
    port: params.port,
    hostIp: config.hostIp,
  };
}
