"use client";

import { Plus } from "lucide-react";
import { Button } from "@/components/ui/button";
import {
  EmptyProjectsIllustration,
  ProjectCard,
} from "@/components/dashboard/project-card";

export type DashboardProject = {
  _id: string;
  name: string;
  slug: string;
  repoFullName: string;
  repoUrl: string;
  defaultBranch: string;
  createdAt: string;
};

type ProjectsHeaderProps = {
  count: number;
  onNewProject: () => void;
};

export function ProjectsHeader({ count, onNewProject }: ProjectsHeaderProps) {
  return (
    <div className="flex items-center justify-between gap-4">
      <h1 className="text-3xl font-semibold text-white">Projects</h1>
      <Button onClick={onNewProject} className="gap-2">
        <Plus className="h-4 w-4" />
        New
      </Button>
    </div>
  );
}

type ProjectsToolbarProps = {
  count: number;
};

export function ProjectsToolbar({ count }: ProjectsToolbarProps) {
  return (
    <div className="mt-6 flex items-center justify-between text-sm text-zinc-500">
      <div className="flex items-center gap-4">
        <span>{count} Project{count === 1 ? "" : "s"}</span>
        <span className="text-zinc-600">|</span>
        <button className="hover:text-zinc-300">Sort By: Recent Activity</button>
      </div>
    </div>
  );
}

type EmptyProjectsStateProps = {
  onCreateProject: () => void;
};

export function EmptyProjectsState({ onCreateProject }: EmptyProjectsStateProps) {
  return (
    <button
      type="button"
      onClick={onCreateProject}
      className="mt-8 flex w-full flex-col items-center justify-center rounded-2xl border border-dashed border-white/10 bg-[#13151a]/50 px-6 py-16 text-center transition-colors hover:border-violet-500/30 hover:bg-[#13151a]"
    >
      <EmptyProjectsIllustration />
      <h2 className="mt-8 text-2xl font-semibold text-white">
        Create a New Project
      </h2>
      <p className="mt-3 max-w-lg text-sm leading-relaxed text-zinc-400">
        Deploy a GitHub Repository, provision a database, or create an empty
        project to start from local.
      </p>
    </button>
  );
}

type ProjectsGridProps = {
  projects: DashboardProject[];
};

export function ProjectsGrid({ projects }: ProjectsGridProps) {
  return (
    <div className="mt-8 grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
      {projects.map((project) => (
        <ProjectCard
          key={project._id}
          name={project.name}
          slug={project.slug}
          repoFullName={project.repoFullName}
          serviceCount={1}
          onlineCount={0}
        />
      ))}
    </div>
  );
}
