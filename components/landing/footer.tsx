import { SignUpButton } from "@clerk/nextjs";
import { TrainFront } from "lucide-react";
import Link from "next/link";
import { Button } from "@/components/ui/button";

export function LandingFooter() {
  return (
    <footer className="border-t border-white/5 bg-[#08090c]">
      <div className="mx-auto max-w-7xl px-4 py-16 sm:px-6 lg:px-8">
        <div className="flex flex-col items-start justify-between gap-8 sm:flex-row sm:items-center">
          <div>
            <Link href="/" className="flex items-center gap-2 text-white">
              <TrainFront className="h-5 w-5 text-violet-400" />
              <span className="text-lg font-semibold">Runway</span>
            </Link>
            <p className="mt-2 max-w-sm text-sm text-zinc-500">
              Deploy applications from Git. Build, ship, and scale without the
              complexity.
            </p>
          </div>
          <SignUpButton mode="redirect">
            <Button size="lg">Start deploying →</Button>
          </SignUpButton>
        </div>
        <div className="mt-12 flex flex-wrap gap-6 text-sm text-zinc-600">
          <a href="#" className="hover:text-zinc-400">
            Docs
          </a>
          <a href="#" className="hover:text-zinc-400">
            Pricing
          </a>
          <a href="#" className="hover:text-zinc-400">
            GitHub
          </a>
          <a href="#" className="hover:text-zinc-400">
            Discord
          </a>
        </div>
        <p className="mt-8 text-xs text-zinc-700">
          © {new Date().getFullYear()} Runway. All rights reserved.
        </p>
      </div>
    </footer>
  );
}
