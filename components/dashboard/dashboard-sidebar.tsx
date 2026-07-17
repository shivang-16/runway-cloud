"use client";

import {
  BookOpen,
  FolderKanban,
  LayoutTemplate,
  Settings,
  TrainFront,
  Users,
} from "lucide-react";
import Link from "next/link";
import { UserButton } from "@clerk/nextjs";
import { cn } from "@/lib/utils";

const navItems = [
  { label: "Projects", href: "/dashboard", icon: FolderKanban, active: true },
  { label: "Templates", href: "#", icon: LayoutTemplate },
];

const manageItems = [
  { label: "Usage", href: "#", icon: Users },
  { label: "Settings", href: "#", icon: Settings },
];

export function DashboardSidebar() {
  return (
    <aside className="flex h-screen w-64 shrink-0 flex-col border-r border-white/10 bg-[#0b0c10]">
      <div className="flex items-center justify-between border-b border-white/10 px-4 py-4">
        <Link href="/" className="flex items-center gap-2 text-white">
          <TrainFront className="h-5 w-5 text-violet-400" />
          <span className="font-semibold">Runway</span>
        </Link>
        <UserButton
          userProfileProps={{
            additionalOAuthScopes: {
              github: ["repo", "read:user"],
            },
          }}
        />
      </div>

      <nav className="flex-1 space-y-1 p-3">
        {navItems.map((item) => (
          <Link
            key={item.label}
            href={item.href}
            className={cn(
              "flex items-center gap-3 rounded-lg px-3 py-2 text-sm transition-colors",
              item.active
                ? "bg-violet-600/20 text-violet-200"
                : "text-zinc-400 hover:bg-white/5 hover:text-white",
            )}
          >
            <item.icon className="h-4 w-4" />
            {item.label}
          </Link>
        ))}

        <div className="pt-4">
          <p className="px-3 pb-2 text-xs font-medium uppercase tracking-wider text-zinc-600">
            Manage
          </p>
          {manageItems.map((item) => (
            <Link
              key={item.label}
              href={item.href}
              className="flex items-center gap-3 rounded-lg px-3 py-2 text-sm text-zinc-400 transition-colors hover:bg-white/5 hover:text-white"
            >
              <item.icon className="h-4 w-4" />
              {item.label}
            </Link>
          ))}
        </div>
      </nav>

      <div className="space-y-1 border-t border-white/10 p-3">
        <Link
          href="#"
          className="flex items-center gap-3 rounded-lg px-3 py-2 text-sm text-zinc-500 hover:text-zinc-300"
        >
          <BookOpen className="h-4 w-4" />
          Docs
        </Link>
      </div>
    </aside>
  );
}
