"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import {
  Activity,
  FolderKanban,
  TrainFront,
} from "lucide-react";
import { UserButton, useUser } from "@clerk/nextjs";
import { clerkAuthAppearance, githubOAuthScopes } from "@/lib/clerk-appearance";
import { cn } from "@/lib/utils";

const navItems = [
  { label: "Projects", href: "/dashboard", icon: FolderKanban },
  { label: "Usage", href: "/dashboard/usage", icon: Activity },
];

export function DashboardSidebar() {
  const pathname = usePathname();
  const { user } = useUser();

  return (
    <aside className="flex h-screen w-[240px] shrink-0 flex-col border-r border-[#1f1f1f] bg-black">
      <div className="flex items-center gap-2.5 px-4 py-4">
        <Link href="/dashboard" className="flex min-w-0 items-center gap-2.5">
          <div className="flex h-7 w-7 items-center justify-center rounded-md bg-white text-black">
            <TrainFront className="h-4 w-4" />
          </div>
          <div className="min-w-0">
            <p className="truncate text-sm font-medium text-white">
              {user?.firstName
                ? `${user.firstName}'s projects`
                : "Runway"}
            </p>
            <p className="text-[11px] text-[#888]">Hobby</p>
          </div>
        </Link>
      </div>

      <nav className="flex-1 space-y-0.5 px-2 py-2">
        {navItems.map((item) => {
          const isProjects = item.href === "/dashboard";
          const active = isProjects
            ? pathname === "/dashboard" ||
              pathname.startsWith("/dashboard/projects")
            : pathname === item.href || pathname.startsWith(`${item.href}/`);

          return (
            <Link
              key={item.label}
              href={item.href}
              className={cn(
                "flex items-center gap-2.5 rounded-md px-2.5 py-1.5 text-sm transition-colors",
                active
                  ? "bg-[#1a1a1a] text-white"
                  : "text-[#888] hover:bg-white/[0.04] hover:text-zinc-200",
              )}
            >
              <item.icon className="h-4 w-4 shrink-0" />
              {item.label}
            </Link>
          );
        })}
      </nav>

      <div className="flex items-center gap-2.5 border-t border-[#1f1f1f] px-3 py-3">
        <UserButton
          appearance={clerkAuthAppearance}
          userProfileProps={{
            appearance: clerkAuthAppearance,
            additionalOAuthScopes: {
              github: [...githubOAuthScopes],
            },
          }}
        />
        <div className="min-w-0 flex-1">
          <p className="truncate text-xs text-zinc-300">
            {user?.username ||
              user?.primaryEmailAddress?.emailAddress ||
              "Account"}
          </p>
        </div>
      </div>
    </aside>
  );
}

