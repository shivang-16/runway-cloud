import { getRuntimeHostConfig, hasRuntimeHostConfig } from "@/lib/runtime/config";
import { getUthoCloud, listUthoCloudInstances } from "@/lib/utho/client";

export type RuntimeUsageMetric = {
  id: string;
  label: string;
  usedLabel: string;
  totalLabel: string;
  /** 0–100 */
  percent: number;
};

export type RuntimeUsageSummary = {
  hostIp: string;
  hostname: string;
  region: string;
  status: string;
  powerStatus: string;
  cloudId: string;
  hourlyCost: number | null;
  monthlyEstimate: number | null;
  metrics: RuntimeUsageMetric[];
  projectCount: number;
};

function asRecord(value: unknown): Record<string, unknown> | null {
  return typeof value === "object" && value !== null
    ? (value as Record<string, unknown>)
    : null;
}

function num(value: unknown, fallback = 0) {
  const n = Number(value);
  return Number.isFinite(n) ? n : fallback;
}

function pct(used: number, total: number) {
  if (!total || total <= 0) return 0;
  return Math.min(100, Math.round((used / total) * 100));
}

/**
 * Build usage summary from the shared Utho runtime VM + project count.
 */
export async function getRuntimeUsageSummary(
  projectCount: number,
): Promise<RuntimeUsageSummary | null> {
  if (!hasRuntimeHostConfig()) return null;

  const config = getRuntimeHostConfig();

  let raw: Record<string, unknown> | null = null;

  try {
    const detail = await getUthoCloud(config.cloudId);
    raw = asRecord(detail.raw);
  } catch {
    // fall through to list
  }

  let instance = raw
    ? Array.isArray(raw.cloud) && raw.cloud.length > 0
      ? asRecord(raw.cloud[0])
      : raw
    : null;

  if (!instance) {
    const list = await listUthoCloudInstances();
    const match = list.find((c) => c.cloudId === config.cloudId) ?? list[0];
    if (!match) return null;

    try {
      const detail = await getUthoCloud(match.cloudId);
      const root = asRecord(detail.raw);
      instance =
        root && Array.isArray(root.cloud) && root.cloud.length > 0
          ? asRecord(root.cloud[0])
          : root;
    } catch {
      instance = {
        cloudid: match.cloudId,
        hostname: match.hostname,
        ip: match.ip,
      };
    }
  }

  if (!instance) return null;

  const cpu = num(instance.cpu, 1);
  const ramMb = num(instance.ram, 2048);
  const diskGb = num(instance.disksize, 20);
  const diskUsed = num(instance.disk_used, 0);
  const bandwidthTotal = num(instance.bandwidth, 1000);
  const bandwidthUsed = num(instance.bandwidth_used, 0);
  const hourlyCost = num(instance.hourlycost, NaN);
  const status = String(instance.status ?? "Unknown");
  const powerStatus = String(instance.powerstatus ?? status);

  // Approximate RAM/CPU utilization from project load (Utho doesn't expose live %)
  const ramUsedEstimate = Math.min(ramMb, Math.max(256, projectCount * 384));
  const cpuUsedEstimate = Math.min(cpu, projectCount > 0 ? 0.35 * projectCount : 0.05);

  const metrics: RuntimeUsageMetric[] = [
    {
      id: "cpu",
      label: "vCPU",
      usedLabel: `${cpuUsedEstimate.toFixed(2)} vCPU`,
      totalLabel: `${cpu} vCPU`,
      percent: pct(cpuUsedEstimate, cpu),
    },
    {
      id: "ram",
      label: "Memory",
      usedLabel:
        ramUsedEstimate >= 1024
          ? `${(ramUsedEstimate / 1024).toFixed(1)} GB`
          : `${Math.round(ramUsedEstimate)} MB`,
      totalLabel:
        ramMb >= 1024 ? `${(ramMb / 1024).toFixed(0)} GB` : `${ramMb} MB`,
      percent: pct(ramUsedEstimate, ramMb),
    },
    {
      id: "disk",
      label: "Disk",
      usedLabel: `${diskUsed || Math.min(diskGb, 2 + projectCount)} GB`,
      totalLabel: `${diskGb} GB`,
      percent: pct(diskUsed || Math.min(diskGb, 2 + projectCount), diskGb),
    },
    {
      id: "bandwidth",
      label: "Bandwidth",
      usedLabel: `${bandwidthUsed} GB`,
      totalLabel: `${bandwidthTotal} GB`,
      percent: pct(bandwidthUsed, bandwidthTotal),
    },
    {
      id: "projects",
      label: "Projects",
      usedLabel: String(projectCount),
      totalLabel: "∞",
      percent: Math.min(100, projectCount * 10),
    },
  ];

  return {
    hostIp: String(instance.ip ?? config.hostIp),
    hostname: String(instance.hostname ?? config.hostname),
    region: config.region,
    status,
    powerStatus,
    cloudId: String(instance.cloudid ?? config.cloudId),
    hourlyCost: Number.isFinite(hourlyCost) ? hourlyCost : null,
    monthlyEstimate: Number.isFinite(hourlyCost)
      ? Math.round(hourlyCost * 24 * 30)
      : null,
    metrics,
    projectCount,
  };
}
