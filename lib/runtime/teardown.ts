import {
  execSshScriptWithRetry,
  type SshLineHandler,
} from "@/lib/runtime/ssh";
import { toAppSubdomain } from "@/lib/runtime/proxy";

function shellEscape(value: string) {
  return `'${value.replace(/'/g, `'\\''`)}'`;
}

/**
 * Tear down a project's runtime resources on the shared Utho host:
 * Docker container/images, nginx vhost, and cloned app directory.
 */
export async function removeAppFromRuntimeHost(params: {
  slug: string;
  containerName?: string | null;
  onLine?: SshLineHandler;
}): Promise<void> {
  const containerName =
    (params.containerName || `runway-${params.slug}`).replace(
      /[^a-zA-Z0-9-]/g,
      "-",
    );
  const subdomain = toAppSubdomain(params.slug);
  const confName = `runway-${subdomain}.conf`;
  const appDir = `/var/runway/apps/${params.slug}`;
  const imageRepo = `runway-${params.slug}`.replace(/[^a-zA-Z0-9-]/g, "-");

  // NOTE: avoid `set -e` + `while read` pipelines (EOF makes pipefail exit 1).
  const script = `
set -uo pipefail
CONTAINER=${shellEscape(containerName)}
SLUG=${shellEscape(params.slug)}
CONF=${shellEscape(confName)}
APP_DIR=${shellEscape(appDir)}
IMAGE_REPO=${shellEscape(imageRepo)}

echo "Stopping/removing container $CONTAINER..."
docker stop "$CONTAINER" 2>/dev/null || true
docker rm -f "$CONTAINER" 2>/dev/null || true

# Also catch any container named around this slug
docker ps -a --format '{{.Names}}' | while read -r n; do
  case "$n" in
    *"$SLUG"*)
      echo "Removing related container $n"
      docker stop "$n" 2>/dev/null || true
      docker rm -f "$n" 2>/dev/null || true
      ;;
  esac
done || true

echo "Removing Docker images for $IMAGE_REPO..."
docker images --format '{{.Repository}} {{.ID}}' | while read -r repo id; do
  if [ "$repo" = "$IMAGE_REPO" ]; then
    echo "Removing image $repo ($id)"
    docker rmi -f "$id" 2>/dev/null || true
  fi
done || true

echo "Removing nginx vhost $CONF..."
rm -f "/etc/nginx/sites-enabled/$CONF" "/etc/nginx/sites-available/$CONF"
if command -v nginx >/dev/null 2>&1; then
  if nginx -t 2>/dev/null; then
    systemctl reload nginx 2>/dev/null || systemctl restart nginx 2>/dev/null || true
  fi
fi

echo "Removing app directory $APP_DIR..."
rm -rf "$APP_DIR"

# Verify container is gone
if docker ps -a --format '{{.Names}}' | grep -qx "$CONTAINER"; then
  echo "ERROR: container $CONTAINER still present after cleanup"
  exit 1
fi

echo "Runtime cleanup complete for $SLUG"
exit 0
`.trim();

  const code = await execSshScriptWithRetry(script, {
    onLine: params.onLine,
    attempts: 4,
    delayMs: 2500,
  });
  if (code !== 0) {
    throw new Error(
      `Failed to remove runtime resources for ${params.slug} (exit ${code})`,
    );
  }
}
