import { buildAutoDockerfileGeneratorScript } from "@/lib/runtime/dockerfile";
import { getRuntimeHostConfig } from "@/lib/runtime/config";
import {
  buildAppProxyRouteScript,
  buildPublicAppUrl,
} from "@/lib/runtime/proxy";
import {
  execSshScriptWithRetry,
  type SshLineHandler,
} from "@/lib/runtime/ssh";

export type RuntimeDeployParams = {
  slug: string;
  repoFullName: string;
  branch: string;
  githubToken: string;
  /** Host port published on the VM (nginx → this) */
  port: number;
  /** Port the process listens on inside the container */
  appPort: number;
  /** How appPort was chosen (for logs / remote EXPOSE fallback) */
  appPortSource?: "settings" | "expose" | "env" | "default";
  deploymentId: string;
  hasDockerfile: boolean;
  rootFiles: string[];
  rootDirectory?: string;
  envVars?: Array<{ key: string; value: string }>;
  buildCommand?: string;
  installCommand?: string;
  onLine: SshLineHandler;
};

export type RuntimeDeployResult = {
  containerName: string;
  port: number;
  appPort: number;
  hostIp: string;
  liveUrl: string;
  hostname: string | null;
};

function shellEscape(value: string) {
  return `'${value.replace(/'/g, `'\\''`)}'`;
}

function normalizeRootDirectory(value?: string) {
  const raw = (value ?? "./").trim() || "./";
  const cleaned = raw
    .replace(/\\/g, "/")
    .replace(/^\.\//, "")
    .replace(/^\/+/, "")
    .replace(/\/+$/, "");
  if (!cleaned || cleaned === ".") return "";
  if (cleaned.includes("..")) {
    throw new Error("Root directory cannot contain '..'");
  }
  return cleaned;
}

/** Bash fragment: ensure docker/git/python are present (no set -e wrapper). */
export function buildRuntimeHostReadyScript(): string {
  return `
if ! command -v docker >/dev/null 2>&1; then
  echo "Installing Docker..."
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
`.trim();
}

export async function ensureRuntimeHostReady(onLine: SshLineHandler) {
  const code = await execSshScriptWithRetry(
    `set -euo pipefail\n${buildRuntimeHostReadyScript()}`,
    {
      onLine,
      attempts: 5,
      delayMs: 3000,
    },
  );
  if (code !== 0) {
    throw new Error(
      "Failed to prepare runtime host (SSH connection to the VM kept resetting). Wait ~30s and redeploy.",
    );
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

function buildDockerEnvFlags(
  envVars?: Array<{ key: string; value: string }>,
) {
  if (!envVars?.length) return "";

  return envVars
    .filter((item) => /^[A-Za-z_][A-Za-z0-9_]*$/.test(item.key))
    .map((item) => `-e ${shellEscape(`${item.key}=${item.value}`)}`)
    .join(" \\\n  ");
}

function buildEnvFileContents(
  envVars?: Array<{ key: string; value: string }>,
) {
  if (!envVars?.length) return "";
  return envVars
    .filter((item) => /^[A-Za-z_][A-Za-z0-9_]*$/.test(item.key))
    .map((item) => `${item.key}=${item.value.replace(/\n/g, "\\n")}`)
    .join("\n");
}

function buildDockerfileEnvInjectBlock(
  envVars?: Array<{ key: string; value: string }>,
) {
  if (!envVars?.length) return "";

  // Escape for Dockerfile ENV "KEY=value" lines (build-time NEXT_PUBLIC_* etc.)
  const lines = envVars
    .filter((item) => /^[A-Za-z_][A-Za-z0-9_]*$/.test(item.key))
    .map((item) => {
      const escaped = item.value
        .replace(/\\/g, "\\\\")
        .replace(/"/g, '\\"')
        .replace(/\$/g, "\\$");
      return `ENV ${item.key}="${escaped}"`;
    });

  if (!lines.length) return "";

  return `
echo "Injecting ${lines.length} env vars into Dockerfile for build..."
python3 - <<'PY'
from pathlib import Path
path = Path("Dockerfile")
text = path.read_text()
inject = """
${lines.join("\n")}
""".strip() + "\\n"
# Insert ENV block before the first RUN that looks like a build step
markers = (
    "RUN pnpm exec turbo",
    "RUN pnpm run build",
    "RUN pnpm --filter",
    "RUN npm run build",
    "RUN yarn build",
    "RUN npx next build",
)
idx = -1
for marker in markers:
    pos = text.find(marker)
    if pos != -1 and (idx == -1 or pos < idx):
        idx = pos
if idx == -1:
    # Fallback: append before EXPOSE
    pos = text.find("EXPOSE ")
    idx = pos if pos != -1 else len(text)
path.write_text(text[:idx] + inject + "\\n" + text[idx:])
print("Dockerfile env inject done")
PY
`.trim();
}

export function buildRuntimeDeployScript(
  params: RuntimeDeployParams & { baseDomain?: string | null },
): {
  script: string;
  env: Record<string, string>;
  hostname: string | null;
} {
  const containerName = `runway-${params.slug}`.replace(/[^a-zA-Z0-9-]/g, "-");
  const imageTag = `runway-${params.slug}:${params.deploymentId.slice(-8)}`;
  const appDir = `/var/runway/apps/${params.slug}`;
  const rootDirectory = normalizeRootDirectory(params.rootDirectory);
  const dockerEnvFlags = buildDockerEnvFlags(params.envVars);
  const envFileContents = buildEnvFileContents(params.envVars);
  const envCount = params.envVars?.length ?? 0;
  const envFileBlock =
    envCount > 0
      ? `
echo "Writing ${envCount} environment variables for build/runtime..."
cat > .env <<'RUNWAY_ENV'
${envFileContents}
RUNWAY_ENV
cp .env .env.production
# Also place .env in package dir for Next.js monorepos (apps/web etc.)
if [ -n "$ROOT_DIR" ] && [ -d "$ROOT_DIR" ]; then
  cp .env "$ROOT_DIR/.env"
  cp .env "$ROOT_DIR/.env.production"
  echo "Copied .env into $ROOT_DIR"
fi
if [ -f .runway-package-filter ]; then
  PKG=$(cat .runway-package-filter)
  for dir in "apps/$PKG" "packages/$PKG"; do
    if [ -d "$dir" ]; then
      cp .env "$dir/.env"
      cp .env "$dir/.env.production"
      echo "Copied .env into $dir"
    fi
  done
fi
`
      : `
echo "No environment variables configured for this project"
`;

  const dockerfileEnvInject =
    envCount > 0 ? buildDockerfileEnvInjectBlock(params.envVars) : "";

  const proxy =
    params.baseDomain != null && params.baseDomain.trim() !== ""
      ? buildAppProxyRouteScript({
          slug: params.slug,
          port: params.port,
          baseDomain: params.baseDomain.trim(),
          // Deploy may bump $PORT if the preferred host port is taken.
          portRef: "$PORT",
        })
      : null;

  const script = `
set -euo pipefail

echo "Preparing runtime host..."
${buildRuntimeHostReadyScript()}

APP_DIR=${shellEscape(appDir)}
CONTAINER=${shellEscape(containerName)}
IMAGE=${shellEscape(imageTag)}
PORT=${params.port}
APP_PORT=${params.appPort}
APP_PORT_SOURCE=${shellEscape(params.appPortSource ?? "default")}
BRANCH=${shellEscape(params.branch)}
ROOT_DIR=${shellEscape(rootDirectory)}

echo "Host port $PORT → container port $APP_PORT ($APP_PORT_SOURCE)"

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

if [ -n "$ROOT_DIR" ]; then
  echo "Using root directory: $ROOT_DIR"
  if [ ! -d "$ROOT_DIR" ]; then
    echo "Root directory not found: $ROOT_DIR"
    exit 1
  fi
  # Turbo/pnpm monorepos must install from the repo root. Treat ROOT_DIR as the
  # package to filter (e.g. apps/web → web) instead of narrowing the build context.
  if [ -f pnpm-workspace.yaml ] || [ -f turbo.json ] || [ -f nx.json ] || [ -f lerna.json ]; then
    PKG_FILTER=$(basename "$ROOT_DIR")
    echo "Monorepo at repo root — keeping context here, package filter: $PKG_FILTER"
    printf '%s' "$PKG_FILTER" > .runway-package-filter
  else
    cd "$ROOT_DIR"
  fi
fi

${envFileBlock}

${buildDockerfileWriteBlock(params.hasDockerfile)}

${dockerfileEnvInject}

# If control plane used the default, prefer Dockerfile EXPOSE on the host
if [ "$APP_PORT_SOURCE" = "default" ] && [ -f Dockerfile ]; then
  DETECTED=$(grep -E '^[[:space:]]*EXPOSE[[:space:]]+' Dockerfile | tail -n 1 | awk '{print $2}' | cut -d/ -f1 || true)
  if [ -n "$DETECTED" ]; then
    case "$DETECTED" in
      ''|*[!0-9]*) ;;
      *)
        if [ "$DETECTED" -ge 1 ] && [ "$DETECTED" -le 65535 ] && [ "$DETECTED" != "$APP_PORT" ]; then
          echo "Dockerfile EXPOSE $DETECTED — using as container port"
          APP_PORT="$DETECTED"
        fi
        ;;
    esac
  fi
fi

echo "Building Docker image $IMAGE"
docker build -t "$IMAGE" .

# Prefer the control-plane port; if it's busy on the host, walk upward.
runway_host_port_busy() {
  local p="$1"
  if docker ps --format '{{.Ports}}' 2>/dev/null | grep -Eq "(^|[\\s:])\${p}->|0\\.0\\.0\\.0:\${p}->|:::\${p}->|\\[::\\]:\${p}->"; then
    return 0
  fi
  if command -v ss >/dev/null 2>&1; then
    if ss -ltn 2>/dev/null | awk '{print $4}' | grep -Eq "[:.]\${p}$"; then
      return 0
    fi
  elif command -v netstat >/dev/null 2>&1; then
    if netstat -ltn 2>/dev/null | awk '{print $4}' | grep -Eq "[:.]\${p}$"; then
      return 0
    fi
  fi
  return 1
}

PREFERRED_PORT="$PORT"
for offset in $(seq 0 40); do
  CANDIDATE=$((PREFERRED_PORT + offset))
  if [ "$CANDIDATE" -gt 65535 ]; then
    echo "No free host port found near $PREFERRED_PORT"
    exit 1
  fi
  if runway_host_port_busy "$CANDIDATE"; then
    echo "Host port $CANDIDATE is already allocated — trying next..."
    continue
  fi
  PORT="$CANDIDATE"
  break
done

if [ "$PORT" != "$PREFERRED_PORT" ]; then
  echo "Preferred host port $PREFERRED_PORT was busy — using $PORT instead"
else
  echo "Host port $PORT is free"
fi

echo "Starting container on host port $PORT → container $APP_PORT"
ENV_FILE_ARGS=""
if [ -f "$APP_DIR/.env" ]; then
  ENV_FILE_ARGS="--env-file $APP_DIR/.env"
elif [ -f .env ]; then
  ENV_FILE_ARGS="--env-file $(pwd)/.env"
fi

# Race-safe: if bind still fails, bump port and retry (don't fail the deploy).
STARTED=0
for try in $(seq 1 25); do
  docker rm -f "$CONTAINER" >/dev/null 2>&1 || true
  RUN_OUT=$(docker run -d \\
    --name "$CONTAINER" \\
    --restart unless-stopped \\
    -p "$PORT:$APP_PORT" \\
    -e HOSTNAME=0.0.0.0 \\
    $ENV_FILE_ARGS \\
    ${dockerEnvFlags ? `${dockerEnvFlags} \\\n    ` : ""}-e PORT="$APP_PORT" \\
    "$IMAGE" 2>&1) && {
    echo "$RUN_OUT"
    STARTED=1
    break
  }
  echo "$RUN_OUT"
  if echo "$RUN_OUT" | grep -qiE 'port is already allocated|address already in use|bind'; then
    PORT=$((PORT + 1))
    echo "Port bind raced — retrying with host port $PORT..."
    continue
  fi
  echo "docker run failed (not a port conflict)"
  exit 125
done

if [ "$STARTED" != "1" ]; then
  echo "Failed to start container after trying alternate host ports"
  exit 125
fi

echo "RUNWAY_ALLOCATED_PORT=$PORT"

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
  if [ "$i" -eq 6 ]; then
    echo "Container did not become healthy (status=$STATUS). Logs:"
    docker logs "$CONTAINER" 2>&1 | tail -n 40 || true
    exit 1
  fi
  sleep 2
done

docker ps --filter "name=$CONTAINER"

${
  proxy
    ? `
echo "Configuring subdomain proxy..."
${proxy.script}
`
    : ""
}

echo "Deploy complete"
`;

  return {
    script,
    env: {
      GITHUB_TOKEN: params.githubToken,
      REPO_FULL_NAME: params.repoFullName,
    },
    hostname: proxy?.hostname ?? null,
  };
}

export async function deployProjectToRuntimeHost(
  params: RuntimeDeployParams,
): Promise<RuntimeDeployResult> {
  const config = getRuntimeHostConfig();
  const containerName = `runway-${params.slug}`.replace(/[^a-zA-Z0-9-]/g, "-");

  // One SSH session: host ready + clone/build/run + nginx proxy.
  // Avoids sshd MaxStartups resets from rapid back-to-back connections.
  const { script, env, hostname } = buildRuntimeDeployScript({
    ...params,
    baseDomain: config.baseDomain,
  });

  let allocatedPort = params.port;

  const code = await execSshScriptWithRetry(script, {
    env,
    onLine: async (line, stream) => {
      const match = line.match(/^RUNWAY_ALLOCATED_PORT=(\d+)\s*$/);
      if (match) {
        allocatedPort = Number(match[1]);
      }
      await params.onLine(line, stream);
    },
    attempts: 4,
    delayMs: 4000,
    // Only reconnect on SSH transport failures — don't rebuild after a real script error.
    retryExitCodes: [255],
  });

  if (code !== 0) {
    throw new Error(
      code === 255
        ? "SSH connection to the runtime host reset during deploy. Wait ~30s and redeploy."
        : `Remote deploy failed with exit code ${code}`,
    );
  }

  const liveUrl =
    (config.baseDomain
      ? buildPublicAppUrl(params.slug, config.baseDomain)
      : null) ?? `http://${config.hostIp}:${allocatedPort}`;

  return {
    containerName,
    port: allocatedPort,
    appPort: params.appPort,
    hostIp: config.hostIp,
    liveUrl,
    hostname,
  };
}
