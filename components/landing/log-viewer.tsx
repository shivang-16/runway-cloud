const logs = [
  {
    time: "2026-07-13 14:02:11",
    service: "frontend",
    message: "Error: Connection refused at tcp://postgres:5432",
  },
  {
    time: "2026-07-13 14:02:09",
    service: "cms",
    message: "WARN: Retrying database connection (attempt 2/5)",
  },
  {
    time: "2026-07-13 14:02:07",
    service: "backend",
    message: "GET /api/health 200 12ms",
  },
  {
    time: "2026-07-13 14:02:05",
    service: "frontend",
    message: "Error: ECONNREFUSED postgres.internal:5432",
  },
  {
    time: "2026-07-13 14:02:03",
    service: "postgres",
    message: "LOG: database system is ready to accept connections",
  },
  {
    time: "2026-07-13 14:02:01",
    service: "backend",
    message: "Deploy complete — listening on :8080",
  },
];

export function LogViewer() {
  return (
    <div className="glass-panel overflow-hidden rounded-xl">
      <div className="flex flex-wrap items-center gap-4 border-b border-white/5 px-4 py-3 text-xs text-zinc-500">
        {["Architecture", "Observability", "Logs", "Settings", "Share"].map(
          (tab) => (
            <span
              key={tab}
              className={tab === "Logs" ? "text-white" : undefined}
            >
              {tab}
            </span>
          ),
        )}
      </div>

      <div className="border-b border-white/5 px-4 py-3">
        <h3 className="text-sm font-medium text-zinc-300">Error logs</h3>
      </div>

      <div className="max-h-[280px] overflow-auto font-mono text-xs sm:max-h-[320px]">
        <table className="w-full">
          <tbody>
            {logs.map((log, i) => (
              <tr
                key={i}
                className="border-b border-white/[0.03] hover:bg-white/[0.02]"
              >
                <td className="whitespace-nowrap px-4 py-2.5 text-orange-400/80">
                  {log.time}
                </td>
                <td className="whitespace-nowrap px-4 py-2.5 text-zinc-400">
                  {log.service}
                </td>
                <td className="px-4 py-2.5 text-zinc-300">{log.message}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}
