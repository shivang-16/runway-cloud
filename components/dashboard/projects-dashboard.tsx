"use client";

import { useState } from "react";
import { DashboardSidebar } from "@/components/dashboard/dashboard-sidebar";
import { NewProjectDialog } from "@/components/dashboard/new-project-dialog";
import {
  EmptyProjectsState,
  ProjectsGrid,
  ProjectsHeader,
  ProjectsToolbar,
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

  return (
    <div className="flex min-h-screen bg-[#0b0c10] text-white">
      <DashboardSidebar />

      <main className="flex-1 overflow-y-auto px-8 py-8">
        <ProjectsHeader
          count={projects.length}
          onNewProject={() => setDialogOpen(true)}
        />
        <ProjectsToolbar count={projects.length} />

        {projects.length === 0 ? (
          <EmptyProjectsState onCreateProject={() => setDialogOpen(true)} />
        ) : (
          <ProjectsGrid projects={projects} />
        )}
      </main>

      <NewProjectDialog
        open={dialogOpen}
        onClose={() => setDialogOpen(false)}
        githubConnected={githubConnected}
      />
    </div>
  );
}
