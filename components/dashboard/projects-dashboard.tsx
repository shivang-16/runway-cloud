"use client";

import { useState } from "react";
import { DashboardSidebar } from "@/components/dashboard/dashboard-sidebar";
import { NewProjectDialog } from "@/components/dashboard/new-project-dialog";
import {
  EmptyProjectsState,
  ProjectsGrid,
  ProjectsHeader,
  useFilteredProjects,
  type DashboardProject,
} from "@/components/dashboard/projects-section";

type ProjectsDashboardProps = {
  projects: DashboardProject[];
  githubConnected: boolean;
};

export function ProjectsDashboard({
  projects,
  githubConnected,
}: ProjectsDashboardProps) {
  const [dialogOpen, setDialogOpen] = useState(false);
  const [query, setQuery] = useState("");
  const filtered = useFilteredProjects(projects, query);

  return (
    <div className="flex min-h-screen bg-black text-white">
      <DashboardSidebar />

      <main className="flex-1 overflow-y-auto">
        <div className="border-b border-[#1f1f1f] px-6 py-4">
          <ProjectsHeader
            count={projects.length}
            onNewProject={() => setDialogOpen(true)}
            query={query}
            onQueryChange={setQuery}
          />
        </div>

        <div className="mx-auto max-w-[1400px] px-6 py-6">
          <section className="min-w-0">
            {projects.length === 0 ? (
              <EmptyProjectsState onCreateProject={() => setDialogOpen(true)} />
            ) : filtered.length === 0 ? (
              <p className="rounded-xl border border-[#2a2a2a] px-4 py-10 text-center text-sm text-[#888]">
                No projects match “{query}”.
              </p>
            ) : (
              <ProjectsGrid projects={filtered} />
            )}
          </section>
        </div>
      </main>

      <NewProjectDialog
        open={dialogOpen}
        onClose={() => setDialogOpen(false)}
        githubConnected={githubConnected}
      />
    </div>
  );
}
