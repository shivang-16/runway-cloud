import type {
  UthoCloudDetail,
  UthoDeployParams,
  UthoDeployPayload,
  UthoDeployResult,
  UthoPlan,
} from "@/lib/utho/types";

const UTHO_API_BASE = "https://api.utho.com/v2";

function asRecord(value: unknown): Record<string, unknown> | null {
  return typeof value === "object" && value !== null
    ? (value as Record<string, unknown>)
    : null;
}

function pickCloudId(obj: Record<string, unknown>): string | null {
  for (const key of ["cloudid", "cloud_id", "id", "ID"] as const) {
    const value = obj[key];

    if (value !== undefined && value !== null && value !== "") {
      return String(value);
    }
  }

  return null;
}

function extractCloudId(result: unknown): string | null {
  const root = asRecord(result);
  if (!root) return null;

  const topLevel = pickCloudId(root);
  if (topLevel) return topLevel;

  const cloud = root.cloud;
  if (Array.isArray(cloud) && cloud.length > 0) {
    const first = asRecord(cloud[0]);
    if (first) {
      const nested = pickCloudId(first);
      if (nested) return nested;
    }
  }

  const data = asRecord(root.data);
  if (data) {
    const fromData = pickCloudId(data);
    if (fromData) return fromData;
  }

  return null;
}

function getMinDiskSizeGb() {
  const configured = Number(process.env.UTHO_DISK_SIZE ?? 20);
  return Number.isFinite(configured) && configured > 0 ? configured : 20;
}

export function resolveDiskSizeGb(plan: UthoPlan, requested?: number): number {
  const minDisk = requested ?? getMinDiskSizeGb();
  const planDisk = Number(plan.disk);

  if (Number.isFinite(planDisk) && planDisk >= minDisk) {
    return planDisk;
  }

  return minDisk;
}

export function buildUthoDeployPayload(
  params: UthoDeployParams & { planId: string; plan: UthoPlan },
): UthoDeployPayload {
  const dcslug = params.dcslug ?? process.env.UTHO_DC_SLUG ?? "inbangalore";
  const image = params.image ?? process.env.UTHO_IMAGE ?? "ubuntu-22.04-x86_64";
  const billingcycle =
    params.billingcycle ?? process.env.UTHO_BILLING_CYCLE ?? "hourly";
  const diskSizeGb = resolveDiskSizeGb(params.plan, params.diskSizeGb);
  const planDisk = Number(params.plan.disk);
  const needsExplicitDisk =
    !Number.isFinite(planDisk) || planDisk < diskSizeGb;

  const payload: UthoDeployPayload = {
    dcslug,
    image,
    planid: params.planId,
    billingcycle,
    enable_publicip: process.env.UTHO_ENABLE_PUBLIC_IP ?? "1",
    auth: process.env.UTHO_AUTH_METHOD ?? "password",
    firewall: process.env.UTHO_FIREWALL_ID ?? "0",
    cloud: [{ hostname: params.hostname }],
  };

  if (needsExplicitDisk) {
    payload.disksize = String(diskSizeGb);
  }

  return payload;
}

function pickSmallestPlan(plans: UthoPlan[]): UthoPlan {
  return [...plans].sort((a, b) => {
    if (a.price !== b.price) return a.price - b.price;

    const ramDiff = Number(a.ram) - Number(b.ram);
    if (ramDiff !== 0) return ramDiff;

    return Number(a.cpu) - Number(b.cpu);
  })[0];
}

function extractIpFromRecord(record: Record<string, unknown>): string | null {
  for (const key of ["ip", "mainip", "ipv4"] as const) {
    const value = record[key];
    if (typeof value === "string" && value) return value;
  }

  const v4 = asRecord(record.v4);
  if (v4 && typeof v4.ip_address === "string" && v4.ip_address) {
    return v4.ip_address;
  }

  const networks = asRecord(record.networks);
  const publicNet = networks ? asRecord(networks.public) : null;
  const publicV4 = publicNet?.v4;

  if (Array.isArray(publicV4)) {
    for (const item of publicV4) {
      const entry = asRecord(item);
      if (entry && typeof entry.ip_address === "string" && entry.ip_address) {
        return entry.ip_address;
      }
    }
  } else {
    const v4Record = asRecord(publicV4);
    if (
      v4Record &&
      typeof v4Record.ip_address === "string" &&
      v4Record.ip_address
    ) {
      return v4Record.ip_address;
    }
  }

  return null;
}

function sleep(ms: number) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

function assertUthoSuccess(result: Record<string, unknown>) {
  const status = result.status;

  if (typeof status === "string" && status !== "" && status !== "success") {
    const message =
      typeof result.message === "string"
        ? result.message
        : `Utho API returned status: ${status}`;

    throw new Error(message);
  }
}

function getApiKey() {
  const key = process.env.UTHO_CLOUD_API_KEY;

  if (!key) {
    throw new Error(
      "UTHO_CLOUD_API_KEY is not configured. Add it to .env.local",
    );
  }

  return key;
}

async function uthoRequest<T>(
  path: string,
  options: RequestInit = {},
): Promise<T> {
  const response = await fetch(`${UTHO_API_BASE}${path}`, {
    ...options,
    headers: {
      Authorization: `Bearer ${getApiKey()}`,
      "Content-Type": "application/json",
      ...(options.headers ?? {}),
    },
  });

  const data = await response.json().catch(() => ({}));

  if (!response.ok) {
    const message =
      typeof data === "object" &&
      data !== null &&
      "error" in data &&
      typeof data.error === "string"
        ? data.error
        : `Utho API error (${response.status})`;

    throw new Error(message);
  }

  return data as T;
}

function parseUthoPlans(result: Record<string, unknown>): UthoPlan[] {
  const plans = result.plans;
  if (!Array.isArray(plans)) return [];

  return plans.flatMap((item) => {
    const record = asRecord(item);
    if (!record) return [];

    const id = record.id;
    if (id === undefined || id === null || id === "") return [];

    return [
      {
        id: String(id),
        slug: typeof record.slug === "string" ? record.slug : "unknown",
        cpu: String(record.cpu ?? ""),
        ram: String(record.ram ?? ""),
        disk: String(record.disk ?? ""),
        price: Number(record.price ?? 0),
      },
    ];
  });
}

export async function listUthoPlans(dcslug?: string): Promise<UthoPlan[]> {
  const path = dcslug ? `/cloud/plans/${dcslug}` : "/cloud/plans";
  const result = await uthoRequest<Record<string, unknown>>(path);
  return parseUthoPlans(result);
}

export async function resolveUthoPlanId(
  dcslug: string,
  requestedPlanId?: string,
): Promise<{ planId: string; plan: UthoPlan; source: "env" | "auto" }> {
  const plans = await listUthoPlans(dcslug);

  if (plans.length === 0) {
    throw new Error(`No Utho plans available for datacenter "${dcslug}"`);
  }

  if (requestedPlanId) {
    const matched = plans.find((plan) => plan.id === requestedPlanId);
    if (matched) {
      return { planId: matched.id, plan: matched, source: "env" };
    }
  }

  const selected = pickSmallestPlan(plans);

  return { planId: selected.id, plan: selected, source: "auto" };
}

export async function findUthoCloudByHostname(
  hostname: string,
): Promise<{ cloudId: string; hostname?: string; ip?: string } | null> {
  const instances = await listUthoCloudInstances();

  return (
    instances.find(
      (instance) =>
        instance.hostname === hostname ||
        instance.hostname?.startsWith(`${hostname}-`) ||
        instance.hostname?.startsWith(`${hostname}.`),
    ) ?? null
  );
}

export async function resolveProjectUthoCloud(
  params: UthoDeployParams & {
    existingCloudId?: string | null;
  },
): Promise<UthoDeployResult & { reused: boolean }> {
  const candidates = [
    params.existingCloudId,
    (await findUthoCloudByHostname(params.hostname))?.cloudId,
  ].filter(Boolean) as string[];

  for (const cloudId of candidates) {
    try {
      const cloud = await getUthoCloud(cloudId);
      if (cloud.id) {
        return {
          cloudId: cloud.id,
          hostname: cloud.hostname ?? params.hostname,
          planId: params.planid ?? "",
          diskSizeGb: params.diskSizeGb ?? getMinDiskSizeGb(),
          ip: cloud.ip ?? null,
          raw: cloud.raw,
          reused: true,
        };
      }
    } catch {
      // Server was deleted on Utho — try next candidate or create fresh.
    }
  }

  const created = await deployUthoCloud(params);
  return { ...created, reused: false };
}

export async function deployUthoCloud(
  params: UthoDeployParams,
): Promise<UthoDeployResult> {
  const dcslug = params.dcslug ?? process.env.UTHO_DC_SLUG ?? "inbangalore";
  const billingcycle =
    params.billingcycle ?? process.env.UTHO_BILLING_CYCLE ?? "hourly";

  const resolvedPlan =
    params.plan && params.planid
      ? { planId: params.planid, plan: params.plan, source: "env" as const }
      : await resolveUthoPlanId(dcslug, params.planid);

  const { planId, plan } = resolvedPlan;
  const diskSizeGb = resolveDiskSizeGb(plan, params.diskSizeGb);

  const payload = buildUthoDeployPayload({
    ...params,
    dcslug,
    billingcycle,
    planId,
    plan,
  });

  const result = await uthoRequest<Record<string, unknown>>("/cloud/deploy/", {
    method: "POST",
    body: JSON.stringify(payload),
  });

  assertUthoSuccess(result);

  let cloudId = extractCloudId(result);

  if (!cloudId) {
    const instances = await listUthoCloudInstances();
    const match = instances.find(
      (instance) => instance.hostname === params.hostname,
    );
    cloudId = match?.cloudId ?? null;
  }

  if (!cloudId) {
    const keys = Object.keys(result).join(", ") || "none";
    throw new Error(
      `Utho deploy succeeded but no cloud ID was returned (response keys: ${keys})`,
    );
  }

  let ip = extractIpFromDeployResult(result);

  if (!ip && payload.enable_publicip === "1") {
    ip = await assignUthoPublicIp(cloudId);
  }

  return {
    cloudId,
    hostname: params.hostname,
    planId,
    diskSizeGb,
    ip,
    raw: result,
  };
}

export async function assignUthoPublicIp(cloudId: string): Promise<string | null> {
  try {
    const result = await uthoRequest<Record<string, unknown>>(
      `/cloud/${cloudId}/assignpublicip`,
      { method: "POST", body: JSON.stringify({}) },
    );
    assertUthoSuccess(result);
    return extractIpFromDeployResult(result);
  } catch {
    return null;
  }
}

function extractIpFromDeployResult(result: Record<string, unknown>): string | null {
  const topLevel =
    typeof result.ipv4 === "string" && result.ipv4 ? result.ipv4 : null;
  if (topLevel) return topLevel;

  return extractIpFromRecord(result);
}

export async function waitForUthoCloudIp(
  cloudId: string,
  options: { maxAttempts?: number; delayMs?: number } = {},
): Promise<string | null> {
  const maxAttempts = options.maxAttempts ?? 18;
  const delayMs = options.delayMs ?? 5000;

  for (let attempt = 0; attempt < maxAttempts; attempt += 1) {
    const cloud = await getUthoCloud(cloudId);
    if (cloud.ip) return cloud.ip;

    if (attempt === 2) {
      const assigned = await assignUthoPublicIp(cloudId);
      if (assigned) return assigned;
    }

    if (attempt < maxAttempts - 1) {
      await sleep(delayMs);
    }
  }

  return null;
}

export async function listUthoCloudInstances(): Promise<
  Array<{ cloudId: string; hostname?: string; ip?: string }>
> {
  const result = await uthoRequest<Record<string, unknown>>("/cloud/");
  assertUthoSuccess(result);

  const cloud = result.cloud;
  if (!Array.isArray(cloud)) return [];

  return cloud.flatMap((item) => {
    const record = asRecord(item);
    if (!record) return [];

    const cloudId = pickCloudId(record);
    if (!cloudId) return [];

    return [
      {
        cloudId,
        hostname:
          typeof record.hostname === "string" ? record.hostname : undefined,
        ip:
          typeof record.ip === "string"
            ? record.ip
            : typeof record.ipv4 === "string"
              ? record.ipv4
              : undefined,
      },
    ];
  });
}

export async function getUthoCloud(cloudId: string): Promise<UthoCloudDetail> {
  const result = await uthoRequest<Record<string, unknown>>(
    `/cloud/${cloudId}`,
  );

  assertUthoSuccess(result);

  const cloudArray = result.cloud;
  const instance =
    Array.isArray(cloudArray) && cloudArray.length > 0
      ? asRecord(cloudArray[0])
      : result;

  return {
    id: cloudId,
    hostname:
      (instance?.hostname as string | undefined) ??
      (instance?.name as string | undefined),
    status: instance?.status as string | undefined,
    ip: instance ? extractIpFromRecord(instance) ?? undefined : undefined,
    raw: result,
  };
}

export type UthoMonitoringSeries = {
  metric: string;
  latestValue: number | null;
  datapoints: Array<{ timestamp: string; value: number }>;
  raw: unknown;
};

/**
 * Utho OpenAPI: GET /monitoring/{resource_type}/{resource_id}?metric=&from=&to=
 * Many accounts currently return an empty body — callers should fall back.
 */
export async function getUthoMonitoringMetric(params: {
  resourceType: "cloud" | "loadbalancer" | "kubernetes" | "database";
  resourceId: string;
  metric: string;
  from?: string;
  to?: string;
}): Promise<UthoMonitoringSeries | null> {
  const search = new URLSearchParams();
  search.set("metric", params.metric);
  if (params.from) search.set("from", params.from);
  if (params.to) search.set("to", params.to);

  const path = `/monitoring/${params.resourceType}/${params.resourceId}?${search.toString()}`;

  try {
    const result = await uthoRequest<unknown>(path);
    if (result == null || result === "" || result === "\n") return null;

    const record = asRecord(result);
    if (!record) return null;

    const datapointsRaw = Array.isArray(record.datapoints)
      ? record.datapoints
      : Array.isArray(record.data)
        ? record.data
        : [];

    const datapoints = datapointsRaw.flatMap((item) => {
      const row = asRecord(item);
      if (!row) return [];
      const value = Number(row.value ?? row.y ?? row.avg);
      const timestamp = String(
        row.timestamp ?? row.time ?? row.x ?? row.date ?? "",
      );
      if (!Number.isFinite(value)) return [];
      return [{ timestamp, value }];
    });

    const latestValue =
      datapoints.length > 0
        ? datapoints[datapoints.length - 1]!.value
        : Number.isFinite(Number(record.value))
          ? Number(record.value)
          : null;

    if (latestValue == null && datapoints.length === 0) return null;

    return {
      metric: String(record.metric ?? params.metric),
      latestValue,
      datapoints,
      raw: result,
    };
  } catch {
    return null;
  }
}


export async function listUthoImages() {
  return uthoRequest<unknown>("/cloud/images");
}
