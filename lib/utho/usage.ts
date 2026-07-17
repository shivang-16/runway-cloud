import { connectDB } from "@/lib/db";
import { getRuntimeHostConfig, hasRuntimeHostConfig } from "@/lib/runtime/config";
import {
  getPerformanceCharts,
  persistHostMetric,
  sampleHostMetrics,
  type PerformanceCharts,
} from "@/lib/runtime/host-metrics";
import { HostMetric } from "@/models/host-metric";
import {
  getUthoCloud,
  getUthoMonitoringMetric,
  listUthoCloudInstances,
} from "@/lib/utho/client";

export type RuntimeUsageMetric = {
  id: string;
  label: string;
  usedLabel: string;
  totalLabel: string;
  /** 0–100 */
  percent: number;
  /** Where the *used* value came from */
  source: "live" | "utho" | "estimated";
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
  dataSource: "live" | "utho" | "mixed" | "estimated";
  charts: PerformanceCharts;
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

function formatRam(mb: number) {
  return mb >= 1024 ? `${(mb / 1024).toFixed(1)} GB` : `${Math.round(mb)} MB`;
}

async function fetchUthoLivePercents(cloudId: string): Promise<{
  cpuPercent: number | null;
  memoryPercent: number | null;
}> {
  const to = new Date();
  const from = new Date(to.getTime() - 60 * 60 * 1000);

  const [cpu, memory, ram] = await Promise.all([
    getUthoMonitoringMetric({
      resourceType: "cloud",
      resourceId: cloudId,
      metric: "cpu",
      from: from.toISOString(),
      to: to.toISOString(),
    }),
    getUthoMonitoringMetric({
      resourceType: "cloud",
      resourceId: cloudId,
      metric: "memory",
      from: from.toISOString(),
      to: to.toISOString(),
    }),
    getUthoMonitoringMetric({
      resourceType: "cloud",
      resourceId: cloudId,
      metric: "ram",
      from: from.toISOString(),
      to: to.toISOString(),
    }),
  ]);

  return {
    cpuPercent: cpu?.latestValue ?? null,
    memoryPercent: memory?.latestValue ?? ram?.latestValue ?? null,
  };
}

/**
 * Build usage summary from Utho plan/billing + live host metrics/charts.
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

  const cloudId = String(instance.cloudid ?? config.cloudId);
  const cpu = num(instance.cpu, 1);
  const ramMb = num(instance.ram, 2048);
  const diskGb = num(instance.disksize, 20);
  const bandwidthTotal = num(instance.bandwidth, 1000);
  const bandwidthUsed = num(instance.bandwidth_used, 0);
  const hourlyCost = num(instance.hourlycost, NaN);
  const status = String(instance.status ?? "Unknown");
  const powerStatus = String(instance.powerstatus ?? status);

  const [uthoLive, hostLive] = await Promise.all([
    fetchUthoLivePercents(cloudId),
    sampleHostMetrics(cloudId),
  ]);

  let cpuUsed = 0;
  let cpuSource: RuntimeUsageMetric["source"] = "estimated";
  let memUsedMb = 0;
  let memSource: RuntimeUsageMetric["source"] = "estimated";
  let diskUsedGb = 0;
  let diskSource: RuntimeUsageMetric["source"] = "estimated";

  if (hostLive) {
    cpuUsed = Math.min(cpu, (hostLive.cpuPercent / 100) * cpu);
    cpuSource = "live";
    memUsedMb = hostLive.memUsedMb;
    memSource = "live";
    diskUsedGb = Math.round(hostLive.diskUsedGb * 10) / 10;
    diskSource = "live";
  } else if (uthoLive.cpuPercent != null || uthoLive.memoryPercent != null) {
    if (uthoLive.cpuPercent != null) {
      cpuUsed = (Math.min(100, Math.max(0, uthoLive.cpuPercent)) / 100) * cpu;
      cpuSource = "utho";
    }
    if (uthoLive.memoryPercent != null) {
      memUsedMb =
        (Math.min(100, Math.max(0, uthoLive.memoryPercent)) / 100) * ramMb;
      memSource = "utho";
    }
  }

  if (cpuSource === "estimated") {
    cpuUsed = Math.min(cpu, projectCount > 0 ? 0.35 * projectCount : 0.05);
  }
  if (memSource === "estimated") {
    memUsedMb = Math.min(ramMb, Math.max(256, projectCount * 384));
  }
  if (diskSource === "estimated") {
    const reported = num(instance.disk_used, 0);
    diskUsedGb =
      reported > 0 ? reported : Math.min(diskGb, 2 + projectCount);
    diskSource = reported > 0 ? "utho" : "estimated";
  }

  // When SSH sampling fails (common on serverless without a key), still
  // persist gauge samples so charts are not empty forever in production.
  if (!hostLive) {
    const cpuPercent = pct(cpuUsed, cpu);
    const memoryPercent = pct(memUsedMb, ramMb);
    const diskUsedPercent = pct(diskUsedGb, diskGb);
    const source: "estimated" | "utho" =
      cpuSource === "utho" || memSource === "utho" || diskSource === "utho"
        ? "utho"
        : "estimated";
    try {
      await connectDB();
      const latest = await HostMetric.findOne({ cloudId })
        .sort({ at: -1 })
        .select("at")
        .lean();
      const tooSoon =
        latest != null && Date.now() - Number(latest.at) < 15_000;
      if (!tooSoon) {
        await persistHostMetric(cloudId, {
          at: Date.now(),
          cpuPercent,
          memoryPercent,
          memUsedMb,
          memTotalMb: ramMb,
          diskUsedPercent,
          diskUsedGb,
          diskTotalGb: diskGb,
          netRxBps: 0,
          netTxBps: 0,
          netRxPps: 0,
          netTxPps: 0,
          diskReadBps: 0,
          diskWriteBps: 0,
          source,
        });
      }
    } catch {
      // charts may stay empty for this request
    }
  }

  const metrics: RuntimeUsageMetric[] = [
    {
      id: "cpu",
      label: "vCPU",
      usedLabel: `${cpuUsed.toFixed(2)} vCPU`,
      totalLabel: `${cpu} vCPU`,
      percent: pct(cpuUsed, cpu),
      source: cpuSource,
    },
    {
      id: "ram",
      label: "Memory",
      usedLabel: formatRam(memUsedMb),
      totalLabel: formatRam(ramMb),
      percent: pct(memUsedMb, ramMb),
      source: memSource,
    },
    {
      id: "disk",
      label: "Disk",
      usedLabel: `${diskUsedGb} GB`,
      totalLabel: `${diskGb} GB`,
      percent: pct(diskUsedGb, diskGb),
      source: diskSource,
    },
    {
      id: "bandwidth",
      label: "Bandwidth",
      usedLabel: `${bandwidthUsed} GB`,
      totalLabel: `${bandwidthTotal} GB`,
      percent: pct(bandwidthUsed, bandwidthTotal),
      source: "utho",
    },
    {
      id: "projects",
      label: "Projects",
      usedLabel: String(projectCount),
      totalLabel: "∞",
      percent: Math.min(100, projectCount * 10),
      source: "live",
    },
  ];

  const sources = new Set(
    metrics.filter((m) => m.id !== "projects").map((m) => m.source),
  );
  let dataSource: RuntimeUsageSummary["dataSource"] = "estimated";
  if (sources.has("live") && !sources.has("estimated")) dataSource = "live";
  else if (
    sources.has("live") ||
    (sources.has("utho") && sources.has("estimated"))
  )
    dataSource = "mixed";
  else if (sources.has("utho") && !sources.has("estimated")) dataSource = "utho";

  return {
    hostIp: String(instance.ip ?? config.hostIp),
    hostname: String(instance.hostname ?? config.hostname),
    region: config.region,
    status,
    powerStatus,
    cloudId,
    hourlyCost: Number.isFinite(hourlyCost) ? hourlyCost : null,
    monthlyEstimate: Number.isFinite(hourlyCost)
      ? Math.round(hourlyCost * 24 * 30)
      : null,
    metrics,
    projectCount,
    dataSource,
    charts: await getPerformanceCharts(cloudId),
  };
}
