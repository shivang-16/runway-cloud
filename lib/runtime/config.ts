export type RuntimeHostConfig = {
  cloudId: string;
  hostIp: string;
  hostname: string;
  dcSlug: string;
  region: string;
  sshUser: string;
  sshPort: number;
  sshPrivateKey: string | null;
  sshPublicKey: string | null;
  /** e.g. runway.shivangyadav.com — apps become {slug}.{baseDomain} */
  baseDomain: string | null;
};

function requireEnv(name: string): string {
  const value = process.env[name];

  if (!value) {
    throw new Error(`${name} is not configured in .env.local`);
  }

  return value;
}

export function getRuntimeHostConfig(): RuntimeHostConfig {
  return {
    cloudId: requireEnv("RUNWAY_RUNTIME_CLOUD_ID"),
    hostIp: requireEnv("RUNWAY_RUNTIME_HOST_IP"),
    hostname: process.env.RUNWAY_RUNTIME_HOSTNAME ?? "",
    dcSlug: process.env.RUNWAY_RUNTIME_DC_SLUG ?? "inbangalore",
    region: process.env.RUNWAY_RUNTIME_REGION ?? "Bangalore",
    sshUser: process.env.RUNWAY_RUNTIME_SSH_USER ?? "root",
    sshPort: Number(process.env.RUNWAY_RUNTIME_SSH_PORT ?? 22),
    sshPrivateKey: process.env.SSH_PRIVATE_KEY ?? null,
    sshPublicKey: process.env.SSH_PUBLIC_KEY ?? null,
    baseDomain: process.env.RUNWAY_BASE_DOMAIN?.trim() || null,
  };
}

export function hasRuntimeHostConfig(): boolean {
  return Boolean(
    process.env.RUNWAY_RUNTIME_CLOUD_ID && process.env.RUNWAY_RUNTIME_HOST_IP,
  );
}
