"use client";

import {
  Show,
  SignInButton,
  SignUpButton,
  UserButton,
} from "@clerk/nextjs";
import { TrainFront } from "lucide-react";
import Link from "next/link";
import { Button } from "@/components/ui/button";
import { clerkAuthAppearance, githubOAuthScopes } from "@/lib/clerk-appearance";

const navLinks = [{ label: "Product", href: "#product" }];

export function LandingNavbar() {
  return (
    <header className="sticky top-0 z-50 border-b border-white/5 bg-[#0b0c10]/80 backdrop-blur-xl">
      <div className="mx-auto flex h-14 max-w-7xl items-center justify-between px-4 sm:px-6 lg:px-8">
        <Link href="/" className="flex items-center gap-2 text-white">
          <TrainFront className="h-5 w-5 text-violet-400" />
          <span className="text-lg font-semibold tracking-tight">Runway</span>
        </Link>

        <nav className="hidden items-center gap-6 md:flex">
          {navLinks.map((link) => (
            <a
              key={link.label}
              href={link.href}
              className="text-sm text-zinc-400 transition-colors hover:text-white"
            >
              {link.label}
            </a>
          ))}
        </nav>

        <div className="flex items-center gap-2 sm:gap-3">
          <Show when="signed-out">
            <SignInButton mode="redirect">
              <Button variant="ghost" size="sm" className="hidden sm:inline-flex">
                Sign in
              </Button>
            </SignInButton>
            <SignUpButton mode="redirect" forceRedirectUrl="/dashboard">
              <Button size="sm">Deploy →</Button>
            </SignUpButton>
          </Show>
          <Show when="signed-in">
            <Button variant="outline" size="sm" asChild>
              <Link href="/dashboard">Dashboard</Link>
            </Button>
            <UserButton
              appearance={clerkAuthAppearance}
              userProfileProps={{
                appearance: clerkAuthAppearance,
                additionalOAuthScopes: {
                  github: [...githubOAuthScopes],
                },
              }}
            />
          </Show>
        </div>
      </div>
    </header>
  );
}
