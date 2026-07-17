import {
  execSshScriptWithRetry,
  type SshLineHandler,
} from "@/lib/runtime/ssh";

function shellEscape(value: string) {
  return `'${value.replace(/'/g, `'\\''`)}'`;
}

/** DNS-safe subdomain label from project slug (max 63 chars). */
export function toAppSubdomain(slug: string): string {
  const cleaned = slug
    .toLowerCase()
    .replace(/[^a-z0-9-]/g, "-")
    .replace(/-+/g, "-")
    .replace(/^-+|-+$/g, "");

  return (cleaned || "app").slice(0, 63);
}

export function buildPublicAppUrl(slug: string, baseDomain?: string | null) {
  const domain = (baseDomain ?? process.env.RUNWAY_BASE_DOMAIN ?? "")
    .trim()
    .replace(/^\.+|\.+$/g, "");

  if (!domain) return null;

  const sub = toAppSubdomain(slug);
  return `http://${sub}.${domain}`;
}

/** Bash fragment: install nginx (if needed) and write the app vhost. */
export function buildAppProxyRouteScript(params: {
  slug: string;
  port: number;
  baseDomain: string;
  /**
   * Upstream port expression written into nginx config.
   * Use "$PORT" when the deploy script may reassign the host port at runtime.
   */
  portRef?: string;
}): { script: string; subdomain: string; hostname: string } {
  const subdomain = toAppSubdomain(params.slug);
  const hostname = `${subdomain}.${params.baseDomain}`;
  const confName = `runway-${subdomain}.conf`;
  const upstreamPort = params.portRef ?? String(params.port);

  const script = `
export DEBIAN_FRONTEND=noninteractive

if ! command -v nginx >/dev/null 2>&1; then
  echo "Installing nginx..."
  apt-get update -qq
  apt-get install -y -qq nginx
fi

# Long subdomains need a larger hash bucket
if ! grep -q 'server_names_hash_bucket_size' /etc/nginx/nginx.conf; then
  sed -i '/http {/a\\tserver_names_hash_bucket_size 128;' /etc/nginx/nginx.conf
fi

mkdir -p /etc/nginx/sites-available /etc/nginx/sites-enabled /var/runway/proxy

# Default catch-all for the base domain (landing / unknown hosts)
if [ ! -f /etc/nginx/sites-available/runway-default.conf ]; then
  cat > /etc/nginx/sites-available/runway-default.conf <<'NGINX'
server {
    listen 80 default_server;
    listen [::]:80 default_server;
    server_name _;

    location / {
        return 200 'Runway runtime host is online.\\n';
        add_header Content-Type text/plain;
    }
}
NGINX
  ln -sfn /etc/nginx/sites-available/runway-default.conf /etc/nginx/sites-enabled/runway-default.conf
  rm -f /etc/nginx/sites-enabled/default
fi

cat > /etc/nginx/sites-available/${shellEscape(confName)} <<NGINX
server {
    listen 80;
    listen [::]:80;
    server_name ${hostname};

    client_max_body_size 50m;

    location / {
        proxy_pass http://127.0.0.1:${upstreamPort};
        proxy_http_version 1.1;
        proxy_set_header Host \\$host;
        proxy_set_header X-Real-IP \\$remote_addr;
        proxy_set_header X-Forwarded-For \\$proxy_add_x_forwarded_for;
        proxy_set_header X-Forwarded-Proto \\$scheme;
        proxy_set_header Upgrade \\$http_upgrade;
        proxy_set_header Connection "upgrade";
        proxy_read_timeout 300s;
    }
}
NGINX

ln -sfn /etc/nginx/sites-available/${shellEscape(confName)} /etc/nginx/sites-enabled/${shellEscape(confName)}

nginx -t
systemctl reload nginx || systemctl restart nginx
echo "Proxy ready: http://${hostname} -> 127.0.0.1:${upstreamPort}"
`.trim();

  return { script, subdomain, hostname };
}

/**
 * Ensure nginx is installed and write a per-app vhost:
 *   {subdomain}.{baseDomain} → 127.0.0.1:{port}
 */
export async function ensureAppProxyRoute(params: {
  slug: string;
  port: number;
  baseDomain: string;
  onLine?: SshLineHandler;
}): Promise<{ subdomain: string; hostname: string }> {
  const { script, subdomain, hostname } = buildAppProxyRouteScript(params);

  const code = await execSshScriptWithRetry(
    `set -euo pipefail\n${script}`,
    {
      onLine: params.onLine,
      attempts: 4,
      delayMs: 2500,
    },
  );
  if (code !== 0) {
    throw new Error(`Failed to configure nginx proxy for ${hostname}`);
  }

  return { subdomain, hostname };
}
