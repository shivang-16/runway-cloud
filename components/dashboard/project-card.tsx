import Link from "next/link";
import { GitHubIcon } from "@/components/icons/github-icon";
import { cn } from "@/lib/utils";

type ProjectCardProps = {
  name: string;
  slug: string;
  repoFullName?: string;
  serviceCount?: number;
  onlineCount?: number;
};

export function ProjectCard({
  name,
  slug,
  repoFullName,
  serviceCount = 0,
  onlineCount = 0,
}: ProjectCardProps) {
  const hasRepo = Boolean(repoFullName);

  return (
    <Link
      href={`/dashboard/projects/${slug}`}
      className="group block overflow-hidden rounded-xl border border-white/10 bg-[#13151a] transition-colors hover:border-violet-500/30"
    >
      <div className="landing-grid relative aspect-[4/3] bg-[#1a1d24]">
        <div className="absolute inset-0 flex items-center justify-center">
          {hasRepo ? (
            <GitHubIcon className="h-10 w-10 text-zinc-500 transition-colors group-hover:text-zinc-300" />
          ) : (
            <div className="h-12 w-12 rounded-lg border border-dashed border-white/10" />
          )}
        </div>
      </div>
      <div className="border-t border-white/5 px-4 py-3">
        <p className="truncate font-medium text-white">{name}</p>
        <p className="mt-1 truncate text-xs text-zinc-500">
          {hasRepo
            ? `${slug} · ${onlineCount}/${serviceCount || 1} service online`
            : "No services"}
        </p>
      </div>
    </Link>
  );
}

export function EmptyProjectsIllustration() {
  const items = [
    { type: "github" as const },
    { type: "label" as const, text: "db" },
    { type: "label" as const, text: "empty" },
    { type: "plus" as const },
  ];

  return (
    <div className="grid grid-cols-2 gap-2 rounded-xl border border-white/10 bg-[#1a1d24] p-3">
      {items.map((item, index) => (
        <div
          key={index}
          className={cn(
            "flex h-14 w-14 items-center justify-center rounded-lg border border-white/10 bg-[#13151a] text-zinc-500",
          )}
        >
          {item.type === "github" ? (
            <GitHubIcon className="h-5 w-5" />
          ) : item.type === "plus" ? (
            <span className="text-xl">+</span>
          ) : (
            <span className="text-xs uppercase">{item.text}</span>
          )}
        </div>
      ))}
    </div>
  );
}
