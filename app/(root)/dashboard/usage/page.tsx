import { DashboardSidebar } from "@/components/dashboard/dashboard-sidebar";
import { UsagePanel } from "@/components/dashboard/usage-panel";
import { getAuthenticatedProjects } from "@/lib/projects/server";
import { getRuntimeUsageSummary } from "@/lib/utho/usage";

export default async function UsagePage() {
  const auth = await getAuthenticatedProjects();
  const projectCount = auth?.projects.length ?? 0;
  const initialUsage = await getRuntimeUsageSummary(projectCount).catch(
    () => null,
  );

  return (
    <div className="flex min-h-screen bg-black text-white">
      <DashboardSidebar />
      <main className="flex-1 overflow-y-auto">
        <div className="mx-auto max-w-[1200px] px-6 py-8">
          <UsagePanel initialUsage={initialUsage} variant="full" />
        </div>
      </main>
    </div>
  );
}
