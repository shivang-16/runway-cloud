import {
  execSshScript,
} from "@/lib/runtime/ssh";

export type MetricPoint = {
  t: number; // unix ms
  v: number;
};

export type HostMetricSnapshot = {
  at: number;
  cpuPercent: number;
  memoryPercent: number;
  memUsedMb: number;
  memTotalMb: number;
  diskUsedPercent: number;
  diskUsedGb: number;
  diskTotalGb: number;
  netRxBps: number;
  netTxBps: number;
  netRxPps: number;
  netTxPps: number;
  diskReadBps: number;
  diskWriteBps: number;
};

type CounterSample = {
  at: number;
  netRx: number;
  netTx: number;
  netRxPackets: number;
  netTxPackets: number;
  diskReadSectors: number;
  diskWriteSectors: number;
};

const HISTORY_LIMIT = 72; // ~1h at 50s poll, or denser if polled faster
const history: HostMetricSnapshot[] = [];
let lastCounters: CounterSample | null = null;

function pushHistory(sample: HostMetricSnapshot) {
  history.push(sample);
  while (history.length > HISTORY_LIMIT) history.shift();
}

function parseSampleOutput(stdout: string): {
  load1: number;
  cpus: number;
  memUsedMb: number;
  memTotalMb: number;
  diskUsedGb: number;
  diskTotalGb: number;
  netRx: number;
  netTx: number;
  netRxPackets: number;
  netTxPackets: number;
  diskReadSectors: number;
  diskWriteSectors: number;
} | null {
  const map: Record<string, number> = {};
  for (const line of stdout.split("\n")) {
    const i = line.indexOf("=");
    if (i === -1) continue;
    const key = line.slice(0, i).trim();
    const value = Number(line.slice(i + 1).trim());
    if (Number.isFinite(value)) map[key] = value;
  }

  const required = [
    "LOAD1",
    "CPUS",
    "MEM_USED_MB",
    "MEM_TOTAL_MB",
    "DISK_USED_GB",
    "DISK_TOTAL_GB",
    "NET_RX",
    "NET_TX",
    "NET_RX_PKT",
    "NET_TX_PKT",
    "DISK_RD_SEC",
    "DISK_WR_SEC",
  ];
  if (!required.every((k) => Number.isFinite(map[k]))) return null;

  return {
    load1: map.LOAD1!,
    cpus: map.CPUS!,
    memUsedMb: map.MEM_USED_MB!,
    memTotalMb: map.MEM_TOTAL_MB!,
    diskUsedGb: map.DISK_USED_GB!,
    diskTotalGb: map.DISK_TOTAL_GB!,
    netRx: map.NET_RX!,
    netTx: map.NET_TX!,
    netRxPackets: map.NET_RX_PKT!,
    netTxPackets: map.NET_TX_PKT!,
    diskReadSectors: map.DISK_RD_SEC!,
    diskWriteSectors: map.DISK_WR_SEC!,
  };
}

const SAMPLE_CMD = `
python3 - <<'PY'
import os
load1 = float(open("/proc/loadavg").read().split()[0])
cpus = os.cpu_count() or 1
mem = {}
for line in open("/proc/meminfo"):
    parts = line.split()
    mem[parts[0].rstrip(":")] = int(parts[1])
mem_total = mem.get("MemTotal", 1) // 1024
mem_avail = mem.get("MemAvailable", mem.get("MemFree", 0)) // 1024
mem_used = max(0, mem_total - mem_avail)
# disk root
import os as _os
st = _os.statvfs("/")
disk_total = st.f_blocks * st.f_frsize
disk_free = st.f_bavail * st.f_frsize
disk_used = disk_total - disk_free
# net counters (skip lo)
rx = tx = rxp = txp = 0
for line in open("/proc/net/dev"):
    if ":" not in line: continue
    name, rest = line.split(":", 1)
    name = name.strip()
    if name == "lo": continue
    cols = rest.split()
    rx += int(cols[0]); rxp += int(cols[1])
    tx += int(cols[8]); txp += int(cols[9])
# disk sectors (whole disks only)
rd = wr = 0
for line in open("/proc/diskstats"):
    p = line.split()
    name = p[2]
    if name.startswith(("loop", "ram", "dm-", "sr")): continue
    # skip partitions: sda1, vda1, nvme0n1p1 — keep sda, vda, nvme0n1
    if name.startswith("nvme"):
        if "p" in name: continue
    elif name[-1].isdigit():
        continue
    rd += int(p[5]); wr += int(p[9])
print(f"LOAD1={load1}")
print(f"CPUS={cpus}")
print(f"MEM_USED_MB={mem_used}")
print(f"MEM_TOTAL_MB={mem_total}")
print(f"DISK_USED_GB={disk_used/1024/1024/1024:.3f}")
print(f"DISK_TOTAL_GB={disk_total/1024/1024/1024:.3f}")
print(f"NET_RX={rx}")
print(f"NET_TX={tx}")
print(f"NET_RX_PKT={rxp}")
print(f"NET_TX_PKT={txp}")
print(f"DISK_RD_SEC={rd}")
print(f"DISK_WR_SEC={wr}")
PY
`.trim();

export async function sampleHostMetrics(): Promise<HostMetricSnapshot | null> {
  try {
    const lines: string[] = [];
    const code = await execSshScript(SAMPLE_CMD, {
      onLine: (line) => {
        lines.push(line);
      },
    });
    if (code !== 0) return null;
    const parsed = parseSampleOutput(lines.join("\n"));
    if (!parsed) return null;

    const at = Date.now();
    const cpuPercent = Math.min(
      150,
      (parsed.load1 / Math.max(1, parsed.cpus)) * 100,
    );
    const memoryPercent =
      parsed.memTotalMb > 0
        ? Math.min(100, (parsed.memUsedMb / parsed.memTotalMb) * 100)
        : 0;
    const diskUsedPercent =
      parsed.diskTotalGb > 0
        ? Math.min(100, (parsed.diskUsedGb / parsed.diskTotalGb) * 100)
        : 0;

    let netRxBps = 0;
    let netTxBps = 0;
    let netRxPps = 0;
    let netTxPps = 0;
    let diskReadBps = 0;
    let diskWriteBps = 0;

    if (lastCounters && at > lastCounters.at) {
      const dt = (at - lastCounters.at) / 1000;
      if (dt > 0.5 && dt < 600) {
        netRxBps = Math.max(0, (parsed.netRx - lastCounters.netRx) / dt);
        netTxBps = Math.max(0, (parsed.netTx - lastCounters.netTx) / dt);
        netRxPps = Math.max(
          0,
          (parsed.netRxPackets - lastCounters.netRxPackets) / dt,
        );
        netTxPps = Math.max(
          0,
          (parsed.netTxPackets - lastCounters.netTxPackets) / dt,
        );
        // 512-byte sectors typical
        diskReadBps = Math.max(
          0,
          ((parsed.diskReadSectors - lastCounters.diskReadSectors) * 512) / dt,
        );
        diskWriteBps = Math.max(
          0,
          ((parsed.diskWriteSectors - lastCounters.diskWriteSectors) * 512) /
            dt,
        );
      }
    }

    lastCounters = {
      at,
      netRx: parsed.netRx,
      netTx: parsed.netTx,
      netRxPackets: parsed.netRxPackets,
      netTxPackets: parsed.netTxPackets,
      diskReadSectors: parsed.diskReadSectors,
      diskWriteSectors: parsed.diskWriteSectors,
    };

    const snapshot: HostMetricSnapshot = {
      at,
      cpuPercent,
      memoryPercent,
      memUsedMb: parsed.memUsedMb,
      memTotalMb: parsed.memTotalMb,
      diskUsedPercent,
      diskUsedGb: parsed.diskUsedGb,
      diskTotalGb: parsed.diskTotalGb,
      netRxBps,
      netTxBps,
      netRxPps,
      netTxPps,
      diskReadBps,
      diskWriteBps,
    };

    pushHistory(snapshot);
    return snapshot;
  } catch {
    return null;
  }
}

export type PerformanceCharts = {
  range: "1h";
  cpu: MetricPoint[];
  memory: MetricPoint[];
  netRx: MetricPoint[];
  netTx: MetricPoint[];
  netRxPkt: MetricPoint[];
  netTxPkt: MetricPoint[];
  diskRead: MetricPoint[];
  diskWrite: MetricPoint[];
};

export function getPerformanceCharts(
  rangeMs = 60 * 60 * 1000,
): PerformanceCharts {
  const cutoff = Date.now() - rangeMs;
  const rows = history.filter((h) => h.at >= cutoff);

  const map = (pick: (h: HostMetricSnapshot) => number): MetricPoint[] =>
    rows.map((h) => ({ t: h.at, v: pick(h) }));

  return {
    range: "1h",
    cpu: map((h) => h.cpuPercent),
    memory: map((h) => h.memoryPercent),
    netRx: map((h) => h.netRxBps),
    netTx: map((h) => h.netTxBps),
    netRxPkt: map((h) => h.netRxPps),
    netTxPkt: map((h) => h.netTxPps),
    diskRead: map((h) => h.diskReadBps),
    diskWrite: map((h) => h.diskWriteBps),
  };
}
