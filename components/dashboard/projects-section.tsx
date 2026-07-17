"use client";

import { useMemo, useState } from "react";
import { LayoutGrid, List, Plus, Search } from "lucide-react";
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
  updatedAt?: string;
  liveUrl?: string | null;
  status?: "success" | "failed" | "running" | "queued" | null;
};

type ProjectsHeaderProps = {
  count: number;
  onNewProject: () => void;
  query: string;
  onQueryChange: (value: string) => void;
};

export function ProjectsHeader({
  count,
  onNewProject,
  query,
  onQueryChange,
}: ProjectsHeaderProps) {
  return (
    <div className="flex flex-wrap items-center gap-3">
      <div className="min-w-0">
        <p className="text-sm text-zinc-400">
          All Projects{" "}
          <span className="text-zinc-600">· {count}</span>
        </p>
      </div>
      <div className="mx-auto hidden text-sm text-zinc-500 md:block">Overview</div>
      <div className="ml-auto flex flex-1 items-center justify-end gap-2 sm:flex-initial">
        <div className="relative min-w-[180px] flex-1 sm:w-64 sm:flex-none">
          <Search className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-zinc-500" />
          <input
            value={query}
            onChange={(e) => onQueryChange(e.target.value)}
            placeholder="Search Projects…"
            className="h-8 w-full rounded-md border border-white/[0.08] bg-black pl-8 pr-3 text-sm text-zinc-200 outline-none placeholder:text-zinc-600 focus:border-white/20"
          />
        </div>
        <div className="hidden items-center rounded-md border border-white/[0.08] p-0.5 sm:flex">
          <button
            type="button"
            className="rounded px-1.5 py-1 text-zinc-300 bg-white/[0.06]"
            aria-label="Grid view"
          >
            <LayoutGrid className="h-3.5 w-3.5" />
          </button>
          <button
            type="button"
            className="rounded px-1.5 py-1 text-zinc-600"
            aria-label="List view"
            disabled
          >
            <List className="h-3.5 w-3.5" />
          </button>
        </div>
        <Button onClick={onNewProject} size="sm" className="h-8 gap-1.5 px-3">
          <Plus className="h-3.5 w-3.5" />
          Add New
        </Button>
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
      className="flex w-full flex-col items-center justify-center rounded-xl border border-dashed border-white/[0.1] bg-[#0a0a0a]/60 px-6 py-16 text-center transition-colors hover:border-white/20"
    >
      <EmptyProjectsIllustration />
      <h2 className="mt-8 text-xl font-semibold text-white">
        Create a new project
      </h2>
      <p className="mt-2 max-w-md text-sm text-zinc-500">
        Import a GitHub repository and deploy it to your shared Runway runtime.
      </p>
    </button>
  );
}

type ProjectsGridProps = {
  projects: DashboardProject[];
};

export function ProjectsGrid({ projects }: ProjectsGridProps) {
  return (
    <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-2 2xl:grid-cols-3">
      {projects.map((project) => (
        <ProjectCard
          key={project._id}
          name={project.name}
          slug={project.slug}
          repoFullName={project.repoFullName}
          defaultBranch={project.defaultBranch}
          liveUrl={project.liveUrl}
          updatedAt={project.updatedAt ?? project.createdAt}
          status={project.status}
        />
      ))}
    </div>
  );
}

export function useFilteredProjects(projects: DashboardProject[], query: string) {
  return useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return projects;
    return projects.filter(
      (p) =>
        p.name.toLowerCase().includes(q) ||
        p.slug.toLowerCase().includes(q) ||
        p.repoFullName.toLowerCase().includes(q),
    );
  }, [projects, query]);
}

export function useProjectSearchState() {
  return useState("");
}
